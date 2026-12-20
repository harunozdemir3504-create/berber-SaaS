export const DEFAULT_SHOP_WHATSAPP_PHONE = "905550000000";

/**
 * iPhone Rehberi, iOS Safari Otomatik Doldurma veya WhatsApp'tan kopyalanan
 * görünmez Unicode yönlendirme/biçimlendirme karakterlerini (LRE, PDF, LRM, RLM, LRI, PDI, ZWSP, BOM, NBSP)
 * temizler ve Arapça/Farsça/Tam-genişlikli rakamları standart ASCII rakamlara çevirir.
 */
export function stripInvisiblePhoneChars(raw?: string | null): string {
  if (!raw) return "";
  let text = String(raw);
  try {
    text = text.normalize("NFKC");
  } catch {
    // Eski ortamlarda normalize hatasını yoksay
  }
  // Doğu Arapça (٠-٩) ve Farsça (۰-۹) rakamları ASCII 0-9'a çevir
  text = text
    .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06f0));

  // Görünmez Unicode kontrol/yönlendirme karakterlerini sil, NBSP'yi normal boşluğa çevir
  return text
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\u00AD]/g, "")
    .replace(/\u00A0/g, " ")
    .trim();
}

/**
 * Telefon numarasındaki görünmez Unicode karakterlerini, boşlukları, parantezleri,
 * tireleri ve + işaretini tamamen temizleyip yalnızca ASCII rakamları (0-9) döndürür.
 */
export function sanitizePhoneDigits(raw?: string | null): string {
  const cleaned = stripInvisiblePhoneChars(raw);
  if (!cleaned) return "";
  return cleaned.replace(/\D/g, "");
}

/**
 * Türkiye telefon numarasını her türlü girdi formatından
 * (iPhone rehber kopyası, +90 (5xx) xxx-xx-xx, 0090 05xx..., +90 05xx..., 90905xx..., 05xx..., 5xx...)
 * kesin olarak 12 haneli `905xxxxxxxxx` (veya sabit hat için `90xxxxxxxxxx`) formatına çevirir.
 * Geçerli bir numara değilse `null` döner.
 */
export function normalizeTurkishPhoneTo90(raw?: string | null): string | null {
  let digits = sanitizePhoneDigits(raw);
  if (!digits || digits.length < 10) return null;

  // Uluslararası 00 ön ekini kaldır (örn: 0090532... -> 90532..., 00900532... -> 900532...)
  if (digits.startsWith("00")) {
    digits = digits.replace(/^00+/, "");
  }

  // iOS otomatik doldurma / çift ülke kodu tekrarlarını düzelt (örn: 90905321234567 -> 905321234567)
  while (digits.startsWith("9090") && digits.length >= 14) {
    digits = digits.slice(2);
  }

  // +90 (0532)... veya 90 0532... gibi 900 ile başlayan girişleri düzelt -> 90532...
  while (digits.startsWith("900") && digits.length >= 13) {
    digits = "90" + digits.slice(3);
  }

  // Başındaki sıfırları kaldır (örn: 05321234567 -> 5321234567, 0905321234567 -> 905321234567)
  if (digits.startsWith("0")) {
    digits = digits.replace(/^0+/, "");
    // 0900532... gibi birleşik durum kaldıysa tekrar temizle
    while (digits.startsWith("900") && digits.length >= 13) {
      digits = "90" + digits.slice(3);
    }
  }

  if (digits.length < 10) return null;

  // Standart 12 haneli 90XXXXXXXXXX
  if (digits.startsWith("90") && digits.length === 12) {
    return digits;
  }

  // Standart 10 haneli 5XXXXXXXXX (veya alan kodlu sabit hat 212XXXXXXX)
  if (digits.length === 10) {
    return `90${digits}`;
  }

  // 12 haneden uzunsa ve sonu geçerli 10 haneli Türkiye cep numarası (5XXXXXXXXX) ile bitiyorsa
  // (örn: 90005321234567 vb. öneki bozuk kopyalamalar)
  if (digits.length > 12 && /^(?:0|90)+5\d{9}$/.test(digits)) {
    return `90${digits.slice(-10)}`;
  }

  // Yabancı ülke kodlu geçerli uluslararası numaralar (11-15 hane, 90 ile başlamayan)
  if (!digits.startsWith("90") && digits.length >= 11 && digits.length <= 15) {
    // Eğer aslında sonu 5XXXXXXXXX olan bozuk Türkiye numarasıysa (örn: 0532... yukarıda yakalanır)
    return digits;
  }

  if (digits.length > 10) {
    return `90${digits.slice(-10)}`;
  }

  return null;
}

