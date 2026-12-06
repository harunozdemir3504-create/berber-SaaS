import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  buildShopInstanceName,
  getEvolutionConfig,
  normalizeEvolutionPhone,
  sendEvolutionMessage,
} from "@/lib/evolution";
import { getShopBookingUrl, SITE_URL } from "@/lib/siteConfig";
import {
  DEFAULT_AUTO_REPLY_COOLDOWN_HOURS,
  DEFAULT_AUTO_REPLY_MESSAGE,
  type TenantShop,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Eşzamanlı/çift webhook teslimatlarına karşı in-memory hız kilidi (Kalıcı cooldown Supabase'dedir)
const globalForAutoReply = globalThis as unknown as {
  __waAutoReplyCooldownMem?: Map<string, number>;
};
const memoryCooldownMap: Map<string, number> =
  globalForAutoReply.__waAutoReplyCooldownMem ??
  (globalForAutoReply.__waAutoReplyCooldownMem = new Map<string, number>());

function normalizeTurkishForMatch(input: string): string {
  return String(input || "")
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .replace(/Ş/g, "s")
    .replace(/ş/g, "s")
    .replace(/Ğ/g, "g")
    .replace(/ğ/g, "g")
    .replace(/Ü/g, "u")
    .replace(/ü/g, "u")
    .replace(/Ö/g, "o")
    .replace(/ö/g, "o")
    .replace(/Ç/g, "c")
    .replace(/ç/g, "c")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function compactWithoutSpaces(input: string): string {
  return normalizeTurkishForMatch(input).replace(/\s+/g, "");
}

function extractMessageText(messageObj: unknown): string {
  if (!messageObj || typeof messageObj !== "object") return "";
  const msg = messageObj as Record<string, unknown>;

  if (typeof msg.conversation === "string" && msg.conversation.trim()) {
    return msg.conversation.trim();
  }

  const ext = msg.extendedTextMessage as Record<string, unknown> | undefined;
  if (typeof ext?.text === "string" && ext.text.trim()) {
    return ext.text.trim();
  }

  const img = msg.imageMessage as Record<string, unknown> | undefined;
  if (typeof img?.caption === "string" && img.caption.trim()) {
    return img.caption.trim();
  }

  const vid = msg.videoMessage as Record<string, unknown> | undefined;
  if (typeof vid?.caption === "string" && vid.caption.trim()) {
    return vid.caption.trim();
  }

  // Ephemeral / ViewOnce sarmalayıcıları için özyinelemeli çıkarma
  const ephemeral = msg.ephemeralMessage as Record<string, unknown> | undefined;
  if (ephemeral?.message) {
    const inner = extractMessageText(ephemeral.message);
    if (inner) return inner;
  }

  const viewOnce = msg.viewOnceMessage as Record<string, unknown> | undefined;
  if (viewOnce?.message) {
    const inner = extractMessageText(viewOnce.message);
    if (inner) return inner;
  }

  return "";
}

function verifyOptionalWebhookSecret(request: Request): boolean {
  const expected = (process.env.WHATSAPP_WEBHOOK_SECRET || "").trim();
  if (!expected) return true; // Tanımlı değilse mevcut sistemi kırmadan çalış

  const url = new URL(request.url);
  const querySecret = (url.searchParams.get("secret") || "").trim();
  const headerSecret = (
    request.headers.get("x-webhook-secret") ||
    request.headers.get("apikey") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    ""
  ).trim();

  return querySecret === expected || headerSecret === expected;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function matchesShopInstance(shop: TenantShop, incomingInstance: string): boolean {
  const target = incomingInstance.trim().toLowerCase();
  if (!target) return false;

  const candidates = [
    shop.whatsappInstanceName,
    shop.shopSettings?.whatsappInstanceName,
    buildShopInstanceName(shop),
  ]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase());

  return candidates.includes(target);
}

/**
 * GET /api/whatsapp-webhook
 * Evolution API veya manuel sağlık kontrolü için hızlı 200 OK döner.
 */
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "whatsapp-auto-reply-webhook",
  });
}

/**
 * POST /api/whatsapp-webhook
 * Evolution API MESSAGES_UPSERT / messages.upsert webhook'unu karşılar.
 * Her durumda hızlıca 200 OK döner; ban/döngü korumaları ve multi-tenant izolasyonu zorunludur.
 */
