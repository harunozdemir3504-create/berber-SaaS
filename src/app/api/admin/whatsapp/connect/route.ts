import { NextResponse } from "next/server";
import {
  atomicUpdateGlobalAppState,
  withServerAppStateLock,
} from "@/lib/appStateSync";
import {
  buildBarberInstanceName,
  buildShopInstanceName,
  createAndGetQrCode,
  createAndPairInstance,
  ensureInstanceWebhook,
  getInstanceStatus,
  loadAuthorizedShopOrSuperAdminState,
  matchesShopIdentifier,
  normalizeEvolutionPhone,
  sanitizeEvolutionInstanceName,
} from "@/lib/evolution";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const shopId = String(body?.shopId || "").trim();
    const barberId = String(body?.barberId || "").trim();
    const requestedInstanceName = String(body?.instanceName || "").trim();
    const phone = String(body?.phone || "").trim();
    const mode = body?.mode === "qr" ? "qr" : body?.mode === "pairing" ? "pairing" : phone ? "pairing" : "qr";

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

    // ------------------------------------------------------------------
    // 1) PERSONEL / USTA BAZLI WHATSAPP HATTI BAĞLAMA (barberId varsa)
    // ------------------------------------------------------------------
    if (barberId) {
      const targetBarber = (targetShop.barbers || []).find(
        (b) => b.id === barberId && !b.isAnyOption
      );
      if (!targetBarber) {
        return NextResponse.json(
          { ok: false, error: "Belirtilen usta / personel bulunamadı." },
          { status: 404 }
        );
      }

      const instanceName = requestedInstanceName
        ? sanitizeEvolutionInstanceName(requestedInstanceName)
        : buildBarberInstanceName(targetShop, targetBarber);

      if (!instanceName) {
        return NextResponse.json(
          { ok: false, error: "Geçerli bir WhatsApp instance adı girin." },
          { status: 400 }
        );
      }

      let alreadyConnected = false;
      let qrCodeBase64: string | null = null;
      let pairingCode: string | null = null;
      let formattedPairingCode: string | null = null;

      // OTURUM KORUMASI: Instance zaten "open" (bağlı) durumdaysa ASLA yeniden connect/QR/kod üretme!
      const preStatus = await getInstanceStatus(instanceName);
      if (preStatus.connected) {
        alreadyConnected = true;
        await ensureInstanceWebhook(instanceName);
      } else if (mode === "pairing") {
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
        alreadyConnected = Boolean(pairResult.alreadyConnected);
        pairingCode = pairResult.pairingCode || null;
        formattedPairingCode = pairResult.formattedPairingCode || null;
      } else {
        const qrResult = await createAndGetQrCode(instanceName);
        if (!qrResult.ok) {
          return NextResponse.json(
            {
              ok: false,
              instanceName,
              error: qrResult.error || "QR kod üretilemedi.",
            },
            { status: 502 }
          );
        }
        alreadyConnected = Boolean(qrResult.alreadyConnected);
        qrCodeBase64 = qrResult.qrCodeBase64 || null;
        pairingCode = qrResult.pairingCode || null;
        formattedPairingCode = qrResult.formattedPairingCode || null;
      }

      const nowTs = Date.now();
      const casOutcome = await withServerAppStateLock(() =>
        atomicUpdateGlobalAppState((latestGlobal) => {
          const baseShops = Array.isArray(latestGlobal.shops)
            ? latestGlobal.shops
            : auth.shops;
          const updatedShops = baseShops.map((s) => {
            if (!matchesShopIdentifier(s, shopId)) return s;
            return {
              ...s,
              barbers: (s.barbers || []).map((b) =>
                b.id === barberId ? { ...b, whatsappInstance: instanceName } : b
              ),
              updatedAt: Math.max(Number(s.updatedAt) || 0, nowTs),
            };
          });
          return {
            nextData: {
              ...latestGlobal,
              shops: updatedShops,
              updatedByClientId: `barber-wa-connect-${nowTs}`,
            },
            result: null,
          };
        })
      );

      if (!casOutcome.ok) {
        console.error(
          "[Barber WhatsApp Connect Upsert Error]:",
          casOutcome.error
        );
        return NextResponse.json(
          { ok: false, error: casOutcome.error },
          { status: 500 }
        );
      }

      return NextResponse.json({
        ok: true,
        shopSlug: targetShop.slug,
        barberId,
        whatsappInstance: instanceName,
        alreadyConnected,
        qrCodeBase64,
        pairingCode,
        formattedPairingCode,
      });
    }

    // ------------------------------------------------------------------
    // 2) MEVCUT DÜKKAN ANA WHATSAPP HATTI BAĞLAMA (Super Admin akışı)
    // ------------------------------------------------------------------
    if (auth.role !== "super_admin") {
      return NextResponse.json(
        { ok: false, error: "Dükkan ana hattı yalnızca Super Admin tarafından bağlanabilir." },
        { status: 401 }
      );
    }

    const instanceName = requestedInstanceName
      ? sanitizeEvolutionInstanceName(requestedInstanceName)
      : buildShopInstanceName(targetShop);

    if (!instanceName) {
      return NextResponse.json(
        { ok: false, error: "Geçerli bir WhatsApp instance adı girin." },
        { status: 400 }
      );
    }

    const cleanPhone = phone ? normalizeEvolutionPhone(phone) : null;
    if (mode === "pairing" && !cleanPhone) {
      return NextResponse.json(
        {
          ok: false,
          error: "Geçersiz telefon numarası. Örn: 905XXXXXXXXX",
        },
        { status: 400 }
      );
    }

    let alreadyConnected = false;
    let qrCodeBase64: string | null = null;
    let pairingCode: string | null = null;
    let formattedPairingCode: string | null = null;

    // OTURUM KORUMASI: Dükkan ana hattı zaten "open" (bağlı) durumdaysa ASLA yeniden connect/QR/kod üretme!
    const preShopStatus = await getInstanceStatus(instanceName);
    if (preShopStatus.connected) {
      alreadyConnected = true;
      await ensureInstanceWebhook(instanceName);
    } else if (mode === "pairing") {
      const pairResult = await createAndPairInstance(instanceName, cleanPhone!);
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
      alreadyConnected = Boolean(pairResult.alreadyConnected);
      pairingCode = pairResult.pairingCode || null;
      formattedPairingCode = pairResult.formattedPairingCode || null;
    } else {
      const qrResult = await createAndGetQrCode(instanceName);
      if (!qrResult.ok) {
        return NextResponse.json(
          {
            ok: false,
            instanceName,
            error: qrResult.error || "QR kod üretilemedi.",
          },
          { status: 502 }
        );
      }
      alreadyConnected = Boolean(qrResult.alreadyConnected);
      qrCodeBase64 = qrResult.qrCodeBase64 || null;
      pairingCode = qrResult.pairingCode || null;
      formattedPairingCode = qrResult.formattedPairingCode || null;
    }

    const nextEnabled = alreadyConnected;
    const resolvedPhone =
      cleanPhone ||
      targetShop.whatsappPhone ||
      targetShop.shopSettings?.whatsappPhone ||
      "";
    const nowTs = Date.now();

    const shopCasOutcome = await withServerAppStateLock(() =>
      atomicUpdateGlobalAppState((latestGlobal) => {
        const baseShops = Array.isArray(latestGlobal.shops)
          ? latestGlobal.shops
          : auth.shops;
        const updatedShops = baseShops.map((s) => {
          if (!matchesShopIdentifier(s, shopId)) return s;
          return {
            ...s,
            whatsappInstanceName: instanceName,
            ...(resolvedPhone ? { whatsappPhone: resolvedPhone } : {}),
            whatsappEnabled: nextEnabled,
            whatsapp_enabled: nextEnabled,
            shopSettings: {
              ...s.shopSettings,
              whatsappInstanceName: instanceName,
              ...(resolvedPhone ? { whatsappPhone: resolvedPhone } : {}),
              whatsappEnabled: nextEnabled,
              whatsapp_enabled: nextEnabled,
            },
            updatedAt: Math.max(Number(s.updatedAt) || 0, nowTs),
          };
        });

        return {
          nextData: {
            ...latestGlobal,
            shops: updatedShops,
            updatedByClientId: `super-admin-wa-connect-${nowTs}`,
          },
          result: null,
        };
      })
    );

    if (!shopCasOutcome.ok) {
      console.error(
        "[Admin WhatsApp Connect Upsert Error]:",
        shopCasOutcome.error
      );
      return NextResponse.json(
        { ok: false, error: shopCasOutcome.error },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      shopSlug: targetShop.slug,
      whatsappInstanceName: instanceName,
      whatsappPhone: resolvedPhone,
      whatsappEnabled: nextEnabled,
      alreadyConnected,
      qrCodeBase64,
      pairingCode,
      formattedPairingCode,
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
