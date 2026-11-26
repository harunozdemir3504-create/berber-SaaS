import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  getInstanceStatus,
  loadAuthorizedGlobalState,
  matchesShopIdentifier,
} from "@/lib/evolution";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await loadAuthorizedGlobalState(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  const { searchParams } = new URL(request.url);
  const shopId = (searchParams.get("shopId") || "").trim();

  if (!shopId) {
    return NextResponse.json(
      { ok: false, error: "shopId parametresi zorunludur." },
      { status: 400 }
    );
  }

  const targetShop = auth.shops.find((s) => matchesShopIdentifier(s, shopId));
  if (!targetShop) {
    return NextResponse.json(
      { ok: false, error: "Belirtilen dükkan bulunamadı." },
      { status: 404 }
    );
  }

  const instanceName = (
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
  let nextEnabled = Boolean(targetShop.whatsappEnabled);

  // Durum "open" ise dükkanda whatsappEnabled: true olarak kalıcı güncelle
  if (statusResult.connected && targetShop.whatsappEnabled !== true) {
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
