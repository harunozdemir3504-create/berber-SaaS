import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  formatPhoneToWahaChatId,
  sendWahaWhatsAppMessage,
} from "@/lib/waha";
import {
  getTurkeyNow,
  renderReminderTemplate,
  resolveShopReminderMinutes,
  resolveShopReminderTemplate,
  toIsoDateString,
  toStrictIsoDate,
  TenantShop,
  Appointment,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Sunucu tarafında (in-memory) gönderilen randevu ID'lerini en az 3 saat tutan önbellek (120 dk penceresini de kapsar).
// Veritabanı gecikmesi, eşzamanlı cron tetiklenmesi veya eski state yazılması durumunda
// aynı randevuya asla ikinci kez hatırlatma gönderilmemesini garanti eder.
const REMINDER_MEMORY_TTL_MS = 3 * 60 * 60 * 1000; // 3 saat

const globalForReminders = globalThis as unknown as {
  __wahaSentReminderIds?: Map<string, number>;
};

const sentReminderIds: Map<string, number> =
  globalForReminders.__wahaSentReminderIds ??
  (globalForReminders.__wahaSentReminderIds = new Map<string, number>());

function pruneExpiredReminderCache(nowMs: number): void {
  for (const [key, sentAt] of sentReminderIds.entries()) {
    if (nowMs - sentAt > REMINDER_MEMORY_TTL_MS) {
      sentReminderIds.delete(key);
    }
  }
}

function getReminderCacheKey(shopSlug: string, appointmentId: string): string {
  return `${shopSlug}:${appointmentId}`;
}

function hasRecentlySentReminder(
  shopSlug: string,
  appointmentId: string,
  nowMs: number
): boolean {
  const key = getReminderCacheKey(shopSlug, appointmentId);
  const sentAt = sentReminderIds.get(key);
  if (sentAt === undefined) return false;
  if (nowMs - sentAt > REMINDER_MEMORY_TTL_MS) {
    sentReminderIds.delete(key);
    return false;
  }
  return true;
}

function timeToMinutes(timeStr: string): number {
  if (!timeStr || typeof timeStr !== "string") return -1;
  const parts = timeStr.trim().split(":");
  if (parts.length < 2) return -1;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return -1;
  return h * 60 + m;
}

function getAppointmentIso(apt: Appointment): string {
  if (apt.appointment_date && /^\d{4}-\d{2}-\d{2}$/.test(apt.appointment_date)) {
    return apt.appointment_date;
  }
  if (apt.date && /^\d{4}-\d{2}-\d{2}$/.test(apt.date)) {
    return apt.date;
  }
  return toStrictIsoDate(apt.dayId);
}

function getRemainingMinutesUntilAppointment(
  aptIso: string,
  aptStartM: number,
  nowDayUtcMs: number,
  currentMinutes: number
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(aptIso)) return null;
  const [y, mo, d] = aptIso.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) {
    return null;
  }
  const aptDayUtcMs = Date.UTC(y, mo - 1, d);
  const dayDiffMinutes = Math.round((aptDayUtcMs - nowDayUtcMs) / 60000);
  return dayDiffMinutes + (aptStartM - currentMinutes);
}