export async function POST(request: Request) {
  try {
    if (!verifyOptionalWebhookSecret(request)) {
      return NextResponse.json(
        { ok: false, ignored: true, reason: "invalid_webhook_secret" },
        { status: 401 }
      );
    }

    const payload = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    if (!payload || typeof payload !== "object") {
      return NextResponse.json({ ok: true, ignored: true, reason: "empty_payload" });
    }

    // 1. Event kontrolü: Hem "MESSAGES_UPSERT" hem "messages.upsert" desteklenir
    const rawEvent = String(payload.event || "").trim();
    const normalizedEvent = rawEvent.toLowerCase().replace(/_/g, ".");
    if (normalizedEvent !== "messages.upsert") {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "unsupported_event",
        event: rawEvent,
      });
    }

    // 2. Instance adını çek (Multi-tenant eşleştirme anahtarı)
    const rawInstance = String(
      payload.instance ||
        payload.instanceName ||
        (payload.data as Record<string, unknown> | undefined)?.instance ||
        ""
    ).trim();

    if (!rawInstance) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "missing_instance",
      });
    }

    // 3. Mesaj öğelerini çıkar (Evolution v1/v2 tek obje veya dizi formatı)
    const rawData = payload.data;
    const items: Record<string, unknown>[] = Array.isArray(rawData)
      ? (rawData as Record<string, unknown>[])
      : rawData && typeof rawData === "object"
      ? Array.isArray((rawData as Record<string, unknown>).messages)
        ? ((rawData as Record<string, unknown>).messages as Record<string, unknown>[])
        : [rawData as Record<string, unknown>]
      : [];

    if (items.length === 0) {
      return NextResponse.json({ ok: true, ignored: true, reason: "no_messages" });
    }

    const firstMsg = items[0];
    const keyObj = (firstMsg.key || {}) as Record<string, unknown>;

    // ZORUNLU KORUMA 1: Kendi gönderdiğimiz mesajları kesinlikle yoksay (sonsuz döngü koruması)
    if (keyObj.fromMe === true) {
      return NextResponse.json({ ok: true, ignored: true, reason: "from_me" });
    }

    // ZORUNLU KORUMA 2: Grup (@g.us), durum yayını (status@broadcast) ve kanalları yoksay
    const remoteJid = String(keyObj.remoteJid || "").trim();
    const lowerJid = remoteJid.toLowerCase();
    if (
      !remoteJid ||
      lowerJid.endsWith("@g.us") ||
      lowerJid === "status@broadcast" ||
      lowerJid.includes("@broadcast") ||
      lowerJid.includes("@newsletter")
    ) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "group_or_broadcast",
      });
    }

    // Mesaj metnini güvenli çek
    const incomingText = extractMessageText(firstMsg.message);
    if (!incomingText) {
      return NextResponse.json({ ok: true, ignored: true, reason: "empty_text" });
    }

    // Gönderen telefon numarasını çıkar (@s.whatsapp.net veya @lid için remoteJidAlt fallback)
    const rawPhoneSource =
      lowerJid.endsWith("@lid") && typeof keyObj.remoteJidAlt === "string"
        ? keyObj.remoteJidAlt
        : remoteJid;
    const senderDigits = rawPhoneSource.split("@")[0] || "";
    const senderPhone = normalizeEvolutionPhone(senderDigits);

    if (!senderPhone) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "invalid_sender_phone",
      });
    }

    if (!isSupabaseConfigured || !supabase || !getEvolutionConfig().configured) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "service_not_configured",
      });
    }

    // 4. Sadece bu `instance`'a ait dükkanı bul (Multi-Tenant İzolasyon)
    const { data: stateRow, error: stateErr } = await supabase
      .from("app_state")
      .select("data")
      .eq("key", "global_state")
      .maybeSingle();

    if (stateErr) {
      console.warn("[WhatsApp Webhook] app_state okuma hatası:", stateErr.message);
      return NextResponse.json({ ok: true, ignored: true, reason: "db_error" });
    }

    const shops = Array.isArray(
      (stateRow?.data as { shops?: TenantShop[] } | null)?.shops
    )
      ? ((stateRow?.data as { shops?: TenantShop[] }).shops as TenantShop[])
      : [];

    const shop = shops.find((s) => matchesShopInstance(s, rawInstance));
    if (!shop) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "shop_not_found_for_instance",
      });
    }

    const settings = shop.shopSettings;

    // ZORUNLU KORUMA 3: Dükkanın oto-cevap ayarı kapalıysa hemen 200 OK dön
    if (settings?.autoReplyEnabled !== true) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "auto_reply_disabled",
      });
    }

    // 5. Anahtar kelime eşleştirme (Türkçe karakter ve büyük/küçük harf duyarsız)
    const rawKeywords = String(settings.autoReplyKeywords || "");
    const keywordList = rawKeywords
      .split(",")
      .map((k) => k.trim())
      .filter((k) => k.length > 0);

    if (keywordList.length === 0) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "no_keywords_configured",
      });
    }

    const normText = normalizeTurkishForMatch(incomingText);
    const compactText = compactWithoutSpaces(incomingText);

    const matchedKeyword = keywordList.find((kw) => {
      const normKw = normalizeTurkishForMatch(kw);
      const compactKw = compactWithoutSpaces(kw);
      if (!normKw) return false;
      return normText.includes(normKw) || (compactKw.length >= 3 && compactText.includes(compactKw));
    });

    if (!matchedKeyword) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "keyword_not_matched",
      });
    }

    // 6. Kalıcı Bekleme Süresi (Cooldown) Kontrolü
    const shopId = shop.slug.trim().toLowerCase();
    const cooldownHours =
      Number.isFinite(Number(settings.autoReplyCooldownHours)) &&
      Number(settings.autoReplyCooldownHours) > 0
        ? Number(settings.autoReplyCooldownHours)
        : DEFAULT_AUTO_REPLY_COOLDOWN_HOURS;
    const cooldownMs = cooldownHours * 60 * 60 * 1000;
    const nowMs = Date.now();
    const memKey = `${shopId}:${senderPhone}`;

    const lastMemAt = memoryCooldownMap.get(memKey);
    if (lastMemAt && nowMs - lastMemAt < cooldownMs) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "cooldown_active_memory",
      });
    }

    try {
      const { data: logRow, error: logErr } = await supabase
        .from("whatsapp_auto_reply_logs")
        .select("last_replied_at")
        .eq("shop_id", shopId)
        .eq("normalized_phone", senderPhone)
        .maybeSingle();

      if (!logErr && logRow?.last_replied_at) {
        const lastRepliedMs = new Date(logRow.last_replied_at).getTime();
        if (!Number.isNaN(lastRepliedMs) && nowMs - lastRepliedMs < cooldownMs) {
          memoryCooldownMap.set(memKey, lastRepliedMs);
          return NextResponse.json({
            ok: true,
            ignored: true,
            reason: "cooldown_active_db",
          });
        }
      }
    } catch (logReadErr) {
      console.warn("[WhatsApp Webhook] Cooldown okuma uyarısı:", logReadErr);
    }

    // Eşzamanlı ikinci webhook'u engellemek için belleği hemen kilitle
    memoryCooldownMap.set(memKey, nowMs);

    // 7. İnsan benzeri 1.5 - 2 saniye bekleme (Ban koruması)
    const delayMs = 1500 + Math.floor(Math.random() * 500);
    await sleep(delayMs);

    // SADECE ilgili dükkanın `/s/[shopSlug]` randevu linkini üret
    const bookingLink = getShopBookingUrl(shop.slug).replace(
      /^http:\/\/localhost:\d+/i,
      SITE_URL.replace(/\/+$/, "")
    );
    const rawTemplate =
      settings.autoReplyMessage && settings.autoReplyMessage.trim().length > 0
        ? settings.autoReplyMessage.trim()
        : DEFAULT_AUTO_REPLY_MESSAGE;

    const renderedReply = rawTemplate.includes("{link}")
      ? rawTemplate
          .replace(/\{link\}/gi, bookingLink)
          .replace(/\{dukkan\}/gi, shop.name || "")
      : `${rawTemplate.replace(/\{dukkan\}/gi, shop.name || "")}\n${bookingLink}`;

    const instanceToUse =
      (shop.whatsappInstanceName || shop.shopSettings?.whatsappInstanceName || rawInstance).trim();

    const sendRes = await sendEvolutionMessage(
      instanceToUse,
      senderPhone,
      renderedReply
    );

    if (sendRes.ok) {
      // Kalıcı cooldown kaydını yaz (hata olursa akışı kırma)
      try {
        await supabase.from("whatsapp_auto_reply_logs").upsert(
          {
            shop_id: shopId,
            normalized_phone: senderPhone,
            matched_keyword: matchedKeyword,
            last_replied_at: new Date().toISOString(),
          },
          { onConflict: "shop_id,normalized_phone" }
        );
      } catch (logWriteErr) {
        console.warn("[WhatsApp Webhook] Cooldown yazma uyarısı:", logWriteErr);
      }
    } else {
      // Gönderilemediyse bellek kilidini serbest bırak
      memoryCooldownMap.delete(memKey);
    }

    return NextResponse.json({
      ok: true,
      replied: sendRes.ok,
      shopSlug: shop.slug,
      matchedKeyword,
      sendResult: sendRes,
    });
  } catch (err) {
    console.warn("[WhatsApp Webhook Exception]:", err);
    // Webhook her durumda 200 OK döner (Evolution retry döngüsünü önlemek için)
    return NextResponse.json({
      ok: true,
      replied: false,
      error: err instanceof Error ? err.message : "Unexpected error",
    });
  }
}
