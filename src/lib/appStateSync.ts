import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  getAppointmentIsoDate,
  type AdminAlert,
  type Appointment,
  type BlacklistEntry,
  type TenantShop,
} from "@/data/mockData";

export const MAX_SHOP_DELETED_APPOINTMENTS = 300;

export interface GlobalAppStateData {
  shops?: TenantShop[];
  globalBlacklist?: BlacklistEntry[];
  masterPin?: string;
  updatedByClientId?: string;
  [key: string]: unknown;
}

export function mergeDeletedAppointmentIdsList(
  ...lists: (string[] | undefined | null)[]
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const list of lists) {
    if (!Array.isArray(list)) continue;
    for (const id of list) {
      if (typeof id === "string" && id.length > 0 && !seen.has(id)) {
        seen.add(id);
        ordered.push(id);
      }
    }
  }
  return ordered.slice(-MAX_SHOP_DELETED_APPOINTMENTS);
}

function mergeSingleAppointmentPair(
  primary: Appointment,
  secondary: Appointment
): Appointment {
  const primaryTs = Number(primary.updatedAt) || 0;
  const secondaryTs = Number(secondary.updatedAt) || 0;

  // Eğer secondary açıkça daha yeni bir randevu düzenlemesi taşıyorsa onu baz al; eşitse primary önceliklidir
  const winner = secondaryTs > primaryTs ? secondary : primary;
  const older = winner === primary ? secondary : primary;

  const maxUpdatedAt = Math.max(primaryTs, secondaryTs);

  return {
    ...older,
    ...winner,
    ...(maxUpdatedAt > 0 ? { updatedAt: maxUpdatedAt } : {}),
    ...(winner.createdAtMs || older.createdAtMs
      ? { createdAtMs: winner.createdAtMs || older.createdAtMs }
      : {}),
    ...(winner.cancel_token || older.cancel_token
      ? { cancel_token: winner.cancel_token || older.cancel_token }
      : {}),
    ...(winner.manualConfirmationSent || older.manualConfirmationSent
      ? {
          manualConfirmationSent: Boolean(
            winner.manualConfirmationSent || older.manualConfirmationSent
          ),
        }
      : {}),
    reminder_sent: Boolean(winner.reminder_sent || older.reminder_sent),
    reminder_sent_at: winner.reminder_sent_at || older.reminder_sent_at,
    sms_sent: Boolean(winner.sms_sent || older.sms_sent),
    sms_sent_at: winner.sms_sent_at || older.sms_sent_at,
    reminderSent: Boolean(winner.reminderSent || older.reminderSent),
    reminderSentAt: winner.reminderSentAt || older.reminderSentAt,
  };
}

/**
 * İki randevu dizisini ID bazlı olarak veri kaybı olmadan birleştirir.
 * - Silinmiş (`deletedIds`) randevuları ASLA geri getirmez.
 * - Aynı ID'li randevuda daha güncel `updatedAt` alanına sahip olan kazanır;
 *   hatırlatma / onay gönderim bayrakları ve `cancel_token` her zaman korunur.
 */
export function mergeAppointmentsSafe(
  primaryApts: Appointment[] = [],
  secondaryApts: Appointment[] = [],
  deletedIds?: Set<string>
): Appointment[] {
  const aptMap = new Map<string, Appointment>();

  for (const apt of secondaryApts) {
    if (apt && apt.id && !deletedIds?.has(apt.id)) {
      aptMap.set(apt.id, apt);
    }
  }

  for (const apt of primaryApts) {
    if (apt && apt.id && !deletedIds?.has(apt.id)) {
      const existing = aptMap.get(apt.id);
      if (existing) {
        aptMap.set(apt.id, mergeSingleAppointmentPair(apt, existing));
      } else {
        aptMap.set(apt.id, apt);
      }
    }
  }

  return Array.from(aptMap.values());
}

/**
 * İki adminAlerts listesini ID bazlı tekilleştirerek birleştirir (en yeniler başta).
 */
