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
 * Aynı isimdeki müşterileri (büyük/küçük harf ve fazla boşluk farkı olmadan)
 * eşleştirmek için standart isim anahtarı üretir.
 */
export function normalizeCustomerNameKey(name?: string | null): string {
  if (!name) return "";
  return String(name)
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("tr-TR");
}

/**
 * Aynı isimde birden fazla kayıt varsa (eski mükerrer kayıtlar dahil)
 * her isim için EN SON güncellenen / en son numara girilen tek kaydı tutar.
 * Jenerik "Misafir" isimlerini tekilleştirmez (telefon numarasına göre ayrı tutar).
 */
export function dedupeCustomersByName(
  records: CustomerRecord[]
): CustomerRecord[] {
  if (!Array.isArray(records) || records.length <= 1) return records || [];

  // En güncel kayıt (en son yazılan numara) her zaman ilk sıraya gelsin
  const sorted = [...records].sort((a, b) => {
    const updDiff = (b.updated_at || "").localeCompare(a.updated_at || "");
    if (updDiff !== 0) return updDiff;
    const visitDiff = (b.last_visit_at || "").localeCompare(a.last_visit_at || "");
    if (visitDiff !== 0) return visitDiff;
    return (b.created_at || "").localeCompare(a.created_at || "");
  });

  const byKey = new Map<string, CustomerRecord>();

  for (const rec of sorted) {
    const isGeneric = isGenericCustomerName(rec.name);
    const key = isGeneric
      ? `phone:${rec.normalized_phone || rec.id}`
      : `name:${normalizeCustomerNameKey(rec.name)}`;

    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { ...rec });
    } else {
      // En son kaydın telefon numarası ve kimliği korunur;
      // eski kayıttaki not/engel/ziyaret bilgisi eksikse kaybolmadan aktarılır
      if (!existing.notes && rec.notes) {
        existing.notes = rec.notes;
      }
      if ((rec.no_show_count || 0) > (existing.no_show_count || 0)) {
        existing.no_show_count = rec.no_show_count;
      }
      if (rec.is_blocked) {
        existing.is_blocked = true;
      }
      if (
        rec.last_visit_at &&
        (!existing.last_visit_at || rec.last_visit_at > existing.last_visit_at)
      ) {
        existing.last_visit_at = rec.last_visit_at;
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    const visitDiff = (b.last_visit_at || "").localeCompare(a.last_visit_at || "");
    if (visitDiff !== 0) return visitDiff;
    return (b.updated_at || "").localeCompare(a.updated_at || "");
  });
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
  notes?: string;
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

    const safeName = rawName.replace(/\s+/g, " ") || "Misafir Müşteri";
    const targetNameKey = normalizeCustomerNameKey(safeName);

    // Aynı isimde iki müşteri oluşmaması için:
    // İsim jenerik değilse mevcut dükkan müşterilerinde aynı isim veya aynı telefon var mı kontrol et.
    // İsim aynı ama numara farklıysa, mevcut kaydın telefon numarasını en son yazılan numarayla üzerine yaz.
    if (!isGenericCustomerName(safeName) && targetNameKey) {
      const { data: shopCustomers, error: listErr } = await supabase
        .from("customers")
        .select(
          "id, name, phone, normalized_phone, notes, no_show_count, is_blocked, last_visit_at, updated_at"
        )
        .eq("shop_id", shopId)
        .order("updated_at", { ascending: false });

      if (!listErr && Array.isArray(shopCustomers)) {
        const phoneMatch = shopCustomers.find(
          (c) => c.normalized_phone === normalizedPhone
        );
        const nameMatches = shopCustomers.filter(
          (c) =>
            !isGenericCustomerName(c.name) &&
            normalizeCustomerNameKey(c.name) === targetNameKey
        );
        const primaryNameMatch = nameMatches[0];

        // 1) İsim aynı, numara farklı (ve yeni numara başka kayıtta yok):
        //    Mevcut müşteri kaydının telefon numarasını en son girilen numarayla üzerine yaz!
        if (primaryNameMatch && !phoneMatch) {
          const updateFields: Record<string, unknown> = {
            name: safeName,
            phone: displayPhone,
            normalized_phone: normalizedPhone,
            last_visit_at:
              primaryNameMatch.last_visit_at &&
              primaryNameMatch.last_visit_at > visitAt
                ? primaryNameMatch.last_visit_at
                : visitAt,
            updated_at: nowIso,
          };

          if (typeof input.notes === "string") {
            const trimmedNote = input.notes.trim();
            if (trimmedNote.length > 0) {
              updateFields.notes = trimmedNote;
            }
          }

          const { error: updateErr } = await supabase
            .from("customers")
            .update(updateFields)
            .eq("id", primaryNameMatch.id)
            .eq("shop_id", shopId);

          if (!updateErr) {
            return true;
          }
          console.warn(
            "[Customer Auto-Save Name-Merge Update Warning]:",
            updateErr.message
          );
        }

        // 2) Yeni telefon numarası zaten kayıtlıysa, o kaydı en güncel isim/not ile güncelle
        if (phoneMatch) {
          const mergedNote =
            typeof input.notes === "string" && input.notes.trim().length > 0
              ? input.notes.trim()
              : phoneMatch.notes || primaryNameMatch?.notes || null;

          const updateFields: Record<string, unknown> = {
            name: safeName,
            phone: displayPhone,
            last_visit_at:
              phoneMatch.last_visit_at && phoneMatch.last_visit_at > visitAt
                ? phoneMatch.last_visit_at
                : visitAt,
            updated_at: nowIso,
          };

          if (mergedNote !== phoneMatch.notes) {
            updateFields.notes = mergedNote;
          }

          if (
            primaryNameMatch &&
            primaryNameMatch.id !== phoneMatch.id &&
            (primaryNameMatch.no_show_count || 0) > (phoneMatch.no_show_count || 0)
          ) {
            updateFields.no_show_count = primaryNameMatch.no_show_count;
          }
          if (
            primaryNameMatch &&
            primaryNameMatch.id !== phoneMatch.id &&
            primaryNameMatch.is_blocked &&
            !phoneMatch.is_blocked
          ) {
            updateFields.is_blocked = true;
          }

          const { error: updateErr } = await supabase
            .from("customers")
            .update(updateFields)
            .eq("id", phoneMatch.id)
            .eq("shop_id", shopId);

          if (!updateErr) {
            return true;
          }
          console.warn(
            "[Customer Auto-Save Phone-Update Warning]:",
            updateErr.message
          );
        }
      }
    }

    const payload: Record<string, unknown> = {
      shop_id: shopId,
      name: safeName,
      phone: displayPhone,
      normalized_phone: normalizedPhone,
      last_visit_at: visitAt,
      updated_at: nowIso,
    };

    if (typeof input.notes === "string") {
      const trimmedNote = input.notes.trim();
      payload.notes = trimmedNote.length > 0 ? trimmedNote : null;
    }

    const { error } = await supabase.from("customers").upsert(payload, {
      onConflict: "shop_id,normalized_phone",
    });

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
          // Ekstra istemci tarafı izolasyon + aynı isimde tekilleştirme garantisi
          remoteResults = dedupeCustomersByName(
            (data as CustomerRecord[]).filter(
              (c) => normalizeShopId(c.shop_id) === normalizedShop
            )
          ).slice(0, limit);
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

  return dedupeCustomersByName(Array.from(byPhone.values()))
    .filter((c) => {
      if (!qLower && !qDigits) return true;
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

/**
 * Sadece aktif dükkanın (`shop_id`) tüm kayıtlı müşterilerini getirir.
 * Multi-tenant izolasyon: `.eq("shop_id", normalizedShop)` zorunludur.
 */
export async function fetchShopCustomers(
  shopId: string,
  options?: { fallbackAppointments?: Appointment[] }
): Promise<{
  customers: CustomerRecord[];
  source: "supabase" | "fallback";
  error?: string;
}> {
  const normalizedShop = normalizeShopId(shopId);
  if (!normalizedShop) {
    return { customers: [], source: "supabase" };
  }

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase
        .from("customers")
        .select(
          "id, shop_id, name, phone, normalized_phone, notes, no_show_count, is_blocked, last_visit_at, created_at, updated_at"
        )
        .eq("shop_id", normalizedShop)
        .order("last_visit_at", { ascending: false, nullsFirst: false })
        .order("updated_at", { ascending: false });

      if (!error && Array.isArray(data)) {
        const isolated = dedupeCustomersByName(
          (data as CustomerRecord[]).filter(
            (c) => normalizeShopId(c.shop_id) === normalizedShop
          )
        );
        return { customers: isolated, source: "supabase" };
      }

      if (error) {
        console.warn("[Fetch Shop Customers Warning]:", error.message);
        if (options?.fallbackAppointments) {
          return {
            customers: buildFallbackCustomersFromAppointments(
              normalizedShop,
              options.fallbackAppointments,
              "",
              500
            ),
            source: "fallback",
            error: error.message,
          };
        }
        return { customers: [], source: "supabase", error: error.message };
      }
    } catch (err) {
      console.warn("[Fetch Shop Customers Exception]:", err);
    }
  }

  if (options?.fallbackAppointments) {
    return {
      customers: buildFallbackCustomersFromAppointments(
        normalizedShop,
        options.fallbackAppointments,
        "",
        500
      ),
      source: "fallback",
    };
  }

  return { customers: [], source: "fallback" };
}

