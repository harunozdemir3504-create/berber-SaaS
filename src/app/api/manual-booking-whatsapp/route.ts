import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getEvolutionConfig,
  matchesShopIdentifier,
  sendEvolutionMessage,
} from "@/lib/evolution";
import { getAppointmentCancelUrl } from "@/lib/siteConfig";
import { hasValidCustomerPhone } from "@/lib/whatsapp";
import type { TenantShop } from "@/data/mockData";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const {
      shopSlug,
      shopName,
      customerName,
      customerPhone,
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

    if (!isWaEnabled || !instanceName) {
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
    const greetingName =
      !cleanCustomerName ||
      cleanCustomerName.toLocaleLowerCase("tr-TR") === "misafir" ||
      cleanCustomerName.toLocaleLowerCase("tr-TR") === "misafir müşteri"
        ? "Değerli Müşterimiz"
        : cleanCustomerName;

    const servicePart =
      servicesSummary && servicesSummary.trim()
        ? ` (${servicesSummary.trim()})`
        : "";

    const cancelUrl =
      cancelToken && cancelToken.trim()
        ? getAppointmentCancelUrl(shop.slug, cancelToken.trim(), safeOrigin)
        : "";

    const messageLines = [
      `Merhaba ${greetingName}, ${cleanShopName} işletmesinde ${dateLabel || "-"} saat ${time || "-"}${servicePart} için randevunuz oluşturuldu.`,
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
