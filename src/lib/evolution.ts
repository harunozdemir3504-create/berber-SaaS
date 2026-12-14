import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { Barber, TenantShop } from "@/data/mockData";
import { SITE_URL } from "@/lib/siteConfig";

export interface EvolutionPairResult {
  ok: boolean;
  instanceName: string;
  phoneNumber: string;
  pairingCode?: string;
  formattedPairingCode?: string;
  alreadyConnected?: boolean;
  error?: string;
}

export interface EvolutionQrResult {
  ok: boolean;
  instanceName: string;
  qrCodeBase64?: string;
  pairingCode?: string;
  formattedPairingCode?: string;
  alreadyConnected?: boolean;
  error?: string;
}

export interface EvolutionStatusResult {
  ok: boolean;
  instanceName: string;
  state: string;
  connected: boolean;
  error?: string;
}

export interface EvolutionSendResult {
  ok: boolean;
  instanceName?: string;
  toPhone?: string;
  skipped?: boolean;
  blocked?: boolean;
  status?: number;
  reason?: string;
  error?: string;
}

const CONNECT_TIMEOUT_MS = 12000;
const SEND_TIMEOUT_MS = 6000;

export function getEvolutionConfig(): {
  baseUrl: string;
  apiKey: string;
  configured: boolean;
} {
  const baseUrl = (process.env.EVOLUTION_API_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const apiKey = (process.env.EVOLUTION_API_KEY || "").trim();
  return {
    baseUrl,
    apiKey,
    configured: Boolean(baseUrl),
  };
}

/**
 * Telefon numarasındaki boşluk, tire, parantez, + vb. tüm karakterleri temizler.
 * Başında 0 varsa siler, 90 yoksa başına 90 ekler -> "905XXXXXXXXX"
 */
export function normalizeEvolutionPhone(
  rawPhone?: string | null
): string | null {
  if (!rawPhone) return null;
  let digits = String(rawPhone).replace(/\D/g, "");
  if (!digits || digits.length < 10) return null;

  if (digits.startsWith("0090")) {
    digits = digits.slice(2);
  }
  if (digits.startsWith("900") && digits.length === 13) {
    digits = "90" + digits.slice(3);
  }
  if (digits.startsWith("0")) {
    digits = digits.replace(/^0+/, "");
  }
  if (digits.length < 10) return null;

  if (!digits.startsWith("90")) {
    digits = `90${digits}`;
  }
  return digits;
}

/**
 * GÜVENLİK KİLİDİ: .env.local içinde WAHA_ALLOWED_PHONES tanımlıysa,
 * yalnızca listedeki numaralara mesaj gönderilmesine izin verir.
 */
export function isPhoneAllowedByGuard(normalizedPhone: string): boolean {
  const rawAllowlist = (process.env.WAHA_ALLOWED_PHONES || "").trim();
  if (!rawAllowlist) {
    return true;
  }

  const rawEntries = rawAllowlist
    .split(/[,;\s]+/)
    .map((entry) => entry.trim())
    .filter(Boolean);

  if (
    rawEntries.some(
      (entry) => entry.toLowerCase() === normalizedPhone.trim().toLowerCase()
    )
  ) {
    return true;
  }

  const allowedNumbers = rawEntries
    .map((entry) => normalizeEvolutionPhone(entry))
    .filter((val): val is string => Boolean(val));

  if (allowedNumbers.length === 0) {
    return true;
  }

  const targetLower = normalizedPhone.trim().toLowerCase();
  if (targetLower.endsWith("@lid")) {
    return false;
  }

  const comparablePhone = targetLower.endsWith("@s.whatsapp.net")
    ? normalizeEvolutionPhone(normalizedPhone.split("@")[0] || "")
    : normalizedPhone;

  return Boolean(comparablePhone && allowedNumbers.includes(comparablePhone));
}

/**
 * 8 haneli eşleştirme kodunu okunaklı "ABCD-1234" biçimine dönüştürür.
 */
export function formatPairingCodeDisplay(rawCode: string): string {
  const cleaned = rawCode.trim().replace(/[\s-]+/g, "").toUpperCase();
  if (cleaned.length === 8) {
    return `${cleaned.slice(0, 4)}-${cleaned.slice(4)}`;
  }
  return rawCode.trim();
}

function extractPairingCode(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;

  const directCandidates = [
    obj.pairingCode,
    (obj.qrcode as Record<string, unknown> | undefined)?.pairingCode,
    (obj.data as Record<string, unknown> | undefined)?.pairingCode,
    (
      (obj.data as Record<string, unknown> | undefined)?.qrcode as
        | Record<string, unknown>
        | undefined
    )?.pairingCode,
  ];

  for (const candidate of directCandidates) {
    if (typeof candidate === "string" && candidate.trim().length >= 6) {
      return candidate.trim();
    }
  }
  return null;
}

function extractQrCodeBase64(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const obj = payload as Record<string, unknown>;
  const qrObj = obj.qrcode as Record<string, unknown> | undefined;
  const dataObj = obj.data as Record<string, unknown> | undefined;
  const dataQrObj = dataObj?.qrcode as Record<string, unknown> | undefined;

  const candidates = [
    obj.base64,
    qrObj?.base64,
    dataObj?.base64,
    dataQrObj?.base64,
  ];

  for (const candidate of candidates) {
    if (typeof candidate === "string" && candidate.trim().length > 32) {
      const trimmed = candidate.trim();
      if (trimmed.startsWith("data:image/")) {
        return trimmed;
      }
      return `data:image/png;base64,${trimmed}`;
    }
  }
  return null;
}

function extractConnectionState(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "close";
  const obj = payload as Record<string, unknown>;
  const inst = obj.instance as Record<string, unknown> | undefined;
  const state =
    inst?.state ??
    inst?.status ??
    obj.state ??
    obj.status ??
    (obj.data as Record<string, unknown> | undefined)?.state;

  return typeof state === "string" && state.trim()
    ? state.trim().toLowerCase()
    : "close";
}

async function evolutionFetch(
  path: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const { baseUrl, apiKey, configured } = getEvolutionConfig();
  if (!configured) {
    throw new Error("EVOLUTION_API_URL ortam değişkeni tanımlı değil.");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers = new Headers(init.headers || {});
    if (apiKey) {
      headers.set("apikey", apiKey);
    }
    if (init.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    return await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Evolution API instance'ına /api/whatsapp-webhook URL'ini otomatik kaydeder (v2.2+, v2.0 ve v1 uyumlu).
 * Yeni açılan 2. usta veya dükkan instance'larının gelen mesajları webhook'a iletmesini garanti eder.
 */
export async function ensureInstanceWebhook(
  instanceName: string
): Promise<{ ok: boolean; webhookUrl?: string; error?: string }> {
  const cleanInstance = (instanceName || "").trim();
  if (!cleanInstance) {
    return { ok: false, error: "missing_instance_name" };
  }

  const { configured } = getEvolutionConfig();
  if (!configured) {
    return { ok: false, error: "evolution_not_configured" };
  }

  const baseSiteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    SITE_URL ||
    "https://viprandevusistemi.com.tr"
  )
    .trim()
    .replace(/\/+$/, "");

  const webhookSecret = (process.env.WHATSAPP_WEBHOOK_SECRET || "").trim();
  const webhookUrl = webhookSecret
    ? `${baseSiteUrl}/api/whatsapp-webhook?secret=${encodeURIComponent(webhookSecret)}`
    : `${baseSiteUrl}/api/whatsapp-webhook`;

  // Evolution API sürümleri arasında /webhook/set payload şemaları farklılık gösterir:
  // 1) v2.1 / v2.2 / v2.3: { webhook: { enabled, url, byEvents, base64, events } }
  // 2) v2.0.x:             { webhook: { enabled, url, webhookByEvents, webhookBase64, events } }
  // 3) v1.x:               { enabled, url, webhook_by_events, webhook_base64, events }
  const payloads: Record<string, unknown>[] = [
    {
      webhook: {
        enabled: true,
        url: webhookUrl,
        byEvents: false,
        base64: false,
        events: ["MESSAGES_UPSERT"],
      },
    },
    {
      webhook: {
        enabled: true,
        url: webhookUrl,
        webhookByEvents: false,
        webhookBase64: false,
        events: ["MESSAGES_UPSERT"],
      },
    },
    {
      enabled: true,
      url: webhookUrl,
      webhook_by_events: false,
      webhook_base64: false,
      events: ["MESSAGES_UPSERT"],
    },
  ];

  let lastStatus = 0;
  let lastErrBody = "";

  try {
    for (const payload of payloads) {
      const res = await evolutionFetch(
        `/webhook/set/${encodeURIComponent(cleanInstance)}`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        SEND_TIMEOUT_MS
      );

      if (res.ok) {
        console.log(
          `[Evolution ensureInstanceWebhook OK - ${cleanInstance}] -> ${webhookUrl}`
        );
        return { ok: true, webhookUrl };
      }

      lastStatus = res.status;
      lastErrBody = (await res.text().catch(() => "")).slice(0, 250);

      // Sadece şema/validation hatalarında (400/422) bir sonraki sürüm formatını dene
      if (res.status !== 400 && res.status !== 422) {
        break;
      }
    }

    console.error(
      `[Evolution ensureInstanceWebhook Error - ${cleanInstance}] HTTP ${lastStatus}:`,
      lastErrBody
    );
    return {
      ok: false,
      webhookUrl,
      error: `HTTP ${lastStatus}${lastErrBody ? `: ${lastErrBody}` : ""}`,
    };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Webhook ayarlama hatası";
    console.error(
      `[Evolution ensureInstanceWebhook Exception - ${cleanInstance}]:`,
      msg
    );
    return { ok: false, webhookUrl, error: msg };
  }
}

/**
 * 1) Önce Evolution API üzerinde instance yoksa oluşturur (POST /instance/create).
 * 2) Ardından telefon numarasıyla 8 haneli eşleştirme kodunu (pairingCode) çeker
 *    (GET /instance/connect/{instanceName}?number={temizNumara}).
 */
export async function createAndPairInstance(
  instanceName: string,
  phoneNumber: string
): Promise<EvolutionPairResult> {
  const cleanInstance = instanceName.trim();
  const cleanPhone = normalizeEvolutionPhone(phoneNumber);

  if (!cleanInstance) {
    return {
      ok: false,
      instanceName: cleanInstance,
      phoneNumber: phoneNumber || "",
      error: "Geçersiz instance adı.",
    };
  }

  if (!cleanPhone) {
    return {
      ok: false,
      instanceName: cleanInstance,
      phoneNumber: phoneNumber || "",
      error: "Geçersiz telefon numarası. Lütfen 905XXXXXXXXX formatında girin.",
    };
  }

  try {
    // Adım 1: Instance yoksa oluştur (zaten varsa hata vermeden devam et)
    let pairingFromCreate: string | null = null;
    const createRes = await evolutionFetch(
      "/instance/create",
      {
        method: "POST",
        body: JSON.stringify({
          instanceName: cleanInstance,
          integration: "WHATSAPP-BAILEYS",
          qrcode: false,
          number: cleanPhone,
        }),
      },
      CONNECT_TIMEOUT_MS
    );

    if (createRes.ok) {
      const createData = await createRes.json().catch(() => null);
      pairingFromCreate = extractPairingCode(createData);
      const createState = extractConnectionState(createData);
      if (createState === "open") {
        await ensureInstanceWebhook(cleanInstance);
        return {
          ok: true,
          instanceName: cleanInstance,
          phoneNumber: cleanPhone,
          alreadyConnected: true,
        };
      }
    } else {
      // Zaten mevcutsa (400/403/409) mevcut durumu kontrol et
      const statusCheck = await getInstanceStatus(cleanInstance);
      if (statusCheck.connected) {
        await ensureInstanceWebhook(cleanInstance);
        return {
          ok: true,
          instanceName: cleanInstance,
          phoneNumber: cleanPhone,
          alreadyConnected: true,
        };
      }
    }

    // Instance oluşturulduktan veya mevcut olduğu doğrulandıktan sonra webhook'u otomatik bağla
    await ensureInstanceWebhook(cleanInstance);

    // Adım 2: 8 haneli eşleştirme kodunu çek (GET /instance/connect/{instanceName}?number={cleanPhone})
    const connectRes = await evolutionFetch(
      `/instance/connect/${encodeURIComponent(cleanInstance)}?number=${encodeURIComponent(cleanPhone)}`,
      { method: "GET" },
      CONNECT_TIMEOUT_MS
    );

    const connectData = await connectRes.json().catch(() => null);

    if (!connectRes.ok) {
      if (pairingFromCreate) {
        return {
          ok: true,
          instanceName: cleanInstance,
          phoneNumber: cleanPhone,
          pairingCode: pairingFromCreate,
          formattedPairingCode: formatPairingCodeDisplay(pairingFromCreate),
        };
      }
      const errMsg =
        (connectData as Record<string, unknown> | null)?.message ||
        `Evolution connect hatası (HTTP ${connectRes.status})`;
      return {
        ok: false,
        instanceName: cleanInstance,
        phoneNumber: cleanPhone,
        error: Array.isArray(errMsg) ? errMsg.join(", ") : String(errMsg),
      };
    }

    const connectState = extractConnectionState(connectData);
    if (connectState === "open") {
      return {
        ok: true,
        instanceName: cleanInstance,
        phoneNumber: cleanPhone,
        alreadyConnected: true,
      };
    }

    const code = extractPairingCode(connectData) || pairingFromCreate;
    if (!code) {
      return {
        ok: false,
        instanceName: cleanInstance,
        phoneNumber: cleanPhone,
        error:
          "Evolution API eşleştirme kodu (pairingCode) döndürmedi. Lütfen numarayı ve Evolution API sürümünü kontrol edin.",
      };
    }

    return {
      ok: true,
      instanceName: cleanInstance,
      phoneNumber: cleanPhone,
      pairingCode: code,
      formattedPairingCode: formatPairingCodeDisplay(code),
    };
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const msg = isAbort
      ? `Evolution API zaman aşımı (${CONNECT_TIMEOUT_MS}ms)`
      : error instanceof Error
        ? error.message
        : "Evolution API bağlantı hatası";
    console.error(`[Evolution createAndPairInstance Error - ${cleanInstance}]:`, msg);
    return {
      ok: false,
      instanceName: cleanInstance,
      phoneNumber: cleanPhone,
      error: msg,
    };
  }
}

/**
 * 1) Evolution API üzerinde instance yoksa QR destekli oluşturur (POST /instance/create, qrcode: true).
 * 2) Bağlı değilse GET /instance/connect/{instanceName} ile QR kod (base64) döndürür.
 */
export async function createAndGetQrCode(
  instanceName: string
): Promise<EvolutionQrResult> {
  const cleanInstance = instanceName.trim();
  if (!cleanInstance) {
    return {
      ok: false,
      instanceName: cleanInstance,
      error: "Geçersiz instance adı.",
    };
  }

  try {
    let qrFromCreate: string | null = null;
    let pairingFromCreate: string | null = null;

    const createRes = await evolutionFetch(
      "/instance/create",
      {
        method: "POST",
        body: JSON.stringify({
          instanceName: cleanInstance,
          integration: "WHATSAPP-BAILEYS",
          qrcode: true,
        }),
      },
      CONNECT_TIMEOUT_MS
    );

    if (createRes.ok) {
      const createData = await createRes.json().catch(() => null);
      const createState = extractConnectionState(createData);
      if (createState === "open") {
        await ensureInstanceWebhook(cleanInstance);
        return {
          ok: true,
          instanceName: cleanInstance,
          alreadyConnected: true,
        };
      }
      qrFromCreate = extractQrCodeBase64(createData);
      pairingFromCreate = extractPairingCode(createData);
      if (qrFromCreate) {
        await ensureInstanceWebhook(cleanInstance);
        return {
          ok: true,
          instanceName: cleanInstance,
          qrCodeBase64: qrFromCreate,
          ...(pairingFromCreate
            ? {
                pairingCode: pairingFromCreate,
                formattedPairingCode: formatPairingCodeDisplay(pairingFromCreate),
              }
            : {}),
        };
      }
    } else {
      const statusCheck = await getInstanceStatus(cleanInstance);
      if (statusCheck.connected) {
        await ensureInstanceWebhook(cleanInstance);
        return {
          ok: true,
          instanceName: cleanInstance,
          alreadyConnected: true,
        };
      }
    }

    // Yeni veya mevcut QR instance'ına webhook URL'ini otomatik bağla
    await ensureInstanceWebhook(cleanInstance);

    const connectRes = await evolutionFetch(
      `/instance/connect/${encodeURIComponent(cleanInstance)}`,
      { method: "GET" },
      CONNECT_TIMEOUT_MS
    );
    const connectData = await connectRes.json().catch(() => null);

    if (!connectRes.ok) {
      const errMsg =
        (connectData as Record<string, unknown> | null)?.message ||
        `Evolution QR hatası (HTTP ${connectRes.status})`;
      return {
        ok: false,
        instanceName: cleanInstance,
        error: Array.isArray(errMsg) ? errMsg.join(", ") : String(errMsg),
      };
    }

    const connectState = extractConnectionState(connectData);
    if (connectState === "open") {
      return {
        ok: true,
        instanceName: cleanInstance,
        alreadyConnected: true,
      };
    }

    const qrBase64 = extractQrCodeBase64(connectData) || qrFromCreate;
    const code = extractPairingCode(connectData) || pairingFromCreate;

    if (!qrBase64 && !code) {
      return {
        ok: false,
        instanceName: cleanInstance,
        error:
          "Evolution API QR kod döndürmedi. Lütfen bağlantıyı yenileyip tekrar deneyin.",
      };
    }

    return {
      ok: true,
      instanceName: cleanInstance,
      ...(qrBase64 ? { qrCodeBase64: qrBase64 } : {}),
      ...(code
        ? {
            pairingCode: code,
            formattedPairingCode: formatPairingCodeDisplay(code),
          }
        : {}),
    };
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const msg = isAbort
      ? `Evolution API zaman aşımı (${CONNECT_TIMEOUT_MS}ms)`
      : error instanceof Error
        ? error.message
        : "Evolution API QR bağlantı hatası";
    console.error(`[Evolution createAndGetQrCode Error - ${cleanInstance}]:`, msg);
    return {
      ok: false,
      instanceName: cleanInstance,
      error: msg,
    };
  }
}

/**
 * GET /instance/connectionState/{instanceName} ile bağlantının "open" (aktif) olup olmadığını sorgular.
 */
export async function getInstanceStatus(
  instanceName: string
): Promise<EvolutionStatusResult> {
  const cleanInstance = (instanceName || "").trim();
  if (!cleanInstance) {
    return {
      ok: false,
      instanceName: "",
      state: "unconfigured",
      connected: false,
      error: "Instance adı boş.",
    };
  }

  try {
    const res = await evolutionFetch(
      `/instance/connectionState/${encodeURIComponent(cleanInstance)}`,
      { method: "GET" },
      SEND_TIMEOUT_MS
    );

    if (!res.ok) {
      return {
        ok: false,
        instanceName: cleanInstance,
        state: res.status === 404 ? "not_found" : "error",
        connected: false,
        error: `HTTP ${res.status}`,
      };
    }

    const data = await res.json().catch(() => null);
    const state = extractConnectionState(data);
    return {
      ok: true,
      instanceName: cleanInstance,
      state,
      connected: state === "open",
    };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Evolution durum sorgu hatası";
    console.warn(`[Evolution getInstanceStatus Warning - ${cleanInstance}]:`, msg);
    return {
      ok: false,
      instanceName: cleanInstance,
      state: "unreachable",
      connected: false,
      error: msg,
    };
  }
}

/**
 * DELETE /instance/logout/{instanceName} ve DELETE /instance/delete/{instanceName}
 * çağırarak oturumu ve instance'ı Evolution API'den tamamen kapatır.
 */
export async function disconnectInstance(
  instanceName: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanInstance = (instanceName || "").trim();
  if (!cleanInstance) {
    return { ok: true };
  }

  const { configured } = getEvolutionConfig();
  if (!configured) {
    return {
      ok: false,
      error: "EVOLUTION_API_URL ortam değişkeni tanımlı değil.",
    };
  }

  try {
    await evolutionFetch(
      `/instance/logout/${encodeURIComponent(cleanInstance)}`,
      { method: "DELETE" },
      CONNECT_TIMEOUT_MS
    ).catch(() => null);

    await evolutionFetch(
      `/instance/delete/${encodeURIComponent(cleanInstance)}`,
      { method: "DELETE" },
      CONNECT_TIMEOUT_MS
    ).catch(() => null);

    return { ok: true };
  } catch (error) {
    const msg =
      error instanceof Error ? error.message : "Evolution oturum kapatma hatası";
    console.warn(`[Evolution disconnectInstance Warning - ${cleanInstance}]:`, msg);
    return { ok: false, error: msg };
  }
}

/**
 * POST /message/sendText/{instanceName} ile dükkanın kendi WhatsApp hattından mesaj gönderir.
 * WAHA_ALLOWED_PHONES güvenlik kilidini denetler ve hata durumunda sistemi çökertmez.
 */
export async function sendEvolutionMessage(
  instanceName: string,
  toPhone: string | null | undefined,
  text: string
): Promise<EvolutionSendResult> {
  const cleanInstance = (instanceName || "").trim();
  if (!cleanInstance) {
    return {
      ok: false,
      skipped: true,
      reason: "missing_instance_name",
    };
  }

  const { configured } = getEvolutionConfig();
  if (!configured) {
    return {
      ok: false,
      instanceName: cleanInstance,
      skipped: true,
      reason: "evolution_not_configured",
    };
  }

  const rawTarget = String(toPhone || "").trim();
  const lowerTarget = rawTarget.toLowerCase();
  const isRawJid =
    (lowerTarget.endsWith("@lid") || lowerTarget.endsWith("@s.whatsapp.net")) &&
    (rawTarget.split("@")[0]?.trim().length || 0) > 0;

  // @lid veya @s.whatsapp.net JID geldiyse telefon normalizasyonunu (90 ekleme / rakam ayıklama) atla
  const cleanPhone = isRawJid ? rawTarget : normalizeEvolutionPhone(rawTarget);
  if (!cleanPhone) {
    return {
      ok: false,
      instanceName: cleanInstance,
      skipped: true,
      reason: "invalid_phone",
    };
  }

  // GÜVENLİK KİLİDİ: WAHA_ALLOWED_PHONES tanımlıysa sadece izinli numaralara gönder
  if (!isPhoneAllowedByGuard(cleanPhone)) {
    console.warn(
      `[Evolution Güvenlik Kilidi] Mesaj engellendi: ${cleanPhone} numarası WAHA_ALLOWED_PHONES listesinde yer almıyor (instance=${cleanInstance}).`
    );
    return {
      ok: false,
      instanceName: cleanInstance,
      toPhone: cleanPhone,
      blocked: true,
      reason: "blocked_by_allowed_phones_guard",
    };
  }

  const trimmedText = String(text || "").trim();
  if (!trimmedText) {
    return {
      ok: false,
      instanceName: cleanInstance,
      toPhone: cleanPhone,
      skipped: true,
      reason: "empty_text",
    };
  }

  try {
    let res = await evolutionFetch(
      `/message/sendText/${encodeURIComponent(cleanInstance)}`,
      {
        method: "POST",
        body: JSON.stringify({
          number: cleanPhone,
          text: trimmedText,
        }),
      },
      SEND_TIMEOUT_MS
    );

    // Evolution API v1 geriye dönük uyumluluk (textMessage.text bekliyorsa)
    if (res.status === 400) {
      const errBody = await res.text().catch(() => "");
      if (errBody.includes("textMessage")) {
        res = await evolutionFetch(
          `/message/sendText/${encodeURIComponent(cleanInstance)}`,
          {
            method: "POST",
            body: JSON.stringify({
              number: cleanPhone,
              textMessage: { text: trimmedText },
            }),
          },
          SEND_TIMEOUT_MS
        );
      } else {
        console.warn(
          `[Evolution] Mesaj gönderilemedi (HTTP 400, instance=${cleanInstance}) -> ${cleanPhone}:`,
          errBody.slice(0, 200)
        );
        return {
          ok: false,
          instanceName: cleanInstance,
          toPhone: cleanPhone,
          status: 400,
          error: "HTTP 400",
        };
      }
    }

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      console.warn(
        `[Evolution] Mesaj gönderilemedi (HTTP ${res.status}, instance=${cleanInstance}) -> ${cleanPhone}:`,
        errText.slice(0, 200)
      );
      return {
        ok: false,
        instanceName: cleanInstance,
        toPhone: cleanPhone,
        status: res.status,
        error: `HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      instanceName: cleanInstance,
      toPhone: cleanPhone,
      status: res.status,
    };
  } catch (error) {
    const isAbort = error instanceof Error && error.name === "AbortError";
    const msg = isAbort
      ? `Timeout (${SEND_TIMEOUT_MS}ms)`
      : error instanceof Error
        ? error.message
        : "Unknown Evolution error";
    console.warn(
      `[Evolution] Bağlantı/gönderim uyarısı (instance=${cleanInstance}, phone=${cleanPhone}): ${msg}`
    );
    return {
      ok: false,
      instanceName: cleanInstance,
      toPhone: cleanPhone,
      error: msg,
    };
  }
}

/**
 * Dükkan için benzersiz ve URL-güvenli Evolution instance adı üretir (örn: "shop-atelier-noir").
 */
export function buildShopInstanceName(shop: TenantShop): string {
  const existing = (
    shop.whatsappInstanceName ||
    shop.shopSettings?.whatsappInstanceName ||
    ""
  ).trim();
  if (existing) return existing;

  const rawId = (shop.id || shop.slug || "default")
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  return rawId.startsWith("shop-") ? rawId : `shop-${rawId}`;
}

/**
 * Super Admin kimlik doğrulama ve Supabase global_state yükleme yardımcısı.
 * Mevcut Super Admin Master PIN mekanizmasını doğrular; yetkisizse authorized: false döner.
 */
export async function loadAuthorizedGlobalState(request: Request): Promise<
  | {
      authorized: false;
      status: 401 | 500;
      error: string;
    }
  | {
      authorized: true;
      globalData: {
        shops?: TenantShop[];
        globalBlacklist?: unknown[];
        masterPin?: string;
        updatedByClientId?: string;
        [key: string]: unknown;
      };
      shops: TenantShop[];
    }
> {
  const headerPin = (
    request.headers.get("x-super-admin-pin") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    ""
  ).trim();

  if (!headerPin) {
    return {
      authorized: false,
      status: 401,
      error: "Yetkisiz erişim: Super Admin PIN gerekli.",
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      authorized: false,
      status: 500,
      error: "Supabase bağlantı değişkenleri tanımlı değil.",
    };
  }

  const { data: row, error: fetchError } = await supabase
    .from("app_state")
    .select("key, data")
    .eq("key", "global_state")
    .maybeSingle();

  if (fetchError) {
    console.error("[Admin WhatsApp API Supabase Fetch Error]:", fetchError);
    return {
      authorized: false,
      status: 500,
      error: fetchError.message,
    };
  }

  const globalData = ((row?.data as Record<string, unknown>) || {}) as {
    shops?: TenantShop[];
    globalBlacklist?: unknown[];
    masterPin?: string;
    updatedByClientId?: string;
    [key: string]: unknown;
  };

  const envMasterPin = (process.env.SUPER_ADMIN_MASTER_PIN || "").trim();
  const dbMasterPin =
    typeof globalData.masterPin === "string" && globalData.masterPin.trim()
      ? globalData.masterPin.trim()
      : "2006";

  const isValidPin = envMasterPin
    ? headerPin === envMasterPin || headerPin === dbMasterPin
    : headerPin === dbMasterPin || headerPin === "2006";

  if (!isValidPin) {
    return {
      authorized: false,
      status: 401,
      error: "Yetkisiz erişim: Geçersiz Super Admin PIN.",
    };
  }

  const shops = Array.isArray(globalData.shops) ? globalData.shops : [];
  return {
    authorized: true,
    globalData,
    shops,
  };
}

export function matchesShopIdentifier(
  shop: TenantShop,
  shopId: string
): boolean {
  const target = (shopId || "").trim().toLowerCase();
  if (!target) return false;
  return (
    (shop.id && shop.id.trim().toLowerCase() === target) ||
    shop.slug.trim().toLowerCase() === target
  );
}

/**
 * Evolution API instance adını güvenli ASCII/URL-uyumlu biçime temizler.
 */
export function sanitizeEvolutionInstanceName(raw: string): string {
  const trMap: Record<string, string> = {
    ç: "c",
    Ç: "c",
    ğ: "g",
    Ğ: "g",
    ı: "i",
    İ: "i",
    ö: "o",
    Ö: "o",
    ş: "s",
    Ş: "s",
    ü: "u",
    Ü: "u",
  };
  return String(raw || "")
    .trim()
    .split("")
    .map((ch) => trMap[ch] || ch)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * Usta / personel için varsayılan önerilen benzersiz Evolution API instance adı üretir.
 * Örn: "shop-atelier-noir-harun-usta"
 */
export function buildBarberInstanceName(
  shop: Pick<TenantShop, "id" | "slug" | "whatsappInstanceName" | "shopSettings">,
  barber: Pick<Barber, "id" | "name" | "whatsappInstance">
): string {
  const existing = (barber.whatsappInstance || "").trim();
  if (existing) return existing;

  const shopBase = sanitizeEvolutionInstanceName(
    shop.slug || shop.id || "shop"
  );
  const barberPart =
    sanitizeEvolutionInstanceName(barber.name || barber.id || "usta") || "usta";

  const prefix = shopBase.startsWith("shop-") ? shopBase : `shop-${shopBase}`;
  return `${prefix}-${barberPart}`.slice(0, 64);
}

/**
 * Dükkanın ana WhatsApp hattının aktif olup olmadığını döner.
 */
export function isShopMainWhatsAppEnabled(shop?: TenantShop | null): boolean {
  if (!shop) return false;
  const raw =
    shop.whatsappEnabled ??
    shop.whatsapp_enabled ??
    shop.shopSettings?.whatsappEnabled ??
    shop.shopSettings?.whatsapp_enabled;
  return raw === true;
}

/**
 * Randevu için gönderim yapılacak Evolution API instance adını çözer:
 * 1) Randevunun atandığı ustanın kendi `whatsappInstance` tanımı varsa doğrudan onu döner.
 * 2) Yoksa dükkanın ana WhatsApp hattı aktif ve tanımlıysa dükkanın ana instance'ını döner.
 * 3) Aksi halde boş string döner (gönderim sessizce atlanır).
 */
export function resolveBookingWhatsAppInstance(
  shop: TenantShop | null | undefined,
  barberId?: string | null,
  barberName?: string | null
): {
  instanceName: string;
  source: "barber" | "shop" | "none";
  barber?: Barber;
} {
  if (!shop) {
    return { instanceName: "", source: "none" };
  }

  const barbers = Array.isArray(shop.barbers) ? shop.barbers : [];
  const cleanBarberId = String(barberId || "").trim();
  const cleanBarberName = String(barberName || "")
    .trim()
    .toLocaleLowerCase("tr-TR");

  let matchedBarber: Barber | undefined;
  if (cleanBarberId && cleanBarberId !== "any") {
    matchedBarber = barbers.find(
      (b) => b && !b.isAnyOption && b.id === cleanBarberId
    );
  }
  if (!matchedBarber && cleanBarberName) {
    matchedBarber = barbers.find(
      (b) =>
        b &&
        !b.isAnyOption &&
        b.name.trim().toLocaleLowerCase("tr-TR") === cleanBarberName
    );
  }

  const barberInstance = (matchedBarber?.whatsappInstance || "").trim();
  if (barberInstance) {
    return {
      instanceName: barberInstance,
      source: "barber",
      barber: matchedBarber,
    };
  }

  const shopMainInstance = (
    shop.whatsappInstanceName ||
    shop.shopSettings?.whatsappInstanceName ||
    ""
  ).trim();

  if (isShopMainWhatsAppEnabled(shop) && shopMainInstance) {
    return {
      instanceName: shopMainInstance,
      source: "shop",
      barber: matchedBarber,
    };
  }

  return {
    instanceName: "",
    source: "none",
    barber: matchedBarber,
  };
}

/**
 * Hem Super Admin (`x-super-admin-pin`) hem de ilgili dükkanın admin paneli (`x-shop-admin-pin`)
 * için Supabase global_state doğrulaması yapar.
 * Dükkan admin PIN'i yalnızca kendi `shopId`'si ile eşleşirse yetki verir.
 */
export async function loadAuthorizedShopOrSuperAdminState(
  request: Request,
  shopId: string
): Promise<
  | {
      authorized: false;
      status: 400 | 401 | 404 | 500;
      error: string;
    }
  | {
      authorized: true;
      role: "super_admin" | "shop_admin";
      globalData: {
        shops?: TenantShop[];
        globalBlacklist?: unknown[];
        masterPin?: string;
        updatedByClientId?: string;
        [key: string]: unknown;
      };
      shops: TenantShop[];
      targetShop: TenantShop;
    }
> {
  const cleanShopId = (shopId || "").trim();
  if (!cleanShopId) {
    return {
      authorized: false,
      status: 400,
      error: "shopId parametresi zorunludur.",
    };
  }

  const superPin = (
    request.headers.get("x-super-admin-pin") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    ""
  ).trim();
  const shopPin = (request.headers.get("x-shop-admin-pin") || "").trim();

  if (!superPin && !shopPin) {
    return {
      authorized: false,
      status: 401,
      error: "Yetkisiz erişim: Yönetim PIN doğrulaması gerekli.",
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      authorized: false,
      status: 500,
      error: "Supabase bağlantı değişkenleri tanımlı değil.",
    };
  }

  const { data: row, error: fetchError } = await supabase
    .from("app_state")
    .select("key, data")
    .eq("key", "global_state")
    .maybeSingle();

  if (fetchError) {
    console.error("[Admin WhatsApp API Supabase Fetch Error]:", fetchError);
    return {
      authorized: false,
      status: 500,
      error: fetchError.message,
    };
  }

  const globalData = ((row?.data as Record<string, unknown>) || {}) as {
    shops?: TenantShop[];
    globalBlacklist?: unknown[];
    masterPin?: string;
    updatedByClientId?: string;
    [key: string]: unknown;
  };

  const shops = Array.isArray(globalData.shops) ? globalData.shops : [];
  const targetShop = shops.find((s) => matchesShopIdentifier(s, cleanShopId));
  if (!targetShop) {
    return {
      authorized: false,
      status: 404,
      error: "Belirtilen dükkan bulunamadı.",
    };
  }

  if (superPin) {
    const envMasterPin = (process.env.SUPER_ADMIN_MASTER_PIN || "").trim();
    const dbMasterPin =
      typeof globalData.masterPin === "string" && globalData.masterPin.trim()
        ? globalData.masterPin.trim()
        : "2006";

    const isValidSuper = envMasterPin
      ? superPin === envMasterPin || superPin === dbMasterPin
      : superPin === dbMasterPin || superPin === "2006";

    if (isValidSuper) {
      return {
        authorized: true,
        role: "super_admin",
        globalData,
        shops,
        targetShop,
      };
    }
  }

  if (shopPin) {
    const expectedShopPin = (targetShop.adminPin || "1234").trim();
    if (shopPin === expectedShopPin) {
      return {
        authorized: true,
        role: "shop_admin",
        globalData,
        shops,
        targetShop,
      };
    }
  }

  return {
    authorized: false,
    status: 401,
    error: "Yetkisiz erişim: Geçersiz yönetim PIN kodu.",
  };
}
