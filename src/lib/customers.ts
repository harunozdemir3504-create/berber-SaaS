import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  hasValidCustomerPhone,
  formatPhoneForWhatsApp,
  formatPhoneDisplay,
} from "@/lib/whatsapp";
import type { Appointment } from "@/data/mockData";

export interface CustomerRecord {
  id: string;
  shop_id: string;
  name: string;
  phone: string;
  normalized_phone: string;
  notes: string | null;
  no_show_count: number;
  is_blocked: boolean;
  last_visit_at: string | null;
  created_at: string;
  updated_at: string;
}

const GENERIC_GUEST_NAMES = new Set([
  "misafir",
  "misafir müşteri",
  "misafir musteri",
  "müşteri",
  "musteri",
]);

/**
 * Multi-tenant dükkan tanımlayıcısını (slug) standartlaştırır.
 */
export function normalizeShopId(shopSlug?: string | null): string {
  if (!shopSlug) return "";
  return String(shopSlug).trim().toLowerCase();
}

/**
 * Telefon numarasını yalnızca rakamlardan oluşan standart 905XXXXXXXXX formatına çevirir.
 * Geçerli bir telefon numarası değilse `null` döner.
 */
export function normalizeCustomerPhone(phone?: string | null): string | null {
  if (!hasValidCustomerPhone(phone)) return null;
  const formatted = formatPhoneForWhatsApp(phone, "");
  if (!formatted || formatted.length < 10) return null;
  return formatted;
}

/**
 * Girilen ismin "Misafir" gibi jenerik bir yer tutucu olup olmadığını kontrol eder.
 */
export function isGenericCustomerName(name?: string | null): boolean {
  if (!name) return true;
  const cleaned = String(name).trim().toLocaleLowerCase("tr-TR");
  return cleaned.length === 0 || GENERIC_GUEST_NAMES.has(cleaned);
}

/**
 * Randevu tarihi + saatinden ISO timestamptz (Türkiye +03:00) üretir.
 */
export function buildVisitTimestamp(dateIso?: string, timeStr?: string): string {
  if (dateIso && /^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    const safeTime =
      timeStr && /^\d{2}:\d{2}$/.test(timeStr) ? timeStr : "12:00";
    const parsed = new Date(`${dateIso}T${safeTime}:00+03:00`);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  return new Date().toISOString();
}

export interface UpsertCustomerInput {
  shopId: string;
  name: string;
  phone: string;
  lastVisitAt?: string;
}

/**
 * Hem manuel panel randevularında hem de online müşteri randevularında
 * arka planda ilgili dükkanın (shop_id) `customers` tablosuna güvenli UPSERT yapar.
 *
 * - Geçersiz/boş telefonlarda yazım yapmaz.
 * - Mevcut `notes`, `no_show_count`, `is_blocked` ve `created_at` alanlarını ASLA ezmez.
 * - Jenerik "Misafir" ismi, veritabanındaki gerçek müşteri isminin üzerine yazılmaz.
 * - Hata durumunda randevu akışını ASLA bloklamaz.
 */
export async function upsertCustomerForShop(
  input: UpsertCustomerInput
): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false;

  const shopId = normalizeShopId(input.shopId);
  const normalizedPhone = normalizeCustomerPhone(input.phone);
  if (!shopId || !normalizedPhone) return false;

  const rawName = String(input.name || "").trim();
  const displayPhone = formatPhoneDisplay(input.phone) || String(input.phone).trim();
  const visitAt = input.lastVisitAt || new Date().toISOString();
  const nowIso = new Date().toISOString();

  try {
    // Eğer gelen isim boş veya "Misafir" ise, kayıtlı müşterinin gerçek adını ezmeyelim
    if (isGenericCustomerName(rawName)) {
      const { data: existing, error: fetchErr } = await supabase
        .from("customers")
        .select("id, name")
        .eq("shop_id", shopId)
        .eq("normalized_phone", normalizedPhone)
        .maybeSingle();

      if (fetchErr) {
        console.warn("[Customer Auto-Save Check Warning]:", fetchErr.message);
        return false;
      }

      if (existing?.id) {
        const { error: updateErr } = await supabase
          .from("customers")
          .update({
            last_visit_at: visitAt,
            updated_at: nowIso,
          })
          .eq("id", existing.id)
          .eq("shop_id", shopId);

        if (updateErr) {
          console.warn("[Customer Auto-Save Update Warning]:", updateErr.message);
          return false;
        }
        return true;
      }
    }

    const safeName = rawName || "Misafir Müşteri";

    const { error } = await supabase.from("customers").upsert(
      {
        shop_id: shopId,
        name: safeName,
        phone: displayPhone,
        normalized_phone: normalizedPhone,
        last_visit_at: visitAt,
        updated_at: nowIso,
      },
      {
        onConflict: "shop_id,normalized_phone",
      }
    );

    if (error) {
      console.warn("[Customer Auto-Save Upsert Warning]:", error.message);
      return false;
    }

    return true;
  } catch (err) {
    console.warn("[Customer Auto-Save Exception]:", err);
    return false;
  }
}

/**
 * PostgREST `.or(...)` filtresinde sorun çıkarabilecek özel karakterleri temizler.
 */
function sanitizeSearchToken(raw: string): string {
  return raw.replace(/[,()%*\\]/g, " ").trim();
}

