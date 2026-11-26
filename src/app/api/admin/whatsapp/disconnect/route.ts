import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  disconnectInstance,
  loadAuthorizedGlobalState,
  matchesShopIdentifier,
} from "@/lib/evolution";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await loadAuthorizedGlobalState(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { ok: false, error: auth.error },
      { status: auth.status }
    );
  }

  try {
    const body = await request.json();
    const shopId = String(body?.shopId || "").trim();

    if (!shopId) {
      return NextResponse.json(
        { ok: false, error: "shopId alanı zorunludur." },
        { status: 400 }
      );
    }

    const targetShop = auth.shops.find((s) =>
      matchesShopIdentifier(s, shopId)
    );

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

    if (instanceName) {
      await disconnectInstance(instanceName);
    }

    const nowTs = Date.now();
    const updatedShops = auth.shops.map((s) => {
      if (!matchesShopIdentifier(s, shopId)) return s;
      return {
        ...s,
        whatsappEnabled: false,
        whatsapp_enabled: false,
        shopSettings: {
          ...s.shopSettings,
          whatsappEnabled: false,
          whatsapp_enabled: false,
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
          updatedByClientId: `super-admin-wa-disconnect-${nowTs}`,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (upsertError) {
      console.error("[Admin WhatsApp Disconnect Upsert Error]:", upsertError);
      return NextResponse.json(
        { ok: false, error: upsertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      shopSlug: targetShop.slug,
      whatsappEnabled: false,
      whatsappInstanceName: instanceName,
    });
  } catch (error) {
    console.error("[Admin WhatsApp Disconnect Exception]:", error);
    return NextResponse.json(
      {
        ok: false,
        error: (error as Error)?.message || "Beklenmeyen sunucu hatası",
      },
      { status: 500 }
    );
  }
}