async function runWahaReminderScan() {
  const nowMs = Date.now();
  pruneExpiredReminderCache(nowMs);

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      reason: "Supabase bağlantı değişkenleri tanımlı değil.",
      sentCount: 0,
      sentAppointments: [],
      failedAppointments: [],
    };
  }

  const { data: row, error: fetchError } = await supabase
    .from("app_state")
    .select("key, data")
    .eq("key", "global_state")
    .maybeSingle();

  if (fetchError) {
    console.error("[WAHA Reminder Cron Supabase Fetch Error]:", {
      message: fetchError.message,
      code: fetchError.code,
      details: fetchError.details,
      hint: fetchError.hint,
    });
    return {
      ok: false,
      reason: fetchError.message,
      sentCount: 0,
      sentAppointments: [],
      failedAppointments: [],
    };
  }

  const globalData = (row?.data || {}) as {
    shops?: TenantShop[];
    globalBlacklist?: unknown[];
    masterPin?: string;
    updatedByClientId?: string;
  };

  const shops: TenantShop[] = Array.isArray(globalData.shops)
    ? globalData.shops
    : [];

  if (shops.length === 0) {
    return {
      ok: true,
      reason: "Kayıtlı dükkan bulunamadı.",
      sentCount: 0,
      sentAppointments: [],
      failedAppointments: [],
    };
  }

  const nowTr = getTurkeyNow();
  const todayIso = toIsoDateString(nowTr);
  const nowDayUtcMs = Date.UTC(
    nowTr.getFullYear(),
    nowTr.getMonth(),
    nowTr.getDate()
  );
  const currentMinutes = nowTr.getHours() * 60 + nowTr.getMinutes();
  const nowTimeLabel = `${String(nowTr.getHours()).padStart(2, "0")}:${String(
    nowTr.getMinutes()
  ).padStart(2, "0")}`;
  const nowIso = new Date().toISOString();

  let hasAnyUpdate = false;
  const sentAppointments: {
    shopSlug: string;
    shopName: string;
    appointmentId: string;
    customerName: string;
    chatId: string;
    time: string;
    reminderMinutes: number;
    message: string;
  }[] = [];

  const failedAppointments: {
    shopSlug: string;
    appointmentId: string;
    customerName: string;
    chatId: string;
    time: string;
    error: string;
  }[] = [];

  const updatedShops = await Promise.all(
    shops.map(async (shop) => {
      if (
        !shop ||
        shop.subscriptionStatus === "suspended" ||
        shop.subscriptionStatus === "expired" ||
        !Array.isArray(shop.appointments)
      ) {
        return shop;
      }

      const shopReminderMinutes = resolveShopReminderMinutes(shop);
      // Dükkanın reminderMinutes değeri 0 (Kapalı) ise randevularını atla
      if (shopReminderMinutes <= 0) {
        return shop;
      }

      const shopReminderTemplate = resolveShopReminderTemplate(shop);
      const minWindow = shopReminderMinutes - 5;
      const maxWindow = shopReminderMinutes + 5;

      let shopModified = false;
      const nextAppointments = await Promise.all(
        shop.appointments.map(async (apt) => {
          // Sadece onaylı / yaklaşan, bloklanmamış ve daha önce hatırlatma gitmemiş randevular
          if (
            !apt ||
            apt.isBlockedSlot ||
            (apt.status !== "confirmed" && apt.status !== "upcoming") ||
            apt.reminderSent === true ||
            apt.reminder_sent === true ||
            apt.sms_sent === true ||
            hasRecentlySentReminder(shop.slug, apt.id, nowMs)
          ) {
            return apt;
          }

          const aptTimeStr = apt.appointment_time || apt.time;
          const aptStartM = timeToMinutes(aptTimeStr);
          if (aptStartM < 0) {
            return apt;
          }

          const aptIso = getAppointmentIso(apt);
          const remainingMinutes = getRemainingMinutesUntilAppointment(
            aptIso,
            aptStartM,
            nowDayUtcMs,
            currentMinutes
          );

          if (
            remainingMinutes === null ||
            remainingMinutes < minWindow ||
            remainingMinutes > maxWindow
          ) {
            return apt;
          }

          const chatId = formatPhoneToWahaChatId(apt.customerPhone);
          if (!chatId) {
            return apt;
          }

          const cacheKey = getReminderCacheKey(shop.slug, apt.id);
          // Eşzamanlı ikinci bir cron isteğinin aynı randevuyu göndermesini engellemek için hemen işaretle
          sentReminderIds.set(cacheKey, Date.now());

          const reminderMessage = renderReminderTemplate(shopReminderTemplate, {
            musteri: apt.customerName || "Değerli Müşterimiz",
            dukkan: shop.name,
            saat: aptTimeStr,
            berber: apt.barberName || "",
            dakika: shopReminderMinutes,
          });

          const wahaResult = await sendWahaWhatsAppMessage(
            apt.customerPhone,
            reminderMessage
          );

          if (!wahaResult.ok) {
            // Gönderim başarısız olduysa önbellekten çıkar ki bir sonraki denemede tekrar denenebilsin
            sentReminderIds.delete(cacheKey);
            failedAppointments.push({
              shopSlug: shop.slug,
              appointmentId: apt.id,
              customerName: apt.customerName,
              chatId,
              time: aptTimeStr,
              error: wahaResult.error || wahaResult.reason || "WAHA error",
            });
            return apt;
          }

          shopModified = true;
          hasAnyUpdate = true;
          sentAppointments.push({
            shopSlug: shop.slug,
            shopName: shop.name,
            appointmentId: apt.id,
            customerName: apt.customerName,
            chatId,
            time: aptTimeStr,
            reminderMinutes: shopReminderMinutes,
            message: reminderMessage,
          });

          return {
            ...apt,
            reminderSent: true,
            reminderSentAt: apt.reminderSentAt || nowTimeLabel,
            reminder_sent: true,
            reminder_sent_at: nowIso,
            sms_sent: true,
            sms_sent_at: nowIso,
          };
        })
      );

      if (!shopModified) return shop;

      return {
        ...shop,
        appointments: nextAppointments,
        updatedAt: Date.now(),
      };
    })
  );

  // En az 1 randevuya hatırlatma gönderildiyse mükerrer gönderimi engellemek için Supabase'e kaydet
  let dbPersisted = true;
  if (hasAnyUpdate) {
    const { data: upsertedRow, error: upsertError } = await supabase
      .from("app_state")
      .upsert(
        {
          key: "global_state",
          data: {
            ...globalData,
            shops: updatedShops,
            updatedByClientId: `waha-reminder-cron-${Date.now()}`,
          },
          updated_at: nowIso,
        },
        { onConflict: "key" }
      )
      .select("key, updated_at")
      .maybeSingle();

    if (upsertError) {
      dbPersisted = false;
      console.error("[WAHA Reminder Cron Supabase Upsert Error]:", {
        message: upsertError.message,
        code: upsertError.code,
        details: upsertError.details,
        hint: upsertError.hint,
      });
      return {
        ok: false,
        dbPersisted,
        reason: upsertError.message,
        sentCount: sentAppointments.length,
        sentAppointments,
        failedAppointments,
      };
    }

    if (!upsertedRow) {
      dbPersisted = false;
      console.error(
        "[WAHA Reminder Cron Supabase Upsert Warning]: app_state güncellendi ancak dönen satır boş (RLS veya yetki kontrolü gerekebilir)."
      );
    }
  }

  return {
    ok: true,
    channel: "waha-whatsapp",
    dbPersisted,
    checkedAtTurkeyTime: `${todayIso} ${nowTimeLabel}`,
    sentCount: sentAppointments.length,
    failedCount: failedAppointments.length,
    inMemoryCacheSize: sentReminderIds.size,
    sentAppointments,
    failedAppointments,
  };
}

export async function GET() {
  try {
    const result = await runWahaReminderScan();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[WAHA Reminder Cron GET Exception]:", error);
    return NextResponse.json(
      { ok: false, error: (error as Error)?.message || "Cron scan error" },
      { status: 500 }
    );
  }
}

export async function POST() {
  try {
    const result = await runWahaReminderScan();
    return NextResponse.json(result);
  } catch (error) {
    console.error("[WAHA Reminder Cron POST Exception]:", error);
    return NextResponse.json(
      { ok: false, error: (error as Error)?.message || "Cron scan error" },
      { status: 500 }
    );
  }
}
