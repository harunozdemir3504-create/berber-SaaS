import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getEvolutionConfig,
  matchesShopIdentifier,
  sendEvolutionMessage,
} from "@/lib/evolution";
import {
  getAppointmentIsoDate,
  type Appointment,
  type TenantShop,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_SHOP_DELETED_APPOINTMENTS = 300;

function isAppointmentInPastTurkey(apt: Appointment): boolean {
  const aptIso = getAppointmentIsoDate(apt);
  const timeStr = (apt.appointment_time || apt.time || "00:00").trim();
  if (!aptIso || !/^\d{4}-\d{2}-\d{2}$/.test(aptIso)) return false;

  const safeTime = /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : "00:00";
  const aptStart = new Date(`${aptIso}T${safeTime}:00+03:00`);
  if (Number.isNaN(aptStart.getTime())) return false;

  return Date.now() >= aptStart.getTime();
}

function mergeDeletedIds(existing: string[] | undefined, added: string[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const list of [existing || [], added]) {
    for (const id of list) {
      if (typeof id === "string" && id.length > 0 && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  return ordered.slice(-MAX_SHOP_DELETED_APPOINTMENTS);
}

/**
 * GET /api/cancel-appointment?shopSlug=...&token=...
 * SALT OKUNUR (READ-ONLY): WhatsApp link önizleme botlarının GET istekleri
 * hiçbir zaman randevuyu iptal etmez; yalnızca mevcut durumu döner.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopSlug = (searchParams.get("shopSlug") || "").trim();
    const token = (searchParams.get("token") || "").trim();

    if (!shopSlug || !token || token.length < 6) {
      return NextResponse.json({
        ok: true,
        status: "invalid",
      });
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json(
        { ok: false, error: "Veritabanı bağlantısı yapılandırılmamış." },
        { status: 500 }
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
        { status: 500 }
      );
    }

    const globalData = (row?.data || {}) as { shops?: TenantShop[] };
    const shops = Array.isArray(globalData.shops) ? globalData.shops : [];

    // Multi-tenant izolasyon: Sadece ilgili dükkan
    const shop = shops.find((s) => matchesShopIdentifier(s, shopSlug));
    if (!shop) {
      return NextResponse.json({
        ok: true,
        status: "invalid",
      });
    }

    const appointments = Array.isArray(shop.appointments) ? shop.appointments : [];
    const apt = appointments.find(
      (a) => !a.isBlockedSlot && a.cancel_token && a.cancel_token === token
    );

    if (!apt) {
      return NextResponse.json({
        ok: true,
        status: "invalid",
        shopName: shop.name,
        shopSlug: shop.slug,
      });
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
      return NextResponse.json({
        ok: true,
        status: "already_cancelled",
        shopName: shop.name,
        shopSlug: shop.slug,
        appointment: summary,
      });
    }

    if (apt.status === "completed" || apt.status === "no_show" || isAppointmentInPastTurkey(apt)) {
      return NextResponse.json({
        ok: true,
        status: "past",
        shopName: shop.name,
        shopSlug: shop.slug,
        appointment: summary,
      });
    }

    return NextResponse.json({
      ok: true,
      status: "active",
      shopName: shop.name,
      shopSlug: shop.slug,
      appointment: summary,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Beklenmeyen hata" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/cancel-appointment
 * Yalnızca müşterinin onaylı buton tıklamasıyla tetiklenir.
 * İlgili dükkanın app_state kaydından randevuyu güvenli şekilde siler,
 * deletedAppointmentIds listesine ekler ve saati anında boşa çıkarır.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const shopSlug = String(body?.shopSlug || "").trim();
    const token = String(body?.token || "").trim();

    if (!shopSlug || !token || token.length < 6) {
      return NextResponse.json(
        { ok: false, status: "invalid", error: "Geçersiz iptal bağlantısı." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json(
        { ok: false, error: "Veritabanı bağlantısı yapılandırılmamış." },
        { status: 500 }
      );
    }

    const { data: row, error: fetchErr } = await supabase
      .from("app_state")
      .select("key, data")
      .eq("key", "global_state")
      .maybeSingle();

    if (fetchErr) {
      return NextResponse.json(
        { ok: false, error: fetchErr.message },
        { status: 500 }
      );
    }

    const existingGlobal = (
      row?.data && typeof row.data === "object" ? row.data : {}
    ) as {
      shops?: TenantShop[];
      [key: string]: unknown;
    };

    const shops = Array.isArray(existingGlobal.shops) ? existingGlobal.shops : [];
    const targetShopIndex = shops.findIndex((s) =>
      matchesShopIdentifier(s, shopSlug)
    );

    if (targetShopIndex === -1) {
      return NextResponse.json(
        { ok: false, status: "invalid", error: "İşletme bulunamadı." },
        { status: 404 }
      );
    }

    const shop = shops[targetShopIndex];
    const appointments = Array.isArray(shop.appointments) ? shop.appointments : [];
    const apt = appointments.find(
      (a) => !a.isBlockedSlot && a.cancel_token && a.cancel_token === token
    );

    if (!apt) {
      return NextResponse.json(
        {
          ok: false,
          status: "invalid",
          error: "Bu randevu zaten iptal edilmiş veya bağlantı geçersiz.",
        },
        { status: 404 }
      );
    }

    if (apt.status === "cancelled") {
      return NextResponse.json({
        ok: true,
        status: "already_cancelled",
        shopName: shop.name,
        shopSlug: shop.slug,
      });
    }

    if (apt.status === "completed" || apt.status === "no_show" || isAppointmentInPastTurkey(apt)) {
      return NextResponse.json(
        {
          ok: false,
          status: "past",
          error: "Bu randevunun saati geçtiği için iptal edilemez.",
        },
        { status: 400 }
      );
    }

    const nowTs = Date.now();
    const aptDateLabel = apt.dateLabel || getAppointmentIsoDate(apt);
    const aptTime = apt.appointment_time || apt.time;
    const remainingAppointments = appointments.filter((a) => a.id !== apt.id);
    const nextDeletedIds = mergeDeletedIds(shop.deletedAppointmentIds, [apt.id]);

    const newAlert = {
      id: `alert-cancel-${nowTs}`,
      title: `Müşteri Randevusunu İptal Etti (${aptTime})`,
      message: `${apt.customerName}, ${aptDateLabel} saat ${aptTime} randevusunu iptal linkiyle iptal etti. Saat dilimi anında boşa çıkarıldı.`,
      timestamp: "Az önce",
      type: "cancellation_waitlist" as const,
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
            adminAlerts: [newAlert, ...(Array.isArray(s.adminAlerts) ? s.adminAlerts : [])],
            updatedAt: nowTs,
            isFallback: false,
          }
        : s
    );

    const { error: upsertErr } = await supabase.from("app_state").upsert(
      {
        key: "global_state",
        data: {
          ...existingGlobal,
          shops: nextShops,
          updatedByClientId: "server-cancel-link",
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (upsertErr) {
      return NextResponse.json(
        { ok: false, error: `Randevu iptal edilemedi: ${upsertErr.message}` },
        { status: 500 }
      );
    }

    // Arka planda berbere kısa WhatsApp bildirimi gönder (try/catch ile izole)
    try {
      const { configured: evolutionConfigured } = getEvolutionConfig();
      const isWaEnabled = Boolean(
        shop.whatsappEnabled === true ||
          shop.whatsapp_enabled === true ||
          shop.shopSettings?.whatsappEnabled === true ||
          shop.shopSettings?.whatsapp_enabled === true
      );
      const instanceName = (
        shop.whatsappInstanceName ||
        shop.shopSettings?.whatsappInstanceName ||
        ""
      ).trim();

      if (evolutionConfigured && isWaEnabled && instanceName) {
        const assignedBarber = Array.isArray(shop.barbers)
          ? shop.barbers.find((b) => b.id === apt.barberId)
          : undefined;
        const targetBarberPhone =
          assignedBarber?.phone && assignedBarber.phone.trim() !== ""
            ? assignedBarber.phone.trim()
            : shop.phone;

        if (targetBarberPhone && targetBarberPhone.trim()) {
          const notifyText = `${apt.customerName}, ${aptDateLabel} saat ${aptTime} randevusunu iptal etti.`;
          await sendEvolutionMessage(instanceName, targetBarberPhone, notifyText);
        }
      }
    } catch (waErr) {
      console.warn("[Cancel Link Barber WA Warning]:", waErr);
    }

    return NextResponse.json({
      ok: true,
      status: "cancelled",
      shopName: shop.name,
      shopSlug: shop.slug,
      appointment: {
        customerName: apt.customerName,
        dateLabel: aptDateLabel,
        time: aptTime,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Beklenmeyen hata" },
      { status: 500 }
    );
  }
}
