import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getEvolutionConfig,
  matchesShopIdentifier,
  sendBookingWhatsAppWithFallback,
} from "@/lib/evolution";
import {
  atomicUpdateGlobalAppState,
  mergeDeletedAppointmentIdsList,
  withServerAppStateLock,
} from "@/lib/appStateSync";
import {
  getAppointmentIsoDate,
  type AdminAlert,
  type Appointment,
  type TenantShop,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  Expires: "0",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

const PREVIEW_BOT_UA_PATTERN =
  /whatsapp|facebookexternalhit|facebot|twitterbot|telegrambot|slackbot|discordbot|linkedinbot|applebot|skypeuripreview|viber|snapchat|pinterest|googlebot|bingbot|yandexbot|duckduckbot|embedly|quora link preview|outbrain|vkshare|w3c_validator/i;

function isLinkPreviewOrBotRequest(request: Request): boolean {
  const ua = (request.headers.get("user-agent") || "").trim();
  if (!ua) return false;
  if (PREVIEW_BOT_UA_PATTERN.test(ua)) return true;

  const purpose = (
    request.headers.get("purpose") ||
    request.headers.get("sec-purpose") ||
    request.headers.get("x-purpose") ||
    request.headers.get("x-moz") ||
    ""
  )
    .trim()
    .toLowerCase();

  return purpose.includes("preview") || purpose.includes("prefetch");
}

function isAppointmentInPastTurkey(apt: Appointment): boolean {
  const aptIso = getAppointmentIsoDate(apt);
  const timeStr = (apt.appointment_time || apt.time || "00:00").trim();
  if (!aptIso || !/^\d{4}-\d{2}-\d{2}$/.test(aptIso)) return false;

  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : "00:00";
  const aptStart = new Date(`${aptIso}T${safeTime}:00+03:00`);
  if (Number.isNaN(aptStart.getTime())) return false;

  return Date.now() >= aptStart.getTime();
}

/**
 * HEAD /api/cancel-appointment
 * WhatsApp ve iOS link önizleme botlarının ön kontrol isteklerine
 * hiçbir veritabanı değişikliği yapmadan 200 OK döner.
 */
export async function HEAD() {
  return new NextResponse(null, {
    status: 200,
    headers: NO_STORE_HEADERS,
  });
}

/**
 * GET /api/cancel-appointment?shopSlug=...&token=...
 * SALT OKUNUR (READ-ONLY): WhatsApp ve iOS link önizleme botlarının GET istekleri
 * KESİNLİKLE randevuyu iptal etmez; yalnızca onay ekranı için özet durumu döner.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopSlug = (searchParams.get("shopSlug") || "").trim();
    const token = (searchParams.get("token") || "").trim();

    if (!shopSlug || !token || token.length < 6) {
      return NextResponse.json(
        {
          ok: true,
          status: "invalid",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json(
        { ok: false, error: "Veritabanı bağlantısı yapılandırılmamış." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const { data: row, error: fetchErr } = await supabase
      .from("app_state")
      .select("data")
      .eq("key", "global_state")
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { ok: false, error: fetchErr.message },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const globalData = (row?.data || {}) as { shops?: TenantShop[] };
    const shops = Array.isArray(globalData.shops) ? globalData.shops : [];

    // Multi-tenant izolasyon: Sadece ilgili dükkan
    const shop = shops.find((s) => matchesShopIdentifier(s, shopSlug));
    if (!shop) {
      return NextResponse.json(
        {
          ok: true,
          status: "invalid",
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const deletedSet = new Set<string>(
      Array.isArray(shop.deletedAppointmentIds) ? shop.deletedAppointmentIds : []
    );
    const appointments = Array.isArray(shop.appointments) ? shop.appointments : [];
    const apt = appointments.find(
      (a) =>
        !a.isBlockedSlot &&
        !deletedSet.has(a.id) &&
        a.cancel_token &&
        a.cancel_token === token
    );

    if (!apt) {
      return NextResponse.json(
        {
          ok: true,
          status: "invalid",
          shopName: shop.name,
          shopSlug: shop.slug,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const servicesSummary = Array.isArray(apt.services)
      ? apt.services.map((s) => s.name).filter(Boolean).join(" + ")
      : "";

    const summary = {
      customerName: apt.customerName,
      dateLabel: apt.dateLabel || getAppointmentIsoDate(apt),
      appointmentDate: getAppointmentIsoDate(apt),
      time: apt.appointment_time || apt.time,
      barberName: apt.barberName || "",
      servicesSummary,
    };

    if (apt.status === "cancelled") {
      return NextResponse.json(
        {
          ok: true,
          status: "already_cancelled",
          shopName: shop.name,
          shopSlug: shop.slug,
          appointment: summary,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (
      apt.status === "completed" ||
      apt.status === "no_show" ||
      isAppointmentInPastTurkey(apt)
    ) {
      return NextResponse.json(
        {
          ok: true,
          status: "past",
          shopName: shop.name,
          shopSlug: shop.slug,
          appointment: summary,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        status: "active",
        shopName: shop.name,
        shopSlug: shop.slug,
        appointment: summary,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Beklenmeyen hata" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/**
 * POST /api/cancel-appointment
 * YALNIZCA gerçek kullanıcının onay butonuna basıp `confirmCancel: true` ile
 * POST göndermesiyle tetiklenir. Bot/önizleme User-Agent'ları reddedilir.
 * Atomik CAS (`updated_at`) + sunucu kilidi ile eşzamanlı yeni randevuları ASLA ezmez.
 */
export async function POST(request: Request) {
  try {
    if (isLinkPreviewOrBotRequest(request)) {
      console.warn(
        "[Cancel Appointment Guard] Link önizleme botu POST isteği engellendi:",
        request.headers.get("user-agent")
      );
      return NextResponse.json(
        {
          ok: false,
          status: "bot_blocked",
          error: "Otomatik önizleme botları randevu iptal edemez.",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const body = await request.json().catch(() => null);
    const shopSlug = String(body?.shopSlug || "").trim();
    const token = String(body?.token || "").trim();
    const confirmCancel = body?.confirmCancel === true;

    if (!confirmCancel) {
      return NextResponse.json(
        {
          ok: false,
          status: "confirmation_required",
          error: "İptal işlemi için kullanıcı onayı gereklidir.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!shopSlug || !token || token.length < 6) {
      return NextResponse.json(
        { ok: false, status: "invalid", error: "Geçersiz iptal bağlantısı." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json(
        { ok: false, error: "Veritabanı bağlantısı yapılandırılmamış." },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    type CancelMutationResult =
      | {
          outcomeType: "shop_not_found";
        }
      | {
          outcomeType: "apt_not_found";
          shopName: string;
          shopSlug: string;
        }
      | {
          outcomeType: "already_cancelled";
          shopName: string;
          shopSlug: string;
        }
      | {
          outcomeType: "past";
          shopName: string;
          shopSlug: string;
        }
      | {
          outcomeType: "cancelled";
          shop: TenantShop;
          apt: Appointment;
          aptDateLabel: string;
          aptTime: string;
        };

    const casOutcome = await withServerAppStateLock(() =>
      atomicUpdateGlobalAppState<CancelMutationResult>((existingGlobal) => {
        const shops = Array.isArray(existingGlobal.shops)
          ? existingGlobal.shops
          : [];
        const targetShopIndex = shops.findIndex((s) =>
          matchesShopIdentifier(s, shopSlug)
        );

        if (targetShopIndex === -1) {
          return {
            abort: true,
            result: { outcomeType: "shop_not_found" },
          };
        }

        const shop = shops[targetShopIndex];
        const appointments = Array.isArray(shop.appointments)
          ? shop.appointments
          : [];
        const apt = appointments.find(
          (a) => !a.isBlockedSlot && a.cancel_token && a.cancel_token === token
        );

        if (!apt) {
          return {
            abort: true,
            result: {
              outcomeType: "apt_not_found",
              shopName: shop.name,
              shopSlug: shop.slug,
            },
          };
        }

        if (apt.status === "cancelled") {
          return {
            abort: true,
            result: {
              outcomeType: "already_cancelled",
              shopName: shop.name,
              shopSlug: shop.slug,
            },
          };
        }

        if (
          apt.status === "completed" ||
          apt.status === "no_show" ||
          isAppointmentInPastTurkey(apt)
        ) {
          return {
            abort: true,
            result: {
              outcomeType: "past",
              shopName: shop.name,
              shopSlug: shop.slug,
            },
          };
        }

        const nowTs = Date.now();
        const aptDateLabel = apt.dateLabel || getAppointmentIsoDate(apt);
        const aptTime = apt.appointment_time || apt.time;
        const remainingAppointments = appointments.filter((a) => a.id !== apt.id);
        const nextDeletedIds = mergeDeletedAppointmentIdsList(
          shop.deletedAppointmentIds,
          [apt.id]
        );

        const newAlert: AdminAlert = {
          id: `alert-cancel-${apt.id}-${nowTs}`,
          title: `Müşteri Randevusunu İptal Etti (${aptTime})`,
          message: `${apt.customerName}, ${aptDateLabel} saat ${aptTime} randevusunu iptal linkiyle iptal etti. Saat dilimi anında boşa çıkarıldı.`,
          timestamp: "Az önce",
          type: "cancellation_waitlist",
          read: false,
          appointmentId: apt.id,
          customerName: apt.customerName,
          customerPhone: apt.customerPhone,
          time: aptTime,
          dateLabel: aptDateLabel,
        };

        const nextShops = shops.map((s, idx) =>
          idx === targetShopIndex
            ? {
                ...s,
                appointments: remainingAppointments,
                deletedAppointmentIds: nextDeletedIds,
                adminAlerts: [
                  newAlert,
                  ...(Array.isArray(s.adminAlerts) ? s.adminAlerts : []),
                ],
                updatedAt: nowTs,
                isFallback: false,
              }
            : s
        );

        return {
          nextData: {
            ...existingGlobal,
            shops: nextShops,
            updatedByClientId: `server-cancel-link-${nowTs}`,
          },
          result: {
            outcomeType: "cancelled",
            shop,
            apt,
            aptDateLabel,
            aptTime,
          },
        };
      })
    );

    if (!casOutcome.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Randevu iptal edilemedi: ${casOutcome.error || "Veritabanı hatası"}`,
        },
        { status: 500, headers: NO_STORE_HEADERS }
      );
    }

    const resData = casOutcome.result;

    if (resData.outcomeType === "shop_not_found") {
      return NextResponse.json(
        { ok: false, status: "invalid", error: "İşletme bulunamadı." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (resData.outcomeType === "apt_not_found") {
      return NextResponse.json(
        {
          ok: false,
          status: "invalid",
          shopName: resData.shopName,
          shopSlug: resData.shopSlug,
          error: "Bu randevu zaten iptal edilmiş veya bağlantı geçersiz.",
        },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    if (resData.outcomeType === "already_cancelled") {
      return NextResponse.json(
        {
          ok: true,
          status: "already_cancelled",
          shopName: resData.shopName,
          shopSlug: resData.shopSlug,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (resData.outcomeType === "past") {
      return NextResponse.json(
        {
          ok: false,
          status: "past",
          shopName: resData.shopName,
          shopSlug: resData.shopSlug,
          error: "Bu randevunun saati geçtiği için iptal edilemez.",
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { shop, apt, aptDateLabel, aptTime } = resData;

    // Arka planda berbere kısa WhatsApp bildirimi gönder (usta hattı kopuksa dükkan ana hattına fallback yapar)
    try {
      const { configured: evolutionConfigured } = getEvolutionConfig();
      if (evolutionConfigured) {
        const assignedBarber = Array.isArray(shop.barbers)
          ? shop.barbers.find((b) => b.id === apt.barberId)
          : undefined;
        const targetBarberPhone =
          assignedBarber?.phone && assignedBarber.phone.trim() !== ""
            ? assignedBarber.phone.trim()
            : shop.phone;

        if (targetBarberPhone && targetBarberPhone.trim()) {
          const notifyText = `${apt.customerName}, ${aptDateLabel} saat ${aptTime} randevusunu iptal etti.`;
          await sendBookingWhatsAppWithFallback({
            shop,
            barberId: apt.barberId,
            barberName: apt.barberName,
            toPhone: targetBarberPhone,
            text: notifyText,
            contextLabel: "cancel-appointment-barber-notify",
          });
        }
      }
    } catch (waErr) {
      console.warn("[Cancel Link Barber WA Warning]:", waErr);
    }

    return NextResponse.json(
      {
        ok: true,
        status: "cancelled",
        shopName: shop.name,
        shopSlug: shop.slug,
        appointment: {
          customerName: apt.customerName,
          dateLabel: aptDateLabel,
          time: aptTime,
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Beklenmeyen hata" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
