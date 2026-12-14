import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  buildWhatsAppUrl,
  formatPhoneForWhatsApp,
  DEFAULT_SHOP_WHATSAPP_PHONE,
} from "@/lib/whatsapp";
import {
  EvolutionSendResult,
  getEvolutionConfig,
  matchesShopIdentifier,
  resolveBookingWhatsAppInstance,
  sendEvolutionMessage,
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

    const formattedShopPhone = formatPhoneForWhatsApp(
      shopPhone,
      DEFAULT_SHOP_WHATSAPP_PHONE
    );
    const formattedCustomerPhone = formatPhoneForWhatsApp(
      customerPhone,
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
        customerPhone,
        formattedCustomerPhone,
        formattedShopPhone,
      },
      whatsappLinks: {
        notifyBarberUrl: buildWhatsAppUrl(
          shopPhone,
          customerToBarberMessage,
          DEFAULT_SHOP_WHATSAPP_PHONE
        ),
        approveCustomerUrl: buildWhatsAppUrl(
          customerPhone,
          barberApprovalMessage,
          DEFAULT_SHOP_WHATSAPP_PHONE
        ),
        remindCustomerUrl: buildWhatsAppUrl(
          customerPhone,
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

    // İlgili dükkanın Evolution API WhatsApp otomasyonu aktifse (whatsappEnabled === true ve whatsappInstanceName doluysa)
    // doğrudan dükkanın kendi hattından gönder; değilse sessizce atla.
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
      const resolvedWa = resolveBookingWhatsAppInstance(
        shop,
        barberId ? String(barberId) : undefined,
        barberName ? String(barberName) : undefined
      );

      if (shop && resolvedWa.instanceName) {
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

        whatsappResult = await sendEvolutionMessage(
          resolvedWa.instanceName,
          customerPhone,
          finalConfirmationMessage
        );
      }
    }

    // Eğer ortam değişkeninde harici bir Webhook URL (WhatsApp Business API, Make, Zapier, n8n, Telegram vb.)
    // tanımlanmışsa arka planda otomatik olarak tetiklenir.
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
    return NextResponse.json(
      { ok: false, error: (error as Error)?.message || "Invalid payload" },
      { status: 400 }
    );
  }
}
