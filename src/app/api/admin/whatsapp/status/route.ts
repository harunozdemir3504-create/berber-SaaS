import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  ensureInstanceWebhook,
  getInstanceStatus,
  loadAuthorizedShopOrSuperAdminState,
  matchesShopIdentifier,
} from "@/lib/evolution";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const shopId = (searchParams.get("shopId") || "").trim();
  const barberId = (searchParams.get("barberId") || "").trim();
  const explicitInstance = (searchParams.get("instanceName") || "").trim();

  if (!shopId) {
    return NextResponse.json(
      { ok: false, error: "shopId parametresi zorunludur." },
      { status: 400 }
    );
  }

  const auth = await loadAuthorizedShopOrSuperAdminState(request, shopId);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  const targetShop = auth.targetShop;

  // 1) Usta / Personel bazlı WhatsApp durum sorgusu
  if (barberId) {
    const targetBarber = (targetShop.barbers || []).find(
      (b) => b.id === barberId
    );
    if (!targetBarber) {
      return NextResponse.json(
        { ok: false, error: "Belirtilen usta / personel bulunamadı." },
        { status: 404 }
      );
    }

    const barberInstance = (
      explicitInstance ||
      targetBarber.whatsappInstance ||
      ""
    ).trim();

    if (!barberInstance) {
      return NextResponse.json({
        ok: true,
        shopSlug: targetShop.slug,
        barberId,
        state: "unconfigured",
        connected: false,
        whatsappInstance: "",
      });
    }

    const statusResult = await getInstanceStatus(barberInstance);
    const webhookResult = statusResult.connected
      ? await ensureInstanceWebhook(barberInstance)
      : null;
    return NextResponse.json({
      ok: statusResult.ok,
      shopSlug: targetShop.slug,
      barberId,
      state: statusResult.state,
      connected: statusResult.connected,
      whatsappInstance: barberInstance,
      webhookConfigured: webhookResult ? webhookResult.ok : undefined,
      webhookError: webhookResult && !webhookResult.ok ? webhookResult.error : undefined,
      error: statusResult.error,
    });
  }

  // 2) Mevcut dükkan ana hattı durum sorgusu
  const instanceName = (
    explicitInstance ||
    targetShop.whatsappInstanceName ||
    targetShop.shopSettings?.whatsappInstanceName ||
    ""
  ).trim();

  if (!instanceName) {
    return NextResponse.json({
      ok: true,
      shopSlug: targetShop.slug,
      state: "unconfigured",
      connected: false,
      whatsappEnabled: false,
      whatsappInstanceName: "",
      whatsappPhone: targetShop.whatsappPhone || "",
    });
  }

  const statusResult = await getInstanceStatus(instanceName);
  if (statusResult.connected) {
    await ensureInstanceWebhook(instanceName);
  }
  let nextEnabled = Boolean(targetShop.whatsappEnabled);

  // Durum "open" ise dükkanda whatsappEnabled: true olarak kalıcı güncelle
  if (
    auth.role === "super_admin" &&
    statusResult.connected &&
    targetShop.whatsappEnabled !== true
  ) {
    nextEnabled = true;
    const nowTs = Date.now();
    const updatedShops = auth.shops.map((s) => {
      if (!matchesShopIdentifier(s, shopId)) return s;
      return {
        ...s,
        whatsappEnabled: true,
        whatsapp_enabled: true,
        whatsappInstanceName: instanceName,
        shopSettings: {
          ...s.shopSettings,
          whatsappEnabled: true,
          whatsapp_enabled: true,
          whatsappInstanceName: instanceName,
        },
        updatedAt: nowTs,
      };
    });

    const { error: upsertError } = await supabase!.from("app_state").upsert(
      {
        key: "global_state",
        data: {
          ...auth.globalData,
          shops: updatedShops,
          updatedByClientId: `super-admin-wa-status-${nowTs}`,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (upsertError) {
      console.error("[Admin WhatsApp Status Upsert Error]:", upsertError);
    }
  } else if (statusResult.connected) {
    nextEnabled = true;
  }

  return NextResponse.json({
    ok: statusResult.ok,
    shopSlug: targetShop.slug,
    state: statusResult.state,
    connected: statusResult.connected,
    whatsappEnabled: nextEnabled,
    whatsappInstanceName: instanceName,
    whatsappPhone: targetShop.whatsappPhone || "",
    error: statusResult.error,
  });
}