/**
 * Müşteri telefon numarasının geçerli, aranabilir gerçek bir cep numarası olup olmadığını denetler.
 * Boş string, "-", "Belirtilmedi", eksik haneli veya sahte numaraları geçersiz sayar.
 */
export function hasValidCustomerPhone(phone?: string | null): boolean {
  if (!phone) return false;
  const trimmed = stripInvisiblePhoneChars(phone);
  const lower = trimmed.toLowerCase();
  if (
    !trimmed ||
    trimmed === "-" ||
    trimmed === "--" ||
    lower === "belirtilmedi" ||
    lower === "telefon belirtilmedi" ||
    lower === "numara yok" ||
    lower === "numara girilmedi" ||
    lower === "yok" ||
    lower === "null" ||
    lower === "undefined"
  ) {
    return false;
  }
  const normalized = normalizeTurkishPhoneTo90(trimmed);
  return Boolean(normalized && normalized.length >= 11);
}

/**
 * Müşterinin veya dükkanın telefon numarasını (başında 0, +90, 0090, görünmez iPhone Unicode karakterleri,
 * boşluk, parantez veya tire olsun ya da olmasın) temizleyip sadece rakamlardan oluşan
 * `905XXXXXXXXX` (veya sabit hat için `902XXXXXXXXX`) formatına çevirir.
 */
export function formatPhoneForWhatsApp(
  phone?: string | null,
  fallbackPhone: string = DEFAULT_SHOP_WHATSAPP_PHONE
): string {
  const normalized = normalizeTurkishPhoneTo90(phone);
  if (!normalized) return fallbackPhone;
  return normalized;
}

/**
 * Verilen telefon numarası ve mesaj metni ile https://wa.me/905XXXXXXXXX?text=...
 * formatında tam uyumlu WhatsApp bağlantısı üretir.
 * Eğer telefon geçerli değilse "#" döndürerek boş/hatalı yönlendirmeyi önler.
 */
export function buildWhatsAppUrl(
  phone: string | null | undefined,
  message: string,
  fallbackPhone?: string
): string {
  if (!hasValidCustomerPhone(phone)) {
    if (fallbackPhone && hasValidCustomerPhone(fallbackPhone)) {
      const formatted = formatPhoneForWhatsApp(fallbackPhone);
      return `https://wa.me/${formatted}?text=${encodeURIComponent(message)}`;
    }
    return "#";
  }
  const formattedPhone = formatPhoneForWhatsApp(phone);
  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Telefon numarasını küçük ve kompakt alanlarda okunaklı, boşluklu formata çevirir.
 * Örn:
 * "05321234567" -> "0532 123 45 67"
 * "5321234567"  -> "0532 123 45 67"
 * "905321234567" -> "0532 123 45 67"
 * "\u202A+90 (532) 123-45-67\u202C" -> "0532 123 45 67"
 */
export function formatPhoneDisplay(phone?: string | null): string {
  if (!hasValidCustomerPhone(phone)) return "";
  const normalized90 = normalizeTurkishPhoneTo90(phone);
  if (normalized90 && normalized90.startsWith("90") && normalized90.length === 12) {
    const local11 = `0${normalized90.slice(2)}`;
    return `${local11.slice(0, 4)} ${local11.slice(4, 7)} ${local11.slice(7, 9)} ${local11.slice(9, 11)}`;
  }

  let digits = sanitizePhoneDigits(phone);
  if (!digits) return "";

  if (digits.startsWith("0090")) {
    digits = digits.slice(4);
  } else if (digits.startsWith("90") && digits.length === 12) {
    digits = digits.slice(2);
  }

  if (!digits.startsWith("0") && digits.length === 10) {
    digits = "0" + digits;
  }

  if (digits.length === 11 && digits.startsWith("0")) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 7)} ${digits.slice(7, 9)} ${digits.slice(9, 11)}`;
  }

  if (digits.length > 7) {
    return digits.replace(/(\d{3,4})(?=\d)/g, "$1 ");
  }

  return stripInvisiblePhoneChars(phone);
}