export function mergeAdminAlertsSafe(
  primaryAlerts: AdminAlert[] = [],
  secondaryAlerts: AdminAlert[] = [],
  dismissedIds?: Set<string>
): AdminAlert[] {
  const seen = new Set<string>();
  const merged: AdminAlert[] = [];
  for (const list of [primaryAlerts, secondaryAlerts]) {
    if (!Array.isArray(list)) continue;
    for (const alert of list) {
      if (!alert || !alert.id) continue;
      if (dismissedIds?.has(alert.id)) continue;
      if (seen.has(alert.id)) continue;
      seen.add(alert.id);
      merged.push(alert);
    }
  }
  return merged.slice(0, 100);
}

function parseSimpleTimeMinutes(timeStr?: string | null): number {
  if (!timeStr || typeof timeStr !== "string") return 0;
  const parts = timeStr.trim().split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function sortAppointmentsChronologically(
  list: Appointment[]
): Appointment[] {
  return [...list].sort((a, b) => {
    const dateA = getAppointmentIsoDate(a) || a.dayId || "";
    const dateB = getAppointmentIsoDate(b) || b.dayId || "";
    if (dateA !== dateB) return dateA.localeCompare(dateB);
    return (
      parseSimpleTimeMinutes(a.appointment_time || a.time) -
      parseSimpleTimeMinutes(b.appointment_time || b.time)
    );
  });
}

/**
 * PostgreSQL TIMESTAMPTZ (mikrosaniye hassasiyetli) için her yazmada benzersiz
 * bir ISO-8601 zaman damgası üretir; böylece aynı milisaniyede bile CAS çakışması yakalanır.
 */
export function generateUniqueUpdatedAtIso(
  previousUpdatedAt?: string | null
): string {
  const baseIso = new Date().toISOString(); // Örn: "2026-12-20T12:30:00.123Z"
  const microSuffix = String(Math.floor(100 + Math.random() * 900));
  let candidate = baseIso.replace(/Z$/, `${microSuffix}Z`);
  if (previousUpdatedAt && candidate === previousUpdatedAt) {
    const altMicro = String(((Number(microSuffix) + 137) % 900) + 100);
    candidate = baseIso.replace(/Z$/, `${altMicro}Z`);
  }
  return candidate;
}

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Sunucu (Node.js / PM2) tarafında tüm API rotalarının app_state yazımlarını sıraya alan süreç-içi mutex
const globalForAppStateMutex = globalThis as unknown as {
  __vipBarberAppStateMutex?: Promise<void>;
};

export async function withServerAppStateLock<T>(
  task: () => Promise<T>
): Promise<T> {
  const prev =
    globalForAppStateMutex.__vipBarberAppStateMutex || Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  globalForAppStateMutex.__vipBarberAppStateMutex = prev
    .catch(() => {})
    .then(() => gate);

  await prev.catch(() => {});
  try {
    return await task();
  } finally {
    release();
  }
}

export interface AtomicAppStateUpdateOutcome<TResult> {
  ok: boolean;
  aborted?: boolean;
  writtenAt?: string;
  error?: string;
  result: TResult;
}

/**
 * Supabase `app_state` (`key = 'global_state'`) üzerinde Optimistic Concurrency Control
 * (Compare-And-Swap: `eq("updated_at", existingRow.updated_at)`) ile atomik Read-Modify-Write uygular.
 *
 * Eşzamanlı başka bir cihaz (2. ortak iPhone), iptal linki veya hatırlatma cron'u satırı
 * o sırada güncellediyse 0 satır eşleşir -> otomatik olarak güncel veriyi yeniden çeker,
 * `modifier` fonksiyonunu güncel veri üzerinde tekrar çalıştırır ve hiçbir randevuyu ezmeden yazar.
 */
export async function atomicUpdateGlobalAppState<TResult>(
  modifier: (currentData: GlobalAppStateData) => {
    nextData?: GlobalAppStateData;
    abort?: boolean;
    result: TResult;
  },
  options?: {
    maxAttempts?: number;
  }
): Promise<AtomicAppStateUpdateOutcome<TResult>> {
  const maxAttempts = Math.max(2, options?.maxAttempts ?? 4);

  if (!isSupabaseConfigured || !supabase) {
    const fallbackMod = modifier({});
    return {
      ok: false,
      error: "Supabase yapılandırılmamış.",
      result: fallbackMod.result,
    };
  }

  let lastErrorMsg = "";
  let lastResult!: TResult;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { data: existingRow, error: fetchErr } = await supabase
      .from("app_state")
      .select("key, data, updated_at")
      .eq("key", "global_state")
      .maybeSingle();

    if (fetchErr) {
      lastErrorMsg = fetchErr.message || "Veritabanı okuma hatası";
      if (attempt < maxAttempts) {
        await sleepMs(100 * attempt);
        continue;
      }
      const fallbackMod = modifier({});
      return {
        ok: false,
        error: lastErrorMsg,
        result: fallbackMod.result,
      };
    }

    const currentData: GlobalAppStateData =
      existingRow?.data && typeof existingRow.data === "object"
        ? (existingRow.data as GlobalAppStateData)
        : {};

    const modOut = modifier(currentData);
    lastResult = modOut.result;

    if (modOut.abort || !modOut.nextData) {
      return {
        ok: true,
        aborted: true,
        writtenAt:
          typeof existingRow?.updated_at === "string"
            ? existingRow.updated_at
            : undefined,
        result: modOut.result,
      };
    }

    const nextUpdatedAt = generateUniqueUpdatedAtIso(
      typeof existingRow?.updated_at === "string"
        ? existingRow.updated_at
        : null
    );

    // Satır mevcutsa ve son deneme değilse: Atomik Compare-And-Swap (CAS) UPDATE
    if (existingRow && attempt < maxAttempts) {
      let updateQuery = supabase
        .from("app_state")
        .update({
          data: modOut.nextData,
          updated_at: nextUpdatedAt,
        })
        .eq("key", "global_state");

      if (typeof existingRow.updated_at === "string" && existingRow.updated_at) {
        updateQuery = updateQuery.eq("updated_at", existingRow.updated_at);
      } else {
        updateQuery = updateQuery.is("updated_at", null);
      }

      const { data: updatedRows, error: updateErr } =
        await updateQuery.select("key, updated_at");

      if (updateErr) {
        lastErrorMsg = updateErr.message || "Veritabanı güncelleme hatası";
        await sleepMs(80 * attempt + Math.floor(Math.random() * 70));
        continue;
      }

      if (Array.isArray(updatedRows) && updatedRows.length > 0) {
        const confirmedTs =
          typeof updatedRows[0]?.updated_at === "string"
            ? updatedRows[0].updated_at
            : nextUpdatedAt;
        return {
          ok: true,
          writtenAt: confirmedTs,
          result: modOut.result,
        };
      }

      // 0 satır güncellendi -> Eşzamanlı başka bir yazma gerçekleşti! Kısa jitter bekleyip taze veriyle yeniden birleştir
      await sleepMs(70 * attempt + Math.floor(Math.random() * 90));
      continue;
    }

    // Tabloda henüz global_state satırı yoksa veya son deneme güvenlik ağındaysak: taze okunmuş veriyle upsert et
    const { data: upsertedRows, error: upsertErr } = await supabase
      .from("app_state")
      .upsert(
        {
          key: "global_state",
          data: modOut.nextData,
          updated_at: nextUpdatedAt,
        },
        { onConflict: "key" }
      )
      .select("key, updated_at");

    if (upsertErr) {
      lastErrorMsg = upsertErr.message || "Veritabanı kayıt hatası";
      if (attempt < maxAttempts) {
        await sleepMs(100 * attempt);
        continue;
      }
      return {
        ok: false,
        error: lastErrorMsg,
        result: modOut.result,
      };
    }

    if (!upsertedRows || upsertedRows.length === 0) {
      return {
        ok: false,
        error:
          "Veritabanı güncellemesi reddedildi (Supabase app_state tablosunda RLS UPDATE/INSERT izni eksik olabilir — 0 satır güncellendi).",
        result: modOut.result,
      };
    }

    const confirmedTs =
      typeof upsertedRows[0]?.updated_at === "string"
        ? upsertedRows[0].updated_at
        : nextUpdatedAt;

    return {
      ok: true,
      writtenAt: confirmedTs,
      result: modOut.result,
    };
  }

  return {
    ok: false,
    error: lastErrorMsg || "Eşzamanlı güncelleme çakışması aşılamadı.",
    result: lastResult,
  };
}