/**
 * Sadece ilgili `shop_id` (dükkan) müşterileri arasında isim veya telefona göre
 * canlı arama yapar. Başka bir dükkanın müşterisini ASLA döndürmez.
 */
export async function searchShopCustomers(
  shopId: string,
  query: string,
  options?: {
    limit?: number;
    fallbackAppointments?: Appointment[];
  }
): Promise<CustomerRecord[]> {
  const normalizedShop = normalizeShopId(shopId);
  const limit = options?.limit ?? 8;
  if (!normalizedShop) return [];

  const trimmed = query.trim();
  const safeToken = sanitizeSearchToken(trimmed);
  const digits = trimmed.replace(/\D/g, "");

  if (!safeToken && !digits) return [];

  let remoteResults: CustomerRecord[] | null = null;

  if (isSupabaseConfigured && supabase) {
    try {
      const orFilters: string[] = [];
      if (safeToken) {
        orFilters.push(`name.ilike.%${safeToken}%`);
        orFilters.push(`phone.ilike.%${safeToken}%`);
      }
      if (digits.length >= 2) {
        const searchDigits =
          digits.startsWith("0") && digits.length >= 3 ? digits.slice(1) : digits;
        orFilters.push(`normalized_phone.ilike.%${searchDigits}%`);
      }

      if (orFilters.length > 0) {
        const { data, error } = await supabase
          .from("customers")
          .select(
            "id, shop_id, name, phone, normalized_phone, notes, no_show_count, is_blocked, last_visit_at, created_at, updated_at"
          )
          .eq("shop_id", normalizedShop)
          .or(orFilters.join(","))
          .order("last_visit_at", { ascending: false, nullsFirst: false })
          .order("updated_at", { ascending: false })
          .limit(limit);

        if (!error && Array.isArray(data)) {
          // Ekstra istemci tarafı izolasyon garantisi
          remoteResults = (data as CustomerRecord[]).filter(
            (c) => normalizeShopId(c.shop_id) === normalizedShop
          );
        } else if (error) {
          console.warn("[Customer Search Warning]:", error.message);
        }
      }
    } catch (err) {
      console.warn("[Customer Search Exception]:", err);
    }
  }

  // Eğer Supabase `customers` tablosundan sonuç geldiyse öncelikli olarak onu kullan;
  // migration henüz çalıştırılmadıysa veya çevrimdışıysa mevcut dükkanın randevularından güvenli fallback üret.
  if (remoteResults !== null) {
    return remoteResults;
  }

  const fallbackApts = options?.fallbackAppointments;
  if (!Array.isArray(fallbackApts) || fallbackApts.length === 0) {
    return [];
  }

  return buildFallbackCustomersFromAppointments(
    normalizedShop,
    fallbackApts,
    trimmed,
    limit
  );
}

/**
 * Migration henüz uygulanmamışsa veya Supabase geçici olarak erişilemiyorsa
 * sadece aktif dükkanın kendi randevularından geçici öneri listesi üretir.
 */
function buildFallbackCustomersFromAppointments(
  shopId: string,
  appointments: Appointment[],
  query: string,
  limit: number
): CustomerRecord[] {
  const qLower = query.toLocaleLowerCase("tr-TR");
  const qDigits = query.replace(/\D/g, "");
  const qDigitsNoZero =
    qDigits.startsWith("0") && qDigits.length >= 3 ? qDigits.slice(1) : qDigits;

  const byPhone = new Map<string, CustomerRecord>();

  for (const apt of appointments) {
    if (apt.isBlockedSlot) continue;
    const normPhone = normalizeCustomerPhone(apt.customerPhone);
    if (!normPhone) continue;

    const existing = byPhone.get(normPhone);
    const visitAt = buildVisitTimestamp(
      apt.appointment_date || apt.date || apt.dayId,
      apt.appointment_time || apt.time
    );
    const aptName = (apt.customerName || "").trim() || "Misafir Müşteri";
    const isNoShow = apt.status === "no_show" ? 1 : 0;

    if (!existing) {
      byPhone.set(normPhone, {
        id: `local-${normPhone}`,
        shop_id: shopId,
        name: aptName,
        phone: formatPhoneDisplay(apt.customerPhone) || apt.customerPhone,
        normalized_phone: normPhone,
        notes: null,
        no_show_count: isNoShow,
        is_blocked: Boolean(apt.isBlacklisted),
        last_visit_at: visitAt,
        created_at: visitAt,
        updated_at: visitAt,
      });
    } else {
      existing.no_show_count += isNoShow;
      if (apt.isBlacklisted) existing.is_blocked = true;
      if (
        isGenericCustomerName(existing.name) &&
        !isGenericCustomerName(aptName)
      ) {
        existing.name = aptName;
      }
      if (!existing.last_visit_at || visitAt > existing.last_visit_at) {
        existing.last_visit_at = visitAt;
        if (!isGenericCustomerName(aptName)) {
          existing.name = aptName;
        }
      }
    }
  }

  return Array.from(byPhone.values())
    .filter((c) => {
      const nameMatch =
        qLower.length > 0 && c.name.toLocaleLowerCase("tr-TR").includes(qLower);
      const phoneMatch =
        qDigits.length >= 2 &&
        (c.normalized_phone.includes(qDigitsNoZero) ||
          c.phone.replace(/\D/g, "").includes(qDigits));
      return nameMatch || phoneMatch;
    })
    .sort((a, b) => (b.last_visit_at || "").localeCompare(a.last_visit_at || ""))
    .slice(0, limit);
}
