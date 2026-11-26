export interface WahaSendResult {
  ok: boolean;
  skipped?: boolean;
  chatId?: string;
  status?: number;
  reason?: string;
  error?: string;
}

const DEFAULT_WAHA_API_URL = "http://localhost:3000/api/sendText";
const DEFAULT_WAHA_API_KEY = "123456";
const DEFAULT_WAHA_SESSION = "session_01m88q890wa4n40sfkkpcsb0dr";
const DEFAULT_WAHA_TIMEOUT_MS = 5000;

/**
 * Telefon numarasındaki boşluk, tire, parantez, + gibi tüm rakam dışı karakterleri temizler.
 * Başında 0 varsa siler, 90 yoksa başına 90 ekler ve sonuna "@c.us" ekleyerek
 * WAHA chatId formatına (905XXXXXXXXX@c.us) dönüştürür.
 * Geçersiz veya eksik numaralar için null döndürür.
 */
export function formatPhoneToWahaChatId(
  phone?: string | null
): string | null {
  if (!phone) return null;

  // Boşluk, tire, parantez, + vb. tüm rakam dışı karakterleri temizle
  let digits = String(phone).replace(/\D/g, "");
  if (!digits || digits.length < 10) return null;

  // 0090 ile başlıyorsa baştaki 00'ı kaldır -> 90...
  if (digits.startsWith("0090")) {
    digits = digits.slice(2);
  }

  // +90 05XX... gibi yanlışlıkla 900 ile başlayan 13 haneli girişleri düzelt -> 905XX...
  if (digits.startsWith("900") && digits.length === 13) {
    digits = "90" + digits.slice(3);
  }

  // Başında 0 varsa sil (örn: 05321234567 -> 5321234567)
  if (digits.startsWith("0")) {
    digits = digits.replace(/^0+/, "");
  }

  if (digits.length < 10) return null;

  // Başında 90 yoksa başına 90 ekle
  if (!digits.startsWith("90")) {
    digits = `90${digits}`;
  }

  return `${digits}@c.us`;
}

/**
 * Docker üzerinde çalışan yerel WAHA (WhatsApp HTTP API) servisine metin mesajı gönderir.
 * Kısa timeout (varsayılan 5 saniye) ve sessiz hata yakalama içerir;
 * Docker/WAHA kapalı olsa bile ana akışı kesinlikle çökertmez veya dondurmaz.
 */
export async function sendWahaWhatsAppMessage(
  phone: string | null | undefined,
  text: string
): Promise<WahaSendResult> {
  const chatId = formatPhoneToWahaChatId(phone);
  if (!chatId) {
    return {
      ok: false,
      skipped: true,
      reason: "invalid_phone",
    };
  }

  const trimmedText = String(text || "").trim();
  if (!trimmedText) {
    return {
      ok: false,
      skipped: true,
      chatId,
      reason: "empty_text",
    };
  }

  const apiUrl = (process.env.WAHA_API_URL || DEFAULT_WAHA_API_URL).trim();
  const apiKey = (process.env.WAHA_API_KEY || DEFAULT_WAHA_API_KEY).trim();
  const session = (process.env.WAHA_SESSION || DEFAULT_WAHA_SESSION).trim();
  const parsedTimeout = Number(process.env.WAHA_TIMEOUT_MS);
  const timeoutMs =
    Number.isFinite(parsedTimeout) && parsedTimeout > 0
      ? parsedTimeout
      : DEFAULT_WAHA_TIMEOUT_MS;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "X-Api-Key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        session,
        chatId,
        text: trimmedText,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "");
      console.warn(
        `[WAHA] Mesaj gönderilemedi (HTTP ${response.status}) -> ${chatId}`,
        errorText.slice(0, 200)
      );
      return {
        ok: false,
        chatId,
        status: response.status,
        error: `HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      chatId,
      status: response.status,
    };
  } catch (error) {
    const isAbort =
      error instanceof Error && error.name === "AbortError";
    const message = isAbort
      ? `Timeout (${timeoutMs}ms)`
      : error instanceof Error
        ? error.message
        : "Unknown WAHA error";

    // Docker kapalıysa veya bağlantı reddedildiyse sistemi kırmadan sessizce logla
    console.warn(`[WAHA] Bağlantı/gönderim uyarısı (${chatId}): ${message}`);

    return {
      ok: false,
      chatId,
      error: message,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
