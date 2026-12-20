import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  buildWhatsAppUrl,
  formatPhoneForWhatsApp,
  stripInvisiblePhoneChars,
  DEFAULT_SHOP_WHATSAPP_PHONE,
} from "@/lib/whatsapp";
import {
  EvolutionSendResult,
  getEvolutionConfig,
  matchesShopIdentifier,
  sendBookingWhatsAppWithFallback,
} from "@/lib/evolution";
import {
  renderBookingConfirmationTemplate,
  resolveShopBookingConfirmationTemplate,
  TenantShop,
} from "@/data/mockData";

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      appointmentId,
      appointmentCode,
      shopSlug,
      shopName,
      shopPhone,
      customerName,
      customerPhone,
      barberId,
      barberName,
      dateLabel,
      time,
      servicesSummary,
      totalPrice,
      createdAtIso,
    } = body || {};

    const cleanShopPhoneRaw = stripInvisiblePhoneChars(shopPhone);
    const cleanCustomerPhoneRaw = stripInvisiblePhoneChars(customerPhone);

    const formattedShopPhone = formatPhoneForWhatsApp(
      cleanShopPhoneRaw,
      DEFAULT_SHOP_WHATSAPP_PHONE
    );
    const formattedCustomerPhone = formatPhoneForWhatsApp(
      cleanCustomerPhoneRaw,
      DEFAULT_SHOP_WHATSAPP_PHONE
    );

    const customerToBarberMessage = `Merhaba, ben ${customerName}. ${dateLabel} saat ${time} için ${servicesSummary} randevusu oluşturdum.`;
    const barberApprovalMessage = `Merhaba ${customerName}, ${dateLabel} saat ${time} için ${shopName} randevunuz onaylanmıştır. Görüşmek üzere!`;
    const barberReminderMessage = `Merhaba ${customerName}, ${shopName} randevunuzu hatırlatmak isteriz. 📅 Tarih: ${dateLabel} ⏰ Saat: ${time} ✂️ İşlem: ${servicesSummary}. Sizi bekliyoruz!`;

    const webhookPayload = {
      event: "booking.created",
      timestamp: createdAtIso || new Date().toISOString(),
      alertBanner: `🔔 YENİ RANDEVU GELDİ: ${customerName} - ${time}`,
      appointment: {
        id: appointmentId,
        code: appointmentCode,
        shopSlug,
        shopName,
        barberName,
        dateLabel,
        time,
        servicesSummary,
        totalPrice,
        customerName,
        customerPhone: cleanCustomerPhoneRaw,
        formattedCustomerPhone,
        formattedShopPhone,
      },
      whatsappLinks: {
        notifyBarberUrl: buildWhatsAppUrl(
          cleanShopPhoneRaw,
          customerToBarberMessage,
          DEFAULT_SHOP_WHATSAPP_PHONE
        ),
        approveCustomerUrl: buildWhatsAppUrl(
          cleanCustomerPhoneRaw,
          barberApprovalMessage,
          DEFAULT_SHOP_WHATSAPP_PHONE
        ),
        remindCustomerUrl: buildWhatsAppUrl(
          cleanCustomerPhoneRaw,
          barberReminderMessage,
          DEFAULT_SHOP_WHATSAPP_PHONE
        ),
      },
    };

    const numericTotalPrice = Number(totalPrice);
    const hasValidPrice =
      totalPrice !== null &&
      totalPrice !== undefined &&
      String(totalPrice).trim() !== "" &&
      Number.isFinite(numericTotalPrice) &&
      numericTotalPrice > 0;

    const customerInfoMessage = [
      `✅ Merhaba ${customerName || "Değerli Müşterimiz"}, randevunuz başarıyla oluşturuldu.`,
      `📅 Tarih: ${dateLabel || "-"}`,
      `⏰ Saat: ${time || "-"}`,
      barberName ? `💈 Berber: ${barberName}` : null,
      servicesSummary ? `✂️ İşlem: ${servicesSummary}` : null,
      hasValidPrice ? `💰 Tutar: ${numericTotalPrice} TL` : null,
    ]
      .filter((line): line is string => line !== null)
      .join("\n");

    let whatsappResult: EvolutionSendResult = {
      ok: false,
      skipped: true,
      reason: "shop_whatsapp_disabled",
    };

    const { configured: evolutionConfigured } = getEvolutionConfig();
    if (evolutionConfigured && shopSlug && isSupabaseConfigured && supabase) {
      const { data: row } = await supabase
        .from("app_state")
        .select("data")
        .eq("key", "global_state")
        .maybeSingle();

      const shops = Array.isArray(
        (row?.data as { shops?: TenantShop[] } | null)?.shops
      )
        ? ((row?.data as { shops?: TenantShop[] }).shops as TenantShop[])
        : [];

      const shop = shops.find((s) => matchesShopIdentifier(s, String(shopSlug)));
      if (shop) {
        const customConfirmationTpl =
          resolveShopBookingConfirmationTemplate(shop).trim();
        const finalConfirmationMessage = customConfirmationTpl
          ? renderBookingConfirmationTemplate(customConfirmationTpl, {
              musteri: customerName || "Değerli Müşterimiz",
              dukkan: shopName || shop.name || "İşletmemiz",
              tarih: dateLabel || "-",
              saat: time || "-",
              berber: barberName || "-",
              hizmetler: servicesSummary || "-",
            })
          : customerInfoMessage;

        // Otomatik 2 kez retry + usta hattı kopuksa dükkan ana hattına fallback
        whatsappResult = await sendBookingWhatsAppWithFallback({
          shop,
          barberId: barberId ? String(barberId) : undefined,
          barberName: barberName ? String(barberName) : undefined,
          toPhone: cleanCustomerPhoneRaw,
          text: finalConfirmationMessage,
          contextLabel: "online-notify-booking",
        });
      }
    }

    const externalWebhookUrl =
      process.env.BOOKING_WEBHOOK_URL || process.env.WHATSAPP_WEBHOOK_URL;

    if (externalWebhookUrl) {
      await fetch(externalWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(webhookPayload),
      }).catch((err) => {
        console.warn("Harici webhook gönderim uyarısı:", err);
      });
    }

    return NextResponse.json({
      ok: true,
      dispatched: true,
      whatsapp: whatsappResult,
      payload: webhookPayload,
    });
  } catch (error) {
    console.error("[Notify Booking Exception]:", error);
    return NextResponse.json(
      { ok: false, error: (error as Error)?.message || "Invalid payload" },
      { status: 400 }
    );
  }
}
