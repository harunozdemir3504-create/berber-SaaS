import { NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  buildBarberInstanceName,
  buildShopInstanceName,
  getEvolutionConfig,
  getInstanceStatus,
  normalizeEvolutionPhone,
  sanitizeEvolutionInstanceName,
  sendEvolutionMessage,
} from "@/lib/evolution";
import { getShopBookingUrl, SITE_URL } from "@/lib/siteConfig";
import {
  DEFAULT_AUTO_REPLY_COOLDOWN_HOURS,
  DEFAULT_AUTO_REPLY_MAX_COUNT,
  DEFAULT_AUTO_REPLY_MESSAGE,
  type Barber,
  type TenantShop,
} from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

interface MemoryAutoReplyWindow {
  windowStartedAt: number;
  count: number;
  lockUntil?: number;
}

interface ResolvedSender {
  replyTarget: string;
  cooldownKey: string;
  isLidFallback: boolean;
}

// Eşzamanlı/çift webhook teslimatlarına karşı in-memory hız kilidi (Kalıcı sayaç ve pencere Supabase'dedir)
const globalForAutoReply = globalThis as unknown as {
  __waAutoReplyWindowMem?: Map<string, MemoryAutoReplyWindow>;
  __waDisconnectAlertCooldownMap?: Map<string, number>;
};
const memoryAutoReplyMap: Map<string, MemoryAutoReplyWindow> =
  globalForAutoReply.__waAutoReplyWindowMem ??
  (globalForAutoReply.__waAutoReplyWindowMem = new Map<
    string,
    MemoryAutoReplyWindow
  >());

const DISCONNECT_ALERT_COOLDOWN_MS = 15 * 60 * 1000; // 15 dakika (aynı instance için spam koruması)
const disconnectAlertCooldownMap: Map<string, number> =
  globalForAutoReply.__waDisconnectAlertCooldownMap ??
  (globalForAutoReply.__waDisconnectAlertCooldownMap = new Map<
    string,
    number
  >());

function logWebhookSkip(
  reason: string,
  details: Record<string, unknown> = {}
): void {
  console.log("[WhatsApp Webhook] skipped", { reason, ...details });
}

