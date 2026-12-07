import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { TenantShop } from "@/data/mockData";

export interface EvolutionPairResult {
  ok: boolean;
  instanceName: string;
  phoneNumber: string;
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
        return {
          ok: true,
          instanceName: cleanInstance,
          phoneNumber: cleanPhone,
          alreadyConnected: true,
        };
      }
    }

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
