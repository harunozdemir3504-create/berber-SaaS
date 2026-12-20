import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getEvolutionConfig,
  normalizeEvolutionPhone,
  resolveBookingWhatsAppInstance,
  sendBookingWhatsAppWithFallback,
} from "@/lib/evolution";
import {
  atomicUpdateGlobalAppState,
  withServerAppStateLock,
} from "@/lib/appStateSync";
import {
  getAppointmentIsoDate,
  renderReminderTemplate,
  resolveShopReminderMinutes,
  resolveShopReminderTemplate,
  TenantShop,
  Appointment,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Sunucu tarafında (in-memory) gönderilen randevu ID'lerini en az 3 saat tutan önbellek (120 dk penceresini de kapsar).
// Veritabanı gecikmesi, eşzamanlı cron tetiklenmesi veya eski state yazılması durumunda
// aynı randevuya asla ikinci kez hatırlatma gönderilmemesini garanti eder.
const REMINDER_MEMORY_TTL_MS = 3 * 60 * 60 * 1000; // 3 saat
const MIN_REMAINING_MINUTES = 5; // Randevuya 5 dk veya daha az kala gereksiz geç hatırlatma gönderme
const MIN_CREATION_AGE_MINUTES = 5; // Online randevuda ilk onay mesajından hemen sonra üst üste çift mesajı önle

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
};

const globalForReminders = globalThis as unknown as {
  __wahaSentReminderIds?: Map<string, number>;
  __vipBarberActiveReminderScan?: Promise<unknown> | null;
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

interface TurkeyClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoDate: string;
  timeLabel: string;
  nowTR: string;
  trAsUtcMs: number;
}

/**
 * Sunucu hangi saat diliminde (UTC vb.) çalışırsa çalışsın
 * kesin Europe/Istanbul (UTC+3) duvar saatini döndürür.
 */
function getTurkeyClock(now: Date = new Date()): TurkeyClock {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);

    const get = (type: string) =>
      Number(parts.find((p) => p.type === type)?.value || 0);

    const year = get("year");
    const month = get("month");
    const day = get("day");
    const rawHour = get("hour");
    const hour = rawHour === 24 ? 0 : rawHour;
    const minute = get("minute");
    const second = get("second");

    const pad = (n: number) => String(n).padStart(2, "0");
    const isoDate = `${year}-${pad(month)}-${pad(day)}`;
    const timeLabel = `${pad(hour)}:${pad(minute)}`;
    const nowTR = `${isoDate} ${timeLabel}:${pad(second)}`;
    const trAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);

    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      isoDate,
      timeLabel,
      nowTR,
      trAsUtcMs,
    };
  } catch {
    // Fallback: Türkiye kalıcı UTC+3
    const shifted = new Date(now.getTime() + 3 * 60 * 60 * 1000);
    const year = shifted.getUTCFullYear();
    const month = shifted.getUTCMonth() + 1;
    const day = shifted.getUTCDate();
    const hour = shifted.getUTCHours();
    const minute = shifted.getUTCMinutes();
    const second = shifted.getUTCSeconds();

    const pad = (n: number) => String(n).padStart(2, "0");
    const isoDate = `${year}-${pad(month)}-${pad(day)}`;
    const timeLabel = `${pad(hour)}:${pad(minute)}`;
    const nowTR = `${isoDate} ${timeLabel}:${pad(second)}`;
    const trAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);

    return {
      year,
      month,
      day,
      hour,
      minute,
      second,
      isoDate,
      timeLabel,
      nowTR,
      trAsUtcMs,
    };
  }
}

function parseTimeParts(
  timeStr?: string | null
): { hour: number; minute: number } | null {
  if (!timeStr || typeof timeStr !== "string") return null;
  const parts = timeStr.trim().split(/[:.]/);
  if (parts.length < 2) return null;
  const hour = Number(parts[0]);
  const minute = Number(parts[1]);
  if (
    !Number.isFinite(hour) ||
    !Number.isFinite(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }
  return { hour, minute };
}

/**
 * Randevu tarih/saatini Europe/Istanbul saat diliminde mevcut TR saatiyle karşılaştırır
 * ve kalan dakikayı döndürür (gece yarısı geçişleri dahil).
 */
function getRemainingMinutesUntilAppointment(
  aptIso: string,
  aptTime: { hour: number; minute: number },
  clock: TurkeyClock
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(aptIso)) return null;
  const [y, mo, d] = aptIso.split("-").map(Number);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) {
    return null;
  }
  const aptTrAsUtcMs = Date.UTC(y, mo - 1, d, aptTime.hour, aptTime.minute, 0);
  return (aptTrAsUtcMs - clock.trAsUtcMs) / 60000;
}