function normalizeTurkishLocale(input: string): string {
  return String(input || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTurkishForMatch(input: string): string {
  return normalizeTurkishLocale(input)
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c");
}

function compactWithoutSpaces(input: string): string {
  return normalizeTurkishForMatch(input).replace(/\s+/g, "");
}

function extractMessageText(messageObj: unknown, depth = 0): string {
  if (!messageObj || typeof messageObj !== "object" || depth > 8) return "";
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

  const doc = msg.documentMessage as Record<string, unknown> | undefined;
  if (typeof doc?.caption === "string" && doc.caption.trim()) {
    return doc.caption.trim();
  }

  const btnResp = msg.buttonsResponseMessage as Record<string, unknown> | undefined;
  if (btnResp) {
    const btnText =
      (typeof btnResp.selectedDisplayText === "string" && btnResp.selectedDisplayText.trim()) ||
      (typeof btnResp.selectedButtonId === "string" && btnResp.selectedButtonId.trim()) ||
      (typeof btnResp.text === "string" && btnResp.text.trim()) ||
      (typeof btnResp.contentText === "string" && btnResp.contentText.trim()) ||
      "";
    if (btnText) return btnText;
  }

  const tplBtn = msg.templateButtonReplyMessage as Record<string, unknown> | undefined;
  if (tplBtn) {
    const tplText =
      (typeof tplBtn.selectedDisplayText === "string" && tplBtn.selectedDisplayText.trim()) ||
      (typeof tplBtn.selectedId === "string" && tplBtn.selectedId.trim()) ||
      "";
    if (tplText) return tplText;
  }

  const listResp = msg.listResponseMessage as Record<string, unknown> | undefined;
  if (listResp) {
    const singleSelect = listResp.singleSelectReply as Record<string, unknown> | undefined;
    const listText =
      (typeof listResp.title === "string" && listResp.title.trim()) ||
      (typeof singleSelect?.selectedRowId === "string" && singleSelect.selectedRowId.trim()) ||
      "";
    if (listText) return listText;
  }

  // Ephemeral / ViewOnce vb. iç içe sarılı sarmalayıcılar için özyinelemeli çıkarma
  const wrapperKeys = [
    "ephemeralMessage",
    "viewOnceMessage",
    "viewOnceMessageV2",
    "viewOnceMessageV2Extension",
    "documentWithCaptionMessage",
    "editedMessage",
  ] as const;

  for (const wrapperKey of wrapperKeys) {
    const wrapped = msg[wrapperKey] as Record<string, unknown> | undefined;
    if (wrapped?.message) {
      const inner = extractMessageText(wrapped.message, depth + 1);
      if (inner) return inner;
    }
  }

  const protocolMsg = msg.protocolMessage as Record<string, unknown> | undefined;
  if (protocolMsg?.editedMessage) {
    const inner = extractMessageText(protocolMsg.editedMessage, depth + 1);
    if (inner) return inner;
  }

  return "";
}

function tryNormalizePhoneCandidate(candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.toLowerCase().endsWith("@lid")) return null;
  const digitsPart = trimmed.split("@")[0] || "";
  return normalizeEvolutionPhone(digitsPart);
}

function resolveSenderTarget(
  remoteJid: string,
  keyObj: Record<string, unknown>,
  firstMsg: Record<string, unknown>,
  rawData: unknown
): ResolvedSender | null {
  const lowerJid = remoteJid.toLowerCase();

  if (lowerJid.endsWith("@lid")) {
    const rawDataObj =
      rawData && typeof rawData === "object" && !Array.isArray(rawData)
        ? (rawData as Record<string, unknown>)
        : undefined;
    const rawDataKey =
      rawDataObj?.key && typeof rawDataObj.key === "object"
        ? (rawDataObj.key as Record<string, unknown>)
        : undefined;

    const altCandidates = [
      keyObj.remoteJidAlt,
      rawDataKey?.remoteJidAlt,
      firstMsg.senderPn,
      rawDataObj?.senderPn,
      keyObj.participantAlt,
      rawDataKey?.participantAlt,
      keyObj.senderPn,
    ];

    for (const candidate of altCandidates) {
      const normalized = tryNormalizePhoneCandidate(candidate);
      if (normalized) {
        return {
          replyTarget: normalized,
          cooldownKey: normalized,
          isLidFallback: false,
        };
      }
    }

    // Gerçek telefon numarası yoksa asla 90 ekleme veya normalizasyon yapma; tam @lid JID'ini sakla
    const lidIdentifier = remoteJid.split("@")[0]?.trim() || "";
    if (!lidIdentifier) {
      return null;
    }

    return {
      replyTarget: remoteJid,
      cooldownKey: lowerJid,
      isLidFallback: true,
    };
  }

  const normalized = tryNormalizePhoneCandidate(remoteJid);
  if (!normalized) {
    return null;
  }

  return {
    replyTarget: normalized,
    cooldownKey: normalized,
    isLidFallback: false,
  };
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

function extractIncomingInstance(
  payload: Record<string, unknown>,
  requestUrl?: string
): string {
  const candidates: unknown[] = [
    payload.instance,
    payload.instanceName,
    (payload.instance as Record<string, unknown> | undefined)?.instanceName,
    (payload.instance as Record<string, unknown> | undefined)?.name,
    (payload.data as Record<string, unknown> | undefined)?.instance,
    (payload.data as Record<string, unknown> | undefined)?.instanceName,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim().length > 0) {
      return c.trim();
    }
  }
  if (requestUrl) {
    try {
      const qInst = new URL(requestUrl).searchParams.get("instance");
      if (qInst && qInst.trim()) return qInst.trim();
    } catch {
      // ignore
    }
  }
  return "";
}

function instanceNamesMatch(candidate: string | undefined | null, incoming: string): boolean {
  if (!candidate || typeof candidate !== "string") return false;
  const rawCand = candidate.trim().toLowerCase();
  const rawInc = incoming.trim().toLowerCase();
  if (!rawCand || !rawInc) return false;
  if (rawCand === rawInc) return true;

  const sanCand = sanitizeEvolutionInstanceName(rawCand);
  const sanInc = sanitizeEvolutionInstanceName(rawInc);
  if (sanCand && sanInc && sanCand === sanInc) return true;

  const compactCand = sanCand.replace(/[-_]/g, "");
  const compactInc = sanInc.replace(/[-_]/g, "");
  return Boolean(compactCand && compactInc && compactCand === compactInc);
}

function findMatchingShopAndBarber(
  shops: TenantShop[],
  incomingInstance: string
): { shop: TenantShop; matchedBarber?: Barber } | null {
  if (!incomingInstance.trim()) return null;

  // 1) Önce usta/personel bazlı tanımlı whatsappInstance eşleşmesini kontrol et
  for (const shop of shops) {
    if (!shop || !Array.isArray(shop.barbers)) continue;
    const matchedBarber = shop.barbers.find(
      (b) =>
        b &&
        !b.isAnyOption &&
        Boolean(b.whatsappInstance?.trim()) &&
        instanceNamesMatch(b.whatsappInstance, incomingInstance)
    );
    if (matchedBarber) {
      return { shop, matchedBarber };
    }
  }

  // 2) Dükkanın ana WhatsApp instance'ı ile eşleştir
  for (const shop of shops) {
    if (!shop) continue;
    const shopCandidates = [
      shop.whatsappInstanceName,
      shop.shopSettings?.whatsappInstanceName,
      buildShopInstanceName(shop),
    ];
    if (shopCandidates.some((c) => instanceNamesMatch(c, incomingInstance))) {
      return { shop };
    }
  }

  // 3) Fallback: Usta için standart önerilen instance adıyla (shop-<slug>-<usta>) eşleştir
  for (const shop of shops) {
    if (!shop || !Array.isArray(shop.barbers)) continue;
    const matchedBarber = shop.barbers.find(
      (b) =>
        b &&
        !b.isAnyOption &&
        instanceNamesMatch(buildBarberInstanceName(shop, b), incomingInstance)
    );
    if (matchedBarber) {
      return { shop, matchedBarber };
    }
  }

  return null;
}

function extractConnectionUpdateFields(payload: Record<string, unknown>): {
  state: string;
  statusReason: string;
  isDisconnect: boolean;
} {
  const dataObj =
    payload.data && typeof payload.data === "object" && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : {};

  const rawState =
    dataObj.state ??
    dataObj.status ??
    payload.state ??
    payload.status ??
    "";
  const state = typeof rawState === "string" ? rawState.trim() : String(rawState || "").trim();
  const stateLower = state.toLowerCase();

  const rawReason =
    dataObj.statusReason ??
    dataObj.reason ??
    dataObj.disconnectReason ??
    payload.statusReason ??
    payload.reason ??
    "";
  const statusReason =
    rawReason !== null && rawReason !== undefined ? String(rawReason).trim() : "";
  const reasonLower = statusReason.toLowerCase();

  const isDisconnect =
    stateLower === "close" ||
    stateLower === "closed" ||
    stateLower === "loggedout" ||
    stateLower === "logged_out" ||
    stateLower === "disconnected" ||
    stateLower === "logout" ||
    statusReason === "401" ||
    reasonLower.includes("401") ||
    reasonLower.includes("loggedout") ||
    reasonLower.includes("logged_out");

  return { state, statusReason, isDisconnect };
}

async function resolveWorkingAlertInstance(
  shops: TenantShop[],
  disconnectedInstance: string
): Promise<string | null> {
  const envAlertInstance = (process.env.ADMIN_ALERT_INSTANCE || "").trim();
  if (
    envAlertInstance &&
    !instanceNamesMatch(envAlertInstance, disconnectedInstance)
  ) {
    return envAlertInstance;
  }

  // ADMIN_ALERT_INSTANCE tanımlı değilse veya kopan instance ile aynıysa çalışan başka bir aktif instance bul
  const candidates: string[] = [];
  const seen = new Set<string>();
  const pushCandidate = (name?: string | null) => {
    const clean = (name || "").trim();
    if (!clean) return;
    if (instanceNamesMatch(clean, disconnectedInstance)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(clean);
  };

  for (const shop of shops) {
    if (!shop) continue;
    pushCandidate(shop.whatsappInstanceName);
    pushCandidate(shop.shopSettings?.whatsappInstanceName);
    if (Array.isArray(shop.barbers)) {
      for (const barber of shop.barbers) {
        if (barber && !barber.isAnyOption) {
          pushCandidate(barber.whatsappInstance);
        }
      }
    }
  }

  for (const candidate of candidates) {
    const status = await getInstanceStatus(candidate);
    if (status.connected) {
      return candidate;
    }
  }

  return null;
}

async function handleConnectionUpdateEvent(
  payload: Record<string, unknown>,
  requestUrl: string
): Promise<NextResponse> {
  const rawInstance = extractIncomingInstance(payload, requestUrl);
  if (!rawInstance) {
    logWebhookSkip("connection_update_missing_instance");
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "connection_update_missing_instance",
    });
  }

  const { state, statusReason, isDisconnect } =
    extractConnectionUpdateFields(payload);

  if (!isDisconnect) {
    console.log("[WhatsApp Webhook] connection_update_ignored", {
      instance: rawInstance,
      state: state || "unknown",
      statusReason: statusReason || null,
    });
    return NextResponse.json({
      ok: true,
      ignored: true,
      reason: "connection_state_not_closed",
      instance: rawInstance,
      state,
      statusReason,
    });
  }

  // Dükkan & Usta bilgisini Supabase app_state üzerinden çöz
  let shops: TenantShop[] = [];
  if (isSupabaseConfigured && supabase) {
    const { data: stateRow, error: stateErr } = await supabase
      .from("app_state")
      .select("data")
      .eq("key", "global_state")
      .maybeSingle();

    if (stateErr) {
      console.warn(
        "[WhatsApp Webhook] connection_update db read warning:",
        stateErr.message
      );
    } else if (
      Array.isArray((stateRow?.data as { shops?: TenantShop[] } | null)?.shops)
    ) {
      shops = (stateRow?.data as { shops?: TenantShop[] }).shops as TenantShop[];
    }
  }

  const matched = findMatchingShopAndBarber(shops, rawInstance);
  const shopName = matched?.shop?.name || "Bilinmeyen Dükkan";
  const lineLabel = matched?.matchedBarber
    ? matched.matchedBarber.name
    : "Ana Hat";
  const reasonDisplay = statusReason
    ? state
      ? `${statusReason} (${state})`
      : statusReason
    : state || "close";

  console.error("[WhatsApp Disconnect Alert] Bağlantı koptu!", {
    shopName,
    shopSlug: matched?.shop?.slug || null,
    line: lineLabel,
    barberId: matched?.matchedBarber?.id || null,
    instance: rawInstance,
    state: state || "close",
    statusReason: statusReason || null,
    timestamp: new Date().toISOString(),
  });

  // Aynı instance için 15 dakikalık bellek içi spam koruması
  const cooldownKey = rawInstance.trim().toLowerCase();
  const nowMs = Date.now();
  const lastAlertMs = disconnectAlertCooldownMap.get(cooldownKey) || 0;
  if (lastAlertMs > 0 && nowMs - lastAlertMs < DISCONNECT_ALERT_COOLDOWN_MS) {
    const remainingSec = Math.ceil(
      (DISCONNECT_ALERT_COOLDOWN_MS - (nowMs - lastAlertMs)) / 1000
    );
    console.log("[WhatsApp Disconnect Alert] cooldown_active", {
      instance: rawInstance,
      remainingSec,
    });
    return NextResponse.json({
      ok: true,
      event: "connection.update",
      alertSent: false,
      reason: "disconnect_alert_cooldown",
      instance: rawInstance,
      remainingSec,
    });
  }

  const adminAlertPhone = (process.env.ADMIN_ALERT_PHONE || "").trim();
  if (!adminAlertPhone) {
    console.warn(
      "[WhatsApp Disconnect Alert] ADMIN_ALERT_PHONE tanımlı değil; uyarı yalnızca sunucu loguna yazıldı.",
      { instance: rawInstance, shopName, line: lineLabel, reason: reasonDisplay }
    );
    return NextResponse.json({
      ok: true,
      event: "connection.update",
      alertSent: false,
      reason: "admin_alert_phone_not_configured",
      instance: rawInstance,
    });
  }

  if (!getEvolutionConfig().configured) {
    console.warn(
      "[WhatsApp Disconnect Alert] Evolution API yapılandırılmamış; WhatsApp uyarısı gönderilemedi."
    );
    return NextResponse.json({
      ok: true,
      event: "connection.update",
      alertSent: false,
      reason: "evolution_not_configured",
      instance: rawInstance,
    });
  }

  const alertInstance = await resolveWorkingAlertInstance(shops, rawInstance);
  if (!alertInstance) {
    console.error(
      "[WhatsApp Disconnect Alert] Uyarı gönderecek aktif başka bir Evolution instance bulunamadı.",
      { disconnectedInstance: rawInstance, shopName, line: lineLabel }
    );
    return NextResponse.json({
      ok: true,
      event: "connection.update",
      alertSent: false,
      reason: "no_active_alert_instance",
      instance: rawInstance,
    });
  }

  // Eşzamanlı kopma webhook'larında çift gönderimi engellemek için cooldown'ı hemen işaretle
  disconnectAlertCooldownMap.set(cooldownKey, nowMs);

  const alertMessage = [
    "⚠️ WhatsApp Bağlantısı Koptu!",
    `Dükkan: ${shopName}`,
    `Hat/Usta: ${lineLabel}`,
    `Instance: ${rawInstance}`,
    `Sebep: ${reasonDisplay}`,
  ].join("\n");

  const sendRes = await sendEvolutionMessage(
    alertInstance,
    adminAlertPhone,
    alertMessage,
    { maxRetries: 1 }
  );

  if (!sendRes.ok) {
    // Gönderim başarısız olduysa cooldown'ı geri al ki sonraki denemede tekrar şans olsun
    if (lastAlertMs > 0) {
      disconnectAlertCooldownMap.set(cooldownKey, lastAlertMs);
    } else {
      disconnectAlertCooldownMap.delete(cooldownKey);
    }
    console.error("[WhatsApp Disconnect Alert] WhatsApp uyarısı gönderilemedi:", {
      alertInstance,
      adminAlertPhone,
      disconnectedInstance: rawInstance,
      error: sendRes.error || sendRes.reason || "unknown",
    });
  } else {
    console.log("[WhatsApp Disconnect Alert] Yönetici uyarısı gönderildi:", {
      alertInstance,
      adminAlertPhone: sendRes.toPhone || adminAlertPhone,
      disconnectedInstance: rawInstance,
      shopName,
      line: lineLabel,
    });
  }

  return NextResponse.json({
    ok: true,
    event: "connection.update",
    alertSent: sendRes.ok,
    alertInstance,
    instance: rawInstance,
    shopName,
    line: lineLabel,
    reason: reasonDisplay,
  });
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
      logWebhookSkip("invalid_webhook_secret");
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
      logWebhookSkip("empty_payload");
      return NextResponse.json({ ok: true, ignored: true, reason: "empty_payload" });
    }

    // 1. Event kontrolü: Hem "MESSAGES_UPSERT" hem "CONNECTION_UPDATE" desteklenir
    const rawEvent = String(payload.event || "").trim();
    const normalizedEvent = rawEvent.toLowerCase().replace(/_/g, ".");

    if (normalizedEvent === "connection.update") {
      return await handleConnectionUpdateEvent(payload, request.url);
    }

    if (normalizedEvent !== "messages.upsert") {
      logWebhookSkip("unsupported_event", { event: rawEvent });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "unsupported_event",
        event: rawEvent,
      });
    }

    // 2. Instance adını çek (Multi-tenant eşleştirme anahtarı — string, nesne veya ?instance= formatını destekler)
    const rawInstance = extractIncomingInstance(payload, request.url);

    if (!rawInstance) {
      logWebhookSkip("missing_instance");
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
      logWebhookSkip("no_messages", { instance: rawInstance });
      return NextResponse.json({ ok: true, ignored: true, reason: "no_messages" });
    }

    const firstMsg = items[0];
    const keyObj = (firstMsg.key || {}) as Record<string, unknown>;

    // ZORUNLU KORUMA 1: Kendi gönderdiğimiz mesajları en başta sessizce atla (sonsuz döngü koruması)
    if (keyObj.fromMe === true) {
      return NextResponse.json({ ok: true, ignored: true, reason: "from_me" });
    }

    // ZORUNLU KORUMA 2: Grup (@g.us) mesajlarını en başta sessizce atla
    const remoteJid = String(keyObj.remoteJid || "").trim();
    const lowerJid = remoteJid.toLowerCase();
    if (lowerJid.endsWith("@g.us")) {
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "group_message",
      });
    }

    // Durum yayını (status@broadcast), kanallar veya boş remoteJid
    if (
      !remoteJid ||
      lowerJid === "status@broadcast" ||
      lowerJid.includes("@broadcast") ||
      lowerJid.includes("@newsletter")
    ) {
      logWebhookSkip("broadcast_or_newsletter", {
        instance: rawInstance,
        remoteJid,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "group_or_broadcast",
      });
    }

    // Mesaj metnini güvenli çek (conversation, extendedTextMessage, imageMessage, buttonsResponseMessage, ephemeral/viewOnce iç içe)
    const incomingText = extractMessageText(firstMsg.message);
    if (!incomingText) {
      const messageKeys =
        firstMsg.message && typeof firstMsg.message === "object"
          ? Object.keys(firstMsg.message as Record<string, unknown>)
          : [];
      logWebhookSkip("empty_text", {
        instance: rawInstance,
        remoteJid,
        messageKeys,
      });
      return NextResponse.json({ ok: true, ignored: true, reason: "empty_text" });
    }

    // Gönderen hedefini çöz (@lid için önce key.remoteJidAlt / data.senderPn, yoksa doğrudan key.remoteJid fallback)
    const sender = resolveSenderTarget(remoteJid, keyObj, firstMsg, rawData);
    if (!sender) {
      const skipReason = lowerJid.endsWith("@lid")
        ? "lid_unresolved"
        : "invalid_sender_phone";
      logWebhookSkip(skipReason, {
        instance: rawInstance,
        remoteJid,
        remoteJidAlt: keyObj.remoteJidAlt ?? null,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: skipReason,
      });
    }

    if (!isSupabaseConfigured || !supabase || !getEvolutionConfig().configured) {
      logWebhookSkip("service_not_configured", {
        instance: rawInstance,
        target: sender.replyTarget,
      });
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
      logWebhookSkip("db_error", {
        instance: rawInstance,
        error: stateErr.message,
      });
      return NextResponse.json({ ok: true, ignored: true, reason: "db_error" });
    }

    const shops = Array.isArray(
      (stateRow?.data as { shops?: TenantShop[] } | null)?.shops
    )
      ? ((stateRow?.data as { shops?: TenantShop[] }).shops as TenantShop[])
      : [];

    const matched = findMatchingShopAndBarber(shops, rawInstance);
    if (!matched) {
      const knownInstances = shops.flatMap((s) => [
        s.whatsappInstanceName || s.shopSettings?.whatsappInstanceName || buildShopInstanceName(s),
        ...(Array.isArray(s.barbers)
          ? s.barbers
              .map((b) => b?.whatsappInstance)
              .filter((v): v is string => Boolean(v && v.trim()))
          : []),
      ]);
      console.error("[WhatsApp Webhook] shop_not_found_for_instance", {
        incomingInstance: rawInstance,
        shopCount: shops.length,
        knownInstances,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "shop_not_found_for_instance",
        instance: rawInstance,
      });
    }

    const { shop, matchedBarber } = matched;

    const settings = shop.shopSettings;

    // ZORUNLU KORUMA 3: Dükkanın oto-cevap ayarı kapalıysa hemen 200 OK dön
    if (settings?.autoReplyEnabled !== true) {
      logWebhookSkip("auto_reply_disabled", {
        instance: rawInstance,
        shopSlug: shop.slug,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "auto_reply_disabled",
      });
    }

    // 5. Anahtar kelime eşleştirme (.toLocaleLowerCase("tr-TR").trim() + Türkçe karakter duyarsız eşleştirme)
    const rawKeywords = String(settings.autoReplyKeywords || "");
    const keywordList = rawKeywords
      .split(",")
      .map((k) => k.toLocaleLowerCase("tr-TR").trim())
      .filter((k) => k.length > 0);

    if (keywordList.length === 0) {
      logWebhookSkip("no_keyword", {
        detail: "no_keywords_configured",
        instance: rawInstance,
        shopSlug: shop.slug,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "no_keyword",
      });
    }

    const localeText = normalizeTurkishLocale(incomingText);
    const normText = normalizeTurkishForMatch(localeText);
    const compactText = compactWithoutSpaces(localeText);

    const matchedKeyword = keywordList.find((kw) => {
      const localeKw = normalizeTurkishLocale(kw);
      const normKw = normalizeTurkishForMatch(localeKw);
      const compactKw = compactWithoutSpaces(localeKw);
      if (!localeKw) return false;
      return (
        localeText.includes(localeKw) ||
        normText.includes(normKw) ||
        (compactKw.length >= 3 && compactText.includes(compactKw))
      );
    });

    if (!matchedKeyword) {
      logWebhookSkip("no_keyword", {
        detail: "keyword_not_matched",
        instance: rawInstance,
        shopSlug: shop.slug,
        target: sender.replyTarget,
        textPreview: localeText.slice(0, 80),
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "no_keyword",
      });
    }

    // 6. Kalıcı Bekleme Süresi (Cooldown) ve Pencere İçi Maksimum Yanıt Kontrolü
    const shopId = shop.slug.trim().toLowerCase();
    const cooldownScope = matchedBarber
      ? `${shopId}:${matchedBarber.id}`
      : shopId;
    const cooldownPhoneKey = sender.cooldownKey;
    const cooldownHours =
      Number.isFinite(Number(settings.autoReplyCooldownHours)) &&
      Number(settings.autoReplyCooldownHours) > 0
        ? Number(settings.autoReplyCooldownHours)
        : DEFAULT_AUTO_REPLY_COOLDOWN_HOURS;
    const maxReplyCount =
      Number.isFinite(Number(settings.autoReplyMaxCount)) &&
      Number(settings.autoReplyMaxCount) >= 1
        ? Math.min(20, Math.round(Number(settings.autoReplyMaxCount)))
        : DEFAULT_AUTO_REPLY_MAX_COUNT;
    const cooldownMs = cooldownHours * 60 * 60 * 1000;
    const nowMs = Date.now();
    const memKey = `${cooldownScope}:${cooldownPhoneKey}`;

    const prevMemState = memoryAutoReplyMap.get(memKey);
    if (prevMemState?.lockUntil && nowMs < prevMemState.lockUntil) {
      logWebhookSkip("cooldown", {
        detail: "concurrent_reply_in_progress",
        shopSlug: shop.slug,
        target: sender.replyTarget,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "cooldown",
        detail: "concurrent_reply_in_progress",
      });
    }

    if (
      prevMemState &&
      nowMs - prevMemState.windowStartedAt < cooldownMs &&
      prevMemState.count >= maxReplyCount
    ) {
      logWebhookSkip("cooldown", {
        detail: "cooldown_limit_reached_memory",
        shopSlug: shop.slug,
        target: sender.replyTarget,
        replyCount: prevMemState.count,
        maxReplyCount,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "cooldown",
        detail: "cooldown_limit_reached_memory",
        replyCount: prevMemState.count,
        maxReplyCount,
      });
    }

    let currentWindowStartMs = nowMs;
    let currentCount = 0;
    let dbHasWindowColumns = true;

    try {
      const { data: logRow, error: logErr } = await supabase
        .from("whatsapp_auto_reply_logs")
        .select("last_replied_at, reply_count, window_started_at")
        .eq("shop_id", cooldownScope)
        .eq("normalized_phone", cooldownPhoneKey)
        .maybeSingle();

      if (logErr) {
        // Yeni kolonlar henüz Supabase'de eklenmediyse geriye dönük uyumlu fallback okuma yap
        dbHasWindowColumns = false;
        const { data: legacyRow, error: legacyErr } = await supabase
          .from("whatsapp_auto_reply_logs")
          .select("last_replied_at")
          .eq("shop_id", cooldownScope)
          .eq("normalized_phone", cooldownPhoneKey)
          .maybeSingle();

        if (!legacyErr && legacyRow?.last_replied_at) {
          const lastRepliedMs = new Date(legacyRow.last_replied_at).getTime();
          if (!Number.isNaN(lastRepliedMs) && nowMs - lastRepliedMs < cooldownMs) {
            currentWindowStartMs = lastRepliedMs;
            currentCount = 1;
          }
        }
      } else if (logRow) {
        const rawWindowStart = logRow.window_started_at || logRow.last_replied_at;
        const parsedWindowStart = rawWindowStart
          ? new Date(rawWindowStart).getTime()
          : Number.NaN;
        const parsedCount =
          Number.isFinite(Number(logRow.reply_count)) &&
          Number(logRow.reply_count) >= 1
            ? Math.round(Number(logRow.reply_count))
            : 1;

        if (!Number.isNaN(parsedWindowStart) && nowMs - parsedWindowStart < cooldownMs) {
          currentWindowStartMs = parsedWindowStart;
          currentCount = parsedCount;
        }
      }
    } catch (logReadErr) {
      console.warn("[WhatsApp Webhook] Cooldown okuma uyarısı:", logReadErr);
    }

    // Bellek içi aktif pencere sayacı DB'den büyükse (ör. yeni kolonlar henüz yoksa) senkron tut
    if (
      prevMemState &&
      nowMs - prevMemState.windowStartedAt < cooldownMs &&
      prevMemState.count > currentCount
    ) {
      currentWindowStartMs = prevMemState.windowStartedAt;
      currentCount = prevMemState.count;
    }

    if (currentCount >= maxReplyCount) {
      memoryAutoReplyMap.set(memKey, {
        windowStartedAt: currentWindowStartMs,
        count: currentCount,
      });
      logWebhookSkip("cooldown", {
        detail: "cooldown_limit_reached_db",
        shopSlug: shop.slug,
        target: sender.replyTarget,
        replyCount: currentCount,
        maxReplyCount,
      });
      return NextResponse.json({
        ok: true,
        ignored: true,
        reason: "cooldown",
        detail: "cooldown_limit_reached_db",
        replyCount: currentCount,
        maxReplyCount,
      });
    }

    const nextCount = currentCount + 1;
    const nextWindowStartMs = currentCount === 0 ? nowMs : currentWindowStartMs;

    // Eşzamanlı ikinci webhook'u engellemek için belleği kısa süreli kilitle
    memoryAutoReplyMap.set(memKey, {
      windowStartedAt: nextWindowStartMs,
      count: nextCount,
      lockUntil: nowMs + 10_000,
    });

    // 7. İnsan benzeri 1.5 - 2 saniye bekleme (Ban koruması)
    const delayMs = 1500 + Math.floor(Math.random() * 500);
    await sleep(delayMs);

    // SADECE ilgili dükkanın `/s/[shopSlug]` randevu linkini üret (usta hattından geldiyse ?barber=<id> ile ustayı ön-seç)
    const baseBookingLink = getShopBookingUrl(shop.slug).replace(
      /^http:\/\/localhost:\d+/i,
      SITE_URL.replace(/\/+$/, "")
    );
    const bookingLink = matchedBarber
      ? `${baseBookingLink}?barber=${encodeURIComponent(matchedBarber.id)}`
      : baseBookingLink;

    const rawTemplate =
      settings.autoReplyMessage && settings.autoReplyMessage.trim().length > 0
        ? settings.autoReplyMessage.trim()
        : DEFAULT_AUTO_REPLY_MESSAGE;

    const replaceVars = (tpl: string) =>
      tpl
        .replace(/\{link\}/gi, bookingLink)
        .replace(/\{dukkan\}/gi, shop.name || "")
        .replace(/\{berber\}/gi, matchedBarber?.name || shop.name || "");

    const renderedReply = rawTemplate.includes("{link}")
      ? replaceVars(rawTemplate)
      : `${replaceVars(rawTemplate)}\n${bookingLink}`;

    // Mesaj hangi Evolution instance'ına geldiyse (dükkan ana hattı veya 2. usta hattı) doğrudan o hattan yanıt ver!
    const instanceToUse = rawInstance.trim();

    const sendRes = await sendEvolutionMessage(
      instanceToUse,
      sender.replyTarget,
      renderedReply
    );

    if (sendRes.ok) {
      console.log("[WhatsApp Webhook] auto_reply_sent", {
        instance: instanceToUse,
        shopSlug: shop.slug,
        barberId: matchedBarber?.id || null,
        target: sender.replyTarget,
        matchedKeyword,
        bookingLink,
      });
      // Kilit süresini kaldır, güncel sayaç ve pencereyi bellekte tut
      memoryAutoReplyMap.set(memKey, {
        windowStartedAt: nextWindowStartMs,
        count: nextCount,
      });

      // Kalıcı cooldown/sayaç kaydını yaz (hata olursa akışı kırma)
      try {
        const nowIso = new Date().toISOString();
        const windowIso = new Date(nextWindowStartMs).toISOString();
        if (dbHasWindowColumns) {
          const { error: upsertErr } = await supabase
            .from("whatsapp_auto_reply_logs")
            .upsert(
              {
                shop_id: cooldownScope,
                normalized_phone: cooldownPhoneKey,
                matched_keyword: matchedKeyword,
                last_replied_at: nowIso,
                reply_count: nextCount,
                window_started_at: windowIso,
              },
              { onConflict: "shop_id,normalized_phone" }
            );

          if (upsertErr) {
            // Kolon eksikse eski şema ile güvenli fallback yaz
            await supabase.from("whatsapp_auto_reply_logs").upsert(
              {
                shop_id: cooldownScope,
                normalized_phone: cooldownPhoneKey,
                matched_keyword: matchedKeyword,
                last_replied_at: nowIso,
              },
              { onConflict: "shop_id,normalized_phone" }
            );
          }
        } else {
          await supabase.from("whatsapp_auto_reply_logs").upsert(
            {
              shop_id: cooldownScope,
              normalized_phone: cooldownPhoneKey,
              matched_keyword: matchedKeyword,
              last_replied_at: nowIso,
            },
            { onConflict: "shop_id,normalized_phone" }
          );
        }
      } catch (logWriteErr) {
        console.warn("[WhatsApp Webhook] Cooldown yazma uyarısı:", logWriteErr);
      }
    } else {
      console.error("[WhatsApp Webhook] auto_reply_send_failed", {
        reason: sender.isLidFallback ? "lid_unresolved" : "send_failed",
        instance: instanceToUse,
        shopSlug: shop.slug,
        barberId: matchedBarber?.id || null,
        target: sender.replyTarget,
        lidFallback: sender.isLidFallback,
        sendResult: sendRes,
      });

      // Gönderilemediyse bellek durumunu önceki haline döndür
      if (prevMemState) {
        memoryAutoReplyMap.set(memKey, {
          windowStartedAt: prevMemState.windowStartedAt,
          count: prevMemState.count,
        });
      } else {
        memoryAutoReplyMap.delete(memKey);
      }
    }

    return NextResponse.json({
      ok: true,
      replied: sendRes.ok,
      shopSlug: shop.slug,
      matchedKeyword,
      lidFallback: sender.isLidFallback,
      replyCount: sendRes.ok ? nextCount : currentCount,
      maxReplyCount,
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