function matchesTenantShop(shop: TenantShop, shopIdOrSlug: string): boolean {
  const target = (shopIdOrSlug || "").trim().toLowerCase();
  if (!target) return false;
  return (
    Boolean(shop.id && shop.id.trim().toLowerCase() === target) ||
    shop.slug.trim().toLowerCase() === target
  );
}

/**
 * Tek bir yeni/güncellenmiş randevuyu ilgili dükkanın `app_state` listesine
 * mevcut diğer randevuları, dükkanları veya geçmiş verileri ASLA ezmeden
 * atomik olarak birleştiren yardımcı fonksiyon.
 */
export async function ensureAppointmentMergedOnServer(params: {
  shopSlug: string;
  appointment: Appointment;
  alert?: AdminAlert | null;
  depositStatDelta?: { savedRevenue: number; preventedNoShows: number } | null;
}): Promise<{
  ok: boolean;
  persisted: boolean;
  alreadyDeleted?: boolean;
  writtenAt?: string;
  error?: string;
}> {
  const cleanSlug = String(params.shopSlug || "").trim();
  const apt = params.appointment;

  if (!cleanSlug || !apt || typeof apt.id !== "string" || !apt.id.trim()) {
    return {
      ok: false,
      persisted: false,
      error: "Geçersiz dükkan veya randevu verisi.",
    };
  }

  return withServerAppStateLock(async () => {
    const outcome = await atomicUpdateGlobalAppState<{
      persisted: boolean;
      alreadyDeleted?: boolean;
    }>((currentData) => {
      const shops = Array.isArray(currentData.shops) ? currentData.shops : [];
      const targetIndex = shops.findIndex((s) =>
        matchesTenantShop(s, cleanSlug)
      );

      if (targetIndex === -1) {
        return {
          abort: true,
          result: { persisted: false },
        };
      }

      const shop: TenantShop = shops[targetIndex];
      const deletedSet = new Set<string>(
        Array.isArray(shop.deletedAppointmentIds)
          ? shop.deletedAppointmentIds
          : []
      );

      if (deletedSet.has(apt.id)) {
        return {
          abort: true,
          result: { persisted: false, alreadyDeleted: true },
        };
      }

      const existingApts = Array.isArray(shop.appointments)
        ? shop.appointments
        : [];
      const existingMatch = existingApts.find((a) => a && a.id === apt.id);

      if (
        existingMatch &&
        (Number(existingMatch.updatedAt) || 0) >=
          (Number(apt.updatedAt) || 0) &&
        JSON.stringify(existingMatch) === JSON.stringify(apt)
      ) {
        return {
          abort: true,
          result: { persisted: true },
        };
      }

      const nowTs = Date.now();
      const stampedApt: Appointment = {
        ...apt,
        updatedAt: Number(apt.updatedAt) || nowTs,
      };

      const mergedApts = sortAppointmentsChronologically(
        mergeAppointmentsSafe([stampedApt], existingApts, deletedSet)
      );

      const existingAlerts = Array.isArray(shop.adminAlerts)
        ? shop.adminAlerts
        : [];
      const nextAlerts = params.alert
        ? mergeAdminAlertsSafe([params.alert], existingAlerts)
        : existingAlerts;

      const shouldApplyStatDelta =
        !existingMatch &&
        params.depositStatDelta &&
        params.depositStatDelta.savedRevenue > 0;

      const nextStats = shouldApplyStatDelta
        ? {
            ...shop.stats,
            savedRevenue:
              (Number(shop.stats?.savedRevenue) || 0) +
              params.depositStatDelta!.savedRevenue,
            preventedNoShows:
              (Number(shop.stats?.preventedNoShows) || 0) +
              params.depositStatDelta!.preventedNoShows,
          }
        : shop.stats;

      const nextShops = shops.map((s, idx) =>
        idx === targetIndex
          ? {
              ...s,
              appointments: mergedApts,
              adminAlerts: nextAlerts,
              stats: nextStats,
              updatedAt: Math.max(Number(s.updatedAt) || 0, nowTs),
              isFallback: false,
            }
          : s
      );

      return {
        nextData: {
          ...currentData,
          shops: nextShops,
          updatedByClientId: `server-apt-upsert-${nowTs}`,
        },
        result: { persisted: true },
      };
    });

    return {
      ok: outcome.ok,
      persisted: outcome.result.persisted,
      alreadyDeleted: outcome.result.alreadyDeleted,
      writtenAt: outcome.writtenAt,
      error: outcome.error,
    };
  });
}
