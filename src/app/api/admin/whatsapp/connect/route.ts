import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  buildShopInstanceName,
  createAndPairInstance,
  loadAuthorizedGlobalState,
  matchesShopIdentifier,
  normalizeEvolutionPhone,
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
    const phone = String(body?.phone || "").trim();

    if (!shopId || !phone) {
      return NextResponse.json(
        { ok: false, error: "shopId ve phone alanları zorunludur." },
        { status: 400 }
      );
    }

    const cleanPhone = normalizeEvolutionPhone(phone);
    if (!cleanPhone) {
      return NextResponse.json(
        {
          ok: false,
          error: "Geçersiz telefon numarası. Örn: 905XXXXXXXXX",
        },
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

    const instanceName = buildShopInstanceName(targetShop);
    const pairResult = await createAndPairInstance(instanceName, cleanPhone);

    if (!pairResult.ok) {
      return NextResponse.json(
        {
          ok: false,
          instanceName,
          error: pairResult.error || "Eşleştirme kodu üretilemedi.",
        },
        { status: 502 }
      );
    }

    const nextEnabled = Boolean(pairResult.alreadyConnected);
    const nowTs = Date.now();

    const updatedShops = auth.shops.map((s) => {
      if (!matchesShopIdentifier(s, shopId)) return s;
      return {
        ...s,
        whatsappInstanceName: instanceName,
        whatsappPhone: cleanPhone,
        whatsappEnabled: nextEnabled,
        whatsapp_enabled: nextEnabled,
        shopSettings: {
          ...s.shopSettings,
          whatsappInstanceName: instanceName,
          whatsappPhone: cleanPhone,
          whatsappEnabled: nextEnabled,
          whatsapp_enabled: nextEnabled,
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
          updatedByClientId: `super-admin-wa-connect-${nowTs}`,
        },
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (upsertError) {
      console.error("[Admin WhatsApp Connect Upsert Error]:", upsertError);
      return NextResponse.json(
        { ok: false, error: upsertError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      shopSlug: targetShop.slug,
      whatsappInstanceName: instanceName,
      whatsappPhone: cleanPhone,
      whatsappEnabled: nextEnabled,
      alreadyConnected: Boolean(pairResult.alreadyConnected),
      pairingCode: pairResult.pairingCode || null,
      formattedPairingCode: pairResult.formattedPairingCode || null,
    });
  } catch (error) {
    console.error("[Admin WhatsApp Connect Exception]:", error);
    return NextResponse.json(
      {
        ok: false,
        error: (error as Error)?.message || "Beklenmeyen sunucu hatası",
      },
      { status: 500 }
    );
  }
}
