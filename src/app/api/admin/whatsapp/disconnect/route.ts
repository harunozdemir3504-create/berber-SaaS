import { NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";
import {
  disconnectInstance,
  loadAuthorizedShopOrSuperAdminState,
  matchesShopIdentifier,
} from "@/lib/evolution";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const shopId = String(body?.shopId || "").trim();
    const barberId = String(body?.barberId || "").trim();
    const clearInstance = Boolean(body?.clearInstance);

    if (!shopId) {
      return NextResponse.json(
        { ok: false, error: "shopId alanı zorunludur." },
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

    // 1) Usta / Personel bazlı WhatsApp bağlantısını kesme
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

      const barberInstance = String(
        body?.instanceName || targetBarber.whatsappInstance || ""
      ).trim();

      if (barberInstance) {
        await disconnectInstance(barberInstance);
      }

      if (clearInstance) {
        const nowTs = Date.now();
        const updatedShops = auth.shops.map((s) => {
          if (!matchesShopIdentifier(s, shopId)) return s;
          return {
            ...s,
            barbers: (s.barbers || []).map((b) =>
              b.id === barberId ? { ...b, whatsappInstance: undefined } : b
            ),
            updatedAt: nowTs,
          };
        });

        const { error: upsertError } = await supabase!.from("app_state").upsert(
          {
            key: "global_state",
            data: {
              ...auth.globalData,
              shops: updatedShops,
              updatedByClientId: `barber-wa-disconnect-${nowTs}`,
            },
            updated_at: new Date().toISOString(),
          },
          { onConflict: "key" }
        );

        if (upsertError) {
          console.error("[Barber WhatsApp Disconnect Upsert Error]:", upsertError);
          return NextResponse.json(
            { ok: false, error: upsertError.message },
            { status: 500 }
          );
        }
      }

      return NextResponse.json({
        ok: true,
        shopSlug: targetShop.slug,
        barberId,
        whatsappInstance: clearInstance ? "" : barberInstance,
      });
    }

    // 2) Mevcut dükkan ana hattı bağlantısını kesme (Super Admin akışı)
    if (auth.role !== "super_admin") {
      return NextResponse.json(
        { ok: false, error: "Dükkan ana hattı yalnızca Super Admin tarafından kapatılabilir." },
        { status: 401 }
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
