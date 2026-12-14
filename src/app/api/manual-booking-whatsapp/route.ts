import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getEvolutionConfig,
  matchesShopIdentifier,
  resolveBookingWhatsAppInstance,
  sendEvolutionMessage,
} from "@/lib/evolution";
import { getAppointmentCancelUrl } from "@/lib/siteConfig";
import { hasValidCustomerPhone } from "@/lib/whatsapp";
import type { TenantShop } from "@/data/mockData";

export const dynamic = "force-dynamic";

const GUNLER = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const;

function formatTurkishDateWithDay(
  rawDate?: string | null,
  fallbackLabel?: string | null
): string {
  const candidates = [rawDate, fallbackLabel]
    .map((v) => String(v || "").trim())
    .filter(Boolean);

  for (const input of candidates) {
    // 1) YYYY-MM-DD (UTC kayması olmadan sayısal yerel tarih oluştur)
    const isoMatch = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoMatch) {
      const year = Number(isoMatch[1]);
      const month = Number(isoMatch[2]);
      const day = Number(isoMatch[3]);
      if (
        Number.isInteger(year) &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31
      ) {
        const localDate = new Date(year, month - 1, day);
        if (
          !Number.isNaN(localDate.getTime()) &&
          localDate.getFullYear() === year &&
          localDate.getMonth() === month - 1 &&
          localDate.getDate() === day
        ) {
          const dd = String(day).padStart(2, "0");
          const mm = String(month).padStart(2, "0");
          const gunAdi = GUNLER[localDate.getDay()] || "";
          return `${dd}.${mm}.${year} ${gunAdi}`.trim();
        }
      }
    }

    // 2) DD.MM.YYYY
    const trMatch = input.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    if (trMatch) {
      const day = Number(trMatch[1]);
      const month = Number(trMatch[2]);
      const year = Number(trMatch[3]);
      if (
        Number.isInteger(year) &&
        month >= 1 &&
        month <= 12 &&
        day >= 1 &&
        day <= 31
      ) {
        const localDate = new Date(year, month - 1, day);
        if (
          !Number.isNaN(localDate.getTime()) &&
          localDate.getFullYear() === year &&
          localDate.getMonth() === month - 1 &&
          localDate.getDate() === day
        ) {
          const dd = String(day).padStart(2, "0");
          const mm = String(month).padStart(2, "0");
          const gunAdi = GUNLER[localDate.getDay()] || "";
          return `${dd}.${mm}.${year} ${gunAdi}`.trim();
        }
      }
    }
  }

  const safeFallback = String(fallbackLabel || rawDate || "").trim();
  return safeFallback || "-";
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const {
      shopSlug,
      shopName,
      customerName,
      customerPhone,
      barberId,
      barberName,
      appointmentDate,
      date,
      dateLabel,
      time,
      servicesSummary,
      cancelToken,
      origin,
    } = (body || {}) as {
      shopSlug?: string;
      shopName?: string;
      customerName?: string;
      customerPhone?: string;
      barberId?: string;
      barberName?: string;
      appointmentDate?: string;
      date?: string;
      dateLabel?: string;
      time?: string;
      servicesSummary?: string;
      cancelToken?: string;
      origin?: string;
    };

    if (!shopSlug || !hasValidCustomerPhone(customerPhone)) {
      return NextResponse.json({
        ok: false,
        sent: false,
        skipped: true,
        reason: "missing_shop_or_phone",
      });
    }

    const { configured: evolutionConfigured } = getEvolutionConfig();
    if (!evolutionConfigured) {
      return NextResponse.json({
        ok: false,
        sent: false,
        skipped: true,
        reason: "evolution_not_configured",
      });
    }

    if (!isSupabaseConfigured || !supabase) {
      return NextResponse.json({
        ok: false,
        sent: false,
        skipped: true,
        reason: "supabase_not_configured",
      });
    }

    const { data: row, error: fetchErr } = await supabase
      .from("app_state")
      .select("data")
      .eq("key", "global_state")
      .maybeSingle();

    if (fetchErr) {
      console.warn("[Manual Booking WA] Supabase okuma hatası:", fetchErr.message);
      return NextResponse.json({
        ok: false,
        sent: false,
        error: fetchErr.message,
      });
    }

    const shops = Array.isArray(
      (row?.data as { shops?: TenantShop[] } | null)?.shops
    )
      ? ((row?.data as { shops?: TenantShop[] }).shops as TenantShop[])
      : [];

    // Multi-tenant izolasyon: Sadece ilgili dükkanın Evolution instance'ı kullanılır
    const shop = shops.find((s) => matchesShopIdentifier(s, String(shopSlug)));
    if (!shop) {
      return NextResponse.json({
        ok: false,
        sent: false,
        skipped: true,
        reason: "shop_not_found",
      });
    }

    // Randevunun atandığı ustanın kendi whatsappInstance'ı varsa onu, yoksa dükkan ana hattını kullan
    const resolvedWa = resolveBookingWhatsAppInstance(
      shop,
      barberId,
      barberName
    );
    const instanceName = resolvedWa.instanceName;

    if (!instanceName) {
      return NextResponse.json({
        ok: false,
        sent: false,
        skipped: true,
        reason: "shop_whatsapp_disabled",
      });
    }

    const safeOrigin =
      typeof origin === "string" && /^https?:\/\//i.test(origin.trim())
        ? origin.trim()
        : undefined;

    const cleanShopName = (shopName || shop.name || "İşletmemiz").trim();
    const cleanCustomerName = (customerName || "").trim();
    const isGenericCustomer =
      !cleanCustomerName ||
      cleanCustomerName.toLocaleLowerCase("tr-TR") === "misafir" ||
      cleanCustomerName.toLocaleLowerCase("tr-TR") === "misafir müşteri";
    const greetingPrefix = isGenericCustomer
      ? "Değerli müşterimiz"
      : `Değerli müşterimiz ${cleanCustomerName}`;

    const formattedDateWithDay = formatTurkishDateWithDay(
      appointmentDate || date,
      dateLabel
    );

    const servicePart =
      servicesSummary && servicesSummary.trim()
        ? ` (${servicesSummary.trim()})`
        : "";

    const cancelUrl =
      cancelToken && cancelToken.trim()
        ? getAppointmentCancelUrl(shop.slug, cancelToken.trim(), safeOrigin)
        : "";

    const messageLines = [
      `${greetingPrefix}, ${cleanShopName} işletmesinde ${formattedDateWithDay} saat ${time || "-"}${servicePart} için randevunuz oluşturuldu.`,
      cancelUrl
        ? `Bilgilerde yanlışlık varsa veya gelemiyorsanız tek tıkla iptal edebilirsiniz:\n${cancelUrl}`
        : null,
    ].filter((line): line is string => Boolean(line));

    const sendRes = await sendEvolutionMessage(
      instanceName,
      customerPhone,
      messageLines.join("\n\n")
    );

    return NextResponse.json({
      ok: sendRes.ok,
      sent: sendRes.ok,
      skipped: sendRes.skipped,
      blocked: sendRes.blocked,
      reason: sendRes.reason,
      error: sendRes.error,
    });
  } catch (err) {
    console.warn("[Manual Booking WA Exception]:", err);
    return NextResponse.json({
      ok: false,
      sent: false,
      error: err instanceof Error ? err.message : "Beklenmeyen hata",
    });
  }
}