/**
 * Sadece aktif dükkanın tekilleştirilmiş toplam kayıtlı müşteri sayısını döner.
 */
export async function getShopCustomerCount(
  shopId: string
): Promise<number | null> {
  const normalizedShop = normalizeShopId(shopId);
  if (!normalizedShop || !isSupabaseConfigured || !supabase) return null;

  try {
    const { data, error } = await supabase
      .from("customers")
      .select("id, name, normalized_phone")
      .eq("shop_id", normalizedShop);

    if (error) {
      console.warn("[Customer Count Warning]:", error.message);
      return null;
    }
    if (!Array.isArray(data)) return 0;

    const uniqueKeys = new Set<string>();
    for (const row of data) {
      const key = isGenericCustomerName(row.name)
        ? `phone:${row.normalized_phone || row.id}`
        : `name:${normalizeCustomerNameKey(row.name)}`;
      uniqueKeys.add(key);
    }
    return uniqueKeys.size;
  } catch {
    return null;
  }
}

export interface UpdateShopCustomerPatch {
  name?: string;
  phone?: string;
  notes?: string | null;
  no_show_count?: number;
  is_blocked?: boolean;
}

/**
 * Sadece aktif dükkana (`shop_id`) ait bir müşteri kaydını günceller.
 */
export async function updateShopCustomer(
  shopId: string,
  customerId: string,
  patch: UpdateShopCustomerPatch
): Promise<{ ok: boolean; data?: CustomerRecord; error?: string }> {
  const normalizedShop = normalizeShopId(shopId);
  if (!normalizedShop || !customerId) {
    return { ok: false, error: "Geçersiz dükkan veya müşteri bilgisi." };
  }
  if (!isSupabaseConfigured || !supabase) {
    return { ok: false, error: "Veritabanı bağlantısı yapılandırılmamış." };
  }

  const updatePayload: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof patch.name === "string") {
    const cleanName = patch.name.trim().replace(/\s+/g, " ");
    if (!cleanName) {
      return { ok: false, error: "Müşteri adı boş bırakılamaz." };
    }
    updatePayload.name = cleanName;
  }

  if (typeof patch.phone === "string") {
    const normPhone = normalizeCustomerPhone(patch.phone);
    if (!normPhone) {
      return {
        ok: false,
        error: "Lütfen geçerli bir cep telefonu numarası giriniz (05XX XXX XX XX).",
      };
    }
    updatePayload.phone = formatPhoneDisplay(patch.phone) || patch.phone.trim();
    updatePayload.normalized_phone = normPhone;
  }

  if (patch.notes !== undefined) {
    const cleanNote = typeof patch.notes === "string" ? patch.notes.trim() : "";
    updatePayload.notes = cleanNote.length > 0 ? cleanNote : null;
  }

  if (typeof patch.no_show_count === "number") {
    updatePayload.no_show_count = Math.max(0, Math.floor(patch.no_show_count));
  }

  if (typeof patch.is_blocked === "boolean") {
    updatePayload.is_blocked = patch.is_blocked;
  }

  try {
    // Aynı isimde başka bir müşteri kaydı varsa mükerrer isim oluşmasını engelle
    if (
      typeof updatePayload.name === "string" &&
      !isGenericCustomerName(updatePayload.name)
    ) {
      const targetNameKey = normalizeCustomerNameKey(updatePayload.name);
      const { data: existingRows } = await supabase
        .from("customers")
        .select("id, name")
        .eq("shop_id", normalizedShop);

      if (Array.isArray(existingRows)) {
        const duplicateNameRow = existingRows.find(
          (row) =>
            row.id !== customerId &&
            !isGenericCustomerName(row.name) &&
            normalizeCustomerNameKey(row.name) === targetNameKey
        );
        if (duplicateNameRow) {
          return {
            ok: false,
            error:
              "Bu isimde zaten kayıtlı bir müşteri var. Numarayı güncellemek için mevcut kaydı düzenleyin.",
          };
        }
      }
    }

    const { data, error } = await supabase
      .from("customers")
      .update(updatePayload)
      .eq("id", customerId)
      .eq("shop_id", normalizedShop)
      .select(
        "id, shop_id, name, phone, normalized_phone, notes, no_show_count, is_blocked, last_visit_at, created_at, updated_at"
      )
      .maybeSingle();

    if (error) {
      if (error.code === "23505") {
        return {
          ok: false,
          error: "Bu telefon numarası zaten başka bir müşteri kaydında kullanılıyor.",
        };
      }
      return { ok: false, error: error.message };
    }

    if (!data) {
      return {
        ok: false,
        error: "Müşteri kaydı bulunamadı veya güncelleme yetkisi yok.",
      };
    }

    return { ok: true, data: data as CustomerRecord };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Beklenmeyen bir hata oluştu.",
    };
  }
}

/**
 * Verilen telefon numarasının yalnızca belirtilen dükkanda (`shop_id`)
 * `is_blocked = true` olarak engellenip engellenmediğini denetler.
 */
export async function checkCustomerBlockedForShop(
  shopId: string,
  phone?: string | null
): Promise<boolean> {
  const normalizedShop = normalizeShopId(shopId);
  const normalizedPhone = normalizeCustomerPhone(phone);
  if (!normalizedShop || !normalizedPhone || !isSupabaseConfigured || !supabase) {
    return false;
  }

  try {
    const { data, error } = await supabase
      .from("customers")
      .select("is_blocked")
      .eq("shop_id", normalizedShop)
      .eq("normalized_phone", normalizedPhone)
      .maybeSingle();

    if (error) {
      console.warn("[Check Customer Blocked Warning]:", error.message);
      return false;
    }

    return Boolean(data?.is_blocked);
  } catch {
    return false;
  }
}