/**
 * Randevu oluşturulma zamanını (ms) `createdAtMs` alanından veya ID'den ("apt-1733..." / "apt-1733...-abcd") çıkarır.
 * Mevcut app_state şemasını değiştirmeden son dakika randevularını tespit eder.
 */
function extractAppointmentCreatedAtMs(apt: Appointment): number | null {
  if (
    typeof apt.createdAtMs === "number" &&
    Number.isFinite(apt.createdAtMs) &&
    apt.createdAtMs > 0
  ) {
    return apt.createdAtMs;
  }
  if (typeof apt.id === "string") {
    const match = apt.id.match(/^apt-(\d{13})(?:-[a-z0-9]+)?$/i);
    if (match) {
      const ts = Number(match[1]);
      if (Number.isFinite(ts) && ts > 0) return ts;
    }
  }
  return null;
}

function isShopWhatsAppEnabled(shop: TenantShop): boolean {
  const raw =
    shop.whatsappEnabled ??
    shop.whatsapp_enabled ??
    shop.shopSettings?.whatsappEnabled ??
    shop.shopSettings?.whatsapp_enabled;
  return raw === true;
}

async function runEvolutionReminderScan() {
  const nowDate = new Date();
  const nowMs = nowDate.getTime();
  const clock = getTurkeyClock(nowDate);

  pruneExpiredReminderCache(nowMs);

  const { configured: evolutionConfigured } = getEvolutionConfig();
  if (!evolutionConfigured) {
    return {
      ok: true,
      nowTR: clock.nowTR,
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: "EVOLUTION_API_URL tanımlı değil; hatırlatma gönderimi sessizce atlandı.",
      sentCount: 0,
      failedCount: 0,
      sentAppointments: [],
      failedAppointments: [],
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      ok: false,
      nowTR: clock.nowTR,
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: "Supabase bağlantı değişkenleri tanımlı değil.",
      sentCount: 0,
      failedCount: 0,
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
    console.error("[Evolution Reminder Cron Supabase Fetch Error]:", {
      message: fetchError.message,
      code: fetchError.code,
      details: fetchError.details,
      hint: fetchError.hint,
    });
    return {
      ok: false,
      nowTR: clock.nowTR,
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: fetchError.message,
      sentCount: 0,
      failedCount: 0,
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
      nowTR: clock.nowTR,
      checked: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: "Kayıtlı dükkan bulunamadı.",
      sentCount: 0,
      failedCount: 0,
      sentAppointments: [],
      failedAppointments: [],
    };
  }

  let checked = 0;
  let skipped = 0;
  const skipReasons: Record<string, number> = {};
  const recordSkip = (reason: string) => {
    skipped += 1;
    skipReasons[reason] = (skipReasons[reason] || 0) + 1;
  };

  const newlySentMap = new Map<
    string,
    {
      sentAtIso: string;
      sentAtTimeLabel: string;
    }
  >();

  const sentAppointments: {
    shopSlug: string;
    shopName: string;
    instanceName: string;
    appointmentId: string;
    customerName: string;
    phone: string;
    date: string;
    time: string;
    bookingSource: string;
    remainingMinutes: number;
    reminderMinutes: number;
    message: string;
  }[] = [];

  const failedAppointments: {
    shopSlug: string;
    instanceName: string;
    appointmentId: string;
    customerName: string;
    phone: string;
    date: string;
    time: string;
    error: string;
  }[] = [];

  for (const shop of shops) {
    if (
      !shop ||
      shop.subscriptionStatus === "suspended" ||
      shop.subscriptionStatus === "expired" ||
      !Array.isArray(shop.appointments)
    ) {
      continue;
    }

    // Dükkanın ana WhatsApp hattı VEYA herhangi bir ustanın özel whatsappInstance'ı yoksa sessizce atla
    const shopMainInstance = (
      shop.whatsappInstanceName ||
      shop.shopSettings?.whatsappInstanceName ||
      ""
    ).trim();
    const hasShopMainWa = isShopWhatsAppEnabled(shop) && Boolean(shopMainInstance);
    const hasAnyBarberWa =
      Array.isArray(shop.barbers) &&
      shop.barbers.some(
        (b) => b && !b.isAnyOption && Boolean(b.whatsappInstance?.trim())
      );

    if (!hasShopMainWa && !hasAnyBarberWa) {
      continue;
    }

    const shopReminderMinutes = resolveShopReminderMinutes(shop);
    // Dükkanın reminderMinutes değeri 0 (Kapalı) ise randevularını atla
    if (shopReminderMinutes <= 0) {
      continue;
    }

    const shopReminderTemplate = resolveShopReminderTemplate(shop);
    const deletedIds = new Set<string>(
      Array.isArray(shop.deletedAppointmentIds)
        ? shop.deletedAppointmentIds
        : []
    );

    for (const apt of shop.appointments) {
      if (!apt || !apt.id) continue;
      checked += 1;

      if (
        apt.isBlockedSlot ||
        apt.bookingSource === "blocked" ||
        deletedIds.has(apt.id) ||
        apt.status === "cancelled" ||
        apt.status === "completed" ||
        apt.status === "no_show" ||
        apt.status === "pending"
      ) {
        recordSkip("inactive_or_blocked");
        continue;
      }

      if (
        apt.reminderSent === true ||
        apt.reminder_sent === true ||
        apt.sms_sent === true ||
        hasRecentlySentReminder(shop.slug, apt.id, nowMs)
      ) {
        recordSkip("already_sent");
        continue;
      }

      const aptTimeStr = (apt.appointment_time || apt.time || "").trim();
      const aptTimeParts = parseTimeParts(aptTimeStr);
      if (!aptTimeParts) {
        recordSkip("invalid_time");
        continue;
      }

      const aptIso = getAppointmentIsoDate(apt);
      const remainingMinutes = getRemainingMinutesUntilAppointment(
        aptIso,
        aptTimeParts,
        clock
      );

      if (remainingMinutes === null) {
        recordSkip("invalid_date");
        continue;
      }

      // Kaçırmaz mantık: Hatırlatma zamanı gelmiş veya geçmiş (<= shopReminderMinutes)
      // ama randevu saati henüz dolmamış (> 0) randevuları yakala.
      if (remainingMinutes <= 0) {
        recordSkip("past_appointment");
        continue;
      }

      if (remainingMinutes > shopReminderMinutes) {
        recordSkip("not_yet_due");
        continue;
      }

      // Son dakika randevularında (<= 5 dk kala) gereksiz geç hatırlatmayı önle
      if (remainingMinutes <= MIN_REMAINING_MINUTES) {
        recordSkip("within_5min_of_start");
        continue;
      }

      // Online randevu az önce oluşturulduysa (< 5 dk), ilk onay mesajıyla üst üste çift mesajı önle
      const createdAtMs = extractAppointmentCreatedAtMs(apt);
      if (
        createdAtMs !== null &&
        (apt.bookingSource !== "phone" || apt.manualConfirmationSent === true) &&
        (nowMs - createdAtMs) / 60000 < MIN_CREATION_AGE_MINUTES
      ) {
        recordSkip("created_recently");
        continue;
      }

      const cleanPhone = normalizeEvolutionPhone(apt.customerPhone);
      if (!cleanPhone) {
        recordSkip("invalid_or_empty_phone");
        continue;
      }

      // Randevunun atandığı ustanın kendi whatsappInstance'ı varsa ondan, yoksa dükkan ana hattından gönder
      const resolvedWa = resolveBookingWhatsAppInstance(
        shop,
        apt.barberId,
        apt.barberName
      );
      const aptInstanceName = resolvedWa.instanceName;
      if (!aptInstanceName) {
        recordSkip("no_whatsapp_instance");
        continue;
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

      const evoResult = await sendBookingWhatsAppWithFallback({
        shop,
        barberId: apt.barberId,
        barberName: apt.barberName,
        toPhone: cleanPhone,
        text: reminderMessage,
        contextLabel: "cron-whatsapp-reminder",
      });
      const effectiveInstanceName = evoResult.instanceName || aptInstanceName;

      if (!evoResult.ok) {
        // Güvenlik kilidi engellediyse veya numara WhatsApp'ta kayıtlı değilse tekrar denemesin;
        // ağ/bağlantı hatasıysa bir sonraki döngüde deneyebilsin
        if (!evoResult.blocked && !evoResult.phoneNotOnWhatsApp) {
          sentReminderIds.delete(cacheKey);
        }
        failedAppointments.push({
          shopSlug: shop.slug,
          instanceName: effectiveInstanceName,
          appointmentId: apt.id,
          customerName: apt.customerName,
          phone: cleanPhone,
          date: aptIso,
          time: aptTimeStr,
          error: evoResult.error || evoResult.reason || "Evolution error",
        });
        continue;
      }

      const sentAtIso = new Date().toISOString();
      newlySentMap.set(`${shop.slug}::${apt.id}`, {
        sentAtIso,
        sentAtTimeLabel: clock.timeLabel,
      });

      sentAppointments.push({
        shopSlug: shop.slug,
        shopName: shop.name,
        instanceName: effectiveInstanceName,
        appointmentId: apt.id,
        customerName: apt.customerName,
        phone: cleanPhone,
        date: aptIso,
        time: aptTimeStr,
        bookingSource: apt.bookingSource || "online",
        remainingMinutes: Math.round(remainingMinutes * 10) / 10,
        reminderMinutes: shopReminderMinutes,
        message: reminderMessage,
      });
    }
  }

  // En az 1 randevuya hatırlatma gönderildiyse mükerrer gönderimi engellemek için Supabase'e CAS korumalı kaydet.
  // Eşzamanlı yeni randevu veya dükkan ayarlarını ASLA ezmez!
  let dbPersisted = true;
  if (newlySentMap.size > 0) {
    const casOutcome = await withServerAppStateLock(() =>
      atomicUpdateGlobalAppState((latestGlobal) => {
        const baseShops: TenantShop[] = Array.isArray(latestGlobal.shops)
          ? latestGlobal.shops
          : shops;

        let anyModified = false;
        const nowTs = Date.now();
        const patchedShops = baseShops.map((shop) => {
          if (!shop || !Array.isArray(shop.appointments)) return shop;

          let shopModified = false;
          const nextAppointments = shop.appointments.map((apt) => {
            if (!apt || !apt.id) return apt;
            const hit = newlySentMap.get(`${shop.slug}::${apt.id}`);
            if (!hit) return apt;

            shopModified = true;
            anyModified = true;
            return {
              ...apt,
              reminderSent: true,
              reminderSentAt: apt.reminderSentAt || hit.sentAtTimeLabel,
              reminder_sent: true,
              reminder_sent_at: hit.sentAtIso,
              sms_sent: true,
              sms_sent_at: hit.sentAtIso,
            };
          });

          if (!shopModified) return shop;

          return {
            ...shop,
            appointments: nextAppointments,
            updatedAt: Math.max(Number(shop.updatedAt) || 0, nowTs),
          };
        });

        if (!anyModified) {
          return { abort: true, result: null };
        }

        return {
          nextData: {
            ...latestGlobal,
            shops: patchedShops,
            updatedByClientId: `evolution-reminder-cron-${nowTs}`,
          },
          result: null,
        };
      })
    );

    if (!casOutcome.ok) {
      dbPersisted = false;
      console.error(
        "[Evolution Reminder Cron Supabase CAS Error]:",
        casOutcome.error
      );
      return {
        ok: false,
        nowTR: clock.nowTR,
        checked,
        sent: sentAppointments.length,
        skipped,
        failed: failedAppointments.length,
        skipReasons,
        dbPersisted,
        reason: casOutcome.error || "Supabase kayıt hatası",
        sentCount: sentAppointments.length,
        failedCount: failedAppointments.length,
        sentAppointments,
        failedAppointments,
      };
    }
  }

  return {
    ok: failedAppointments.length === 0 && dbPersisted,
    nowTR: clock.nowTR,
    checked,
    sent: sentAppointments.length,
    skipped,
    failed: failedAppointments.length,
    skipReasons,
    dbPersisted,
    channel: "evolution-whatsapp",
    checkedAtTurkeyTime: `${clock.isoDate} ${clock.timeLabel}`,
    sentCount: sentAppointments.length,
    failedCount: failedAppointments.length,
    inMemoryCacheSize: sentReminderIds.size,
    sentAppointments,
    failedAppointments,
  };
}

async function runEvolutionReminderScanSingleFlight() {
  if (globalForReminders.__vipBarberActiveReminderScan) {
    return globalForReminders.__vipBarberActiveReminderScan;
  }
  const activePromise = runEvolutionReminderScan().finally(() => {
    if (globalForReminders.__vipBarberActiveReminderScan === activePromise) {
      globalForReminders.__vipBarberActiveReminderScan = null;
    }
  });
  globalForReminders.__vipBarberActiveReminderScan = activePromise;
  return activePromise;
}

export async function GET() {
  try {
    const result = await runEvolutionReminderScanSingleFlight();
    return NextResponse.json(result, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    console.error("[Evolution Reminder Cron GET Exception]:", error);
    return NextResponse.json(
      {
        ok: false,
        nowTR: getTurkeyClock().nowTR,
        checked: 0,
        sent: 0,
        skipped: 0,
        failed: 0,
        error: (error as Error)?.message || "Cron scan error",
      },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}

export async function POST() {
  try {
    const result = await runEvolutionReminderScanSingleFlight();
    return NextResponse.json(result, { headers: NO_CACHE_HEADERS });
  } catch (error) {
    console.error("[Evolution Reminder Cron POST Exception]:", error);
    return NextResponse.json(
      {
        ok: false,
        nowTR: getTurkeyClock().nowTR,
        checked: 0,
        sent: 0,
        skipped: 0,
        failed: 0,
        error: (error as Error)?.message || "Cron scan error",
      },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
