"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  Suspense,
} from "react";
import { useSearchParams, usePathname } from "next/navigation";
import {
  AdminAlert,
  Appointment,
  AppointmentStatus,
  Barber,
  BlacklistEntry,
  DepositPolicyType,
  INITIAL_GLOBAL_BLACKLIST,
  INITIAL_SHOP_SETTINGS,
  INITIAL_SHOPS,
  RevenueStats,
  Service,
  ShopSettings,
  TenantShop,
  SubscriptionStatus,
  TimeSlot,
  WaitlistEntry,
  resolveBarberActiveDays,
  resolveBarberWorkingHours,
  resolveDayMetadata,
  getLiveDaysMetadata,
  getShopActiveDays,
  getTurkeyNow,
  parseCloseTimeToMinutes,
  toStrictIsoDate,
  getAppointmentIsoDate,
} from "@/data/mockData";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import {
  atomicUpdateGlobalAppState,
  mergeAdminAlertsSafe,
  mergeAppointmentsSafe,
} from "@/lib/appStateSync";
import { triggerAutomaticBookingNotification } from "@/lib/notifications";
import {
  hasValidCustomerPhone,
  normalizeTurkishPhoneTo90,
  sanitizePhoneDigits,
  stripInvisiblePhoneChars,
} from "@/lib/whatsapp";
import {
  upsertCustomerForShop,
  buildVisitTimestamp,
} from "@/lib/customers";
export {
  formatPhoneForWhatsApp,
  formatPhoneDisplay,
  buildWhatsAppUrl,
  hasValidCustomerPhone,
  normalizeTurkishPhoneTo90,
  sanitizePhoneDigits,
  stripInvisiblePhoneChars,
  DEFAULT_SHOP_WHATSAPP_PHONE,
} from "@/lib/whatsapp";
export {
  SITE_DOMAIN,
  SITE_URL,
  getShopBookingUrl,
  getShopDisplayUrl,
  getShopAdminUrl,
  getShopAdminDisplayUrl,
  generateShopSetupShareText,
} from "@/lib/siteConfig";

export interface UpdateShopDetailsInput {
  name?: string;
  phone?: string;
  district?: string;
  monthlyFee?: number;
  subtitle?: string;
  iban?: string;
  depositAmount?: number;
  logo_url?: string;
  reminderMinutes?: number;
  reminderTemplate?: string;
  barberWhatsAppInstances?: Record<string, string>;
}

interface NewShopInput {
  name: string;
  slug: string;
  phone: string;
  district?: string;
  monthlyFee: number;
  adminPin?: string;
  subscriptionEndDate?: string;
  auto_sms_enabled?: boolean;
  autoSmsEnabled?: boolean;
}

interface BlockedTimeRangeInput {
  dayId: string;
  dateLabel: string;
  startTime: string;
  endTime: string;
  barberId: string;
  barberName: string;
  chairLabel: string;
  reason: string;
}

export interface DeleteAppointmentResult {
  ok: boolean;
  error?: string;
  cancelledApt?: Appointment;
  notifiedCount: number;
  alertText: string;
}

interface BarberContextType {
  // Multi-Tenant SaaS State
  shops: TenantShop[];
  currentShop: TenantShop;
  currentShopSlug: string;
  hasShopQueryParam: boolean;
  hydrated: boolean;
  setCurrentShopSlug: (slug: string) => void;
  addShop: (input: NewShopInput) => TenantShop;
  toggleShopSubscription: (slug: string) => void;
  updateShopSubscription: (slug: string, status: SubscriptionStatus, endDate?: string) => void;
  toggleShopAutoSms: (slug: string, enabled?: boolean) => void;
  updateShopWhatsAppConfig: (
    slug: string,
    config: {
      whatsapp_enabled?: boolean;
      whatsappEnabled?: boolean;
      whatsapp_reg_id?: string | null;
      whatsappInstanceName?: string;
      whatsappPhone?: string;
      reminderMinutes?: number;
      reminderTemplate?: string;
    },
    options?: { skipCloudSync?: boolean }
  ) => void;
  updateShopPinBySlug: (slug: string, newPin: string) => void;
  updateShopBarberWhatsApp: (
    slug: string,
    barberId: string,
    whatsappInstance?: string,
    options?: { skipCloudSync?: boolean }
  ) => void;
  updateShopDetails: (slug: string, details: UpdateShopDetailsInput) => void;
  deleteShop: (slug: string) => void;
  currentShopExists: boolean;
  updateCurrentShopDepositPolicy: (policy: DepositPolicyType, amount: number) => void;
  updateCurrentShopPin: (newPin: string) => void;
  masterPin: string;
  updateMasterPin: (newPin: string) => void;

  // Current Tenant Isolated State
  appointments: Appointment[];
  waitlist: WaitlistEntry[];
  barbers: Barber[];
  services: Service[];
  shopSettings: ShopSettings;
  adminAlerts: AdminAlert[];
  stats: RevenueStats;

  // Shared Global Blacklist Network (Ortak Kara Liste Ağı)
  blacklist: BlacklistEntry[];
  globalBlacklist: BlacklistEntry[];

  // Appointments & Waitlist (Scoped to Current Shop, except No-Show writes to Global Blacklist)
  addAppointment: (apt: Omit<Appointment, "id" | "appointmentCode">) => Appointment;
  addBlockedTimeRange: (input: BlockedTimeRangeInput) => Appointment;
  removeAppointmentOrBlock: (id: string) => Promise<{ ok: boolean; error?: string }>;
  addWaitlistEntry: (
    entry: Omit<WaitlistEntry, "id" | "createdAt" | "notified">
  ) => WaitlistEntry;
  markAppointmentCompleted: (id: string) => void;
  revertAppointmentToConfirmed: (id: string) => void;
  confirmAppointment: (id: string) => void;
  checkHasActiveAppointmentForDay: (
    phone: string,
    dayId: string
  ) => Appointment | undefined;
  markAppointmentNoShow: (
    id: string,
    customDeposit?: number
  ) => {
    blacklistedPhone: string;
    notifiedWaitlist?: WaitlistEntry;
  };
  removeFromBlacklist: (phone: string) => void;
  sendWhatsAppReminder: (id: string) => void;
  notifyWaitlistCustomer: (id: string) => void;
  isPhoneBlacklisted: (phone: string) => BlacklistEntry | undefined;

  // Customer Self-Service (Lookup, Cancel, Reschedule - Scoped to Current Shop)
  findCustomerAppointments: (query: string) => Appointment[];
  cancelAppointmentByCustomer: (id: string) => Promise<DeleteAppointmentResult>;
  rescheduleAppointmentByCustomer: (
    id: string,
    newDayId: string,
    newDateLabel: string,
    newTime: string
  ) => Appointment | undefined;
  shiftAppointmentToEarlySlot: (
    id: string,
    newTime: string,
    newDayId?: string,
    newDateLabel?: string
  ) => Appointment | undefined;

  // Barbers / Employees & Chairs CRUD + Custom Pricing (Scoped to Current Shop)
  addBarber: (barberData: Omit<Barber, "id">) => Barber;
  updateBarber: (id: string, updated: Partial<Barber>) => void;
  deleteBarber: (id: string) => void;
  updateAppointmentBarber: (
    appointmentId: string,
    barberId: string,
    barberName: string,
    chairLabel: string
  ) => void;
  updateAppointmentPhone: (appointmentId: string, newPhone: string) => void;
  getServicePriceForBarber: (service: Service, barber?: Barber | null) => number;

  // Services CRUD (Scoped to Current Shop)
  updateService: (id: string, updated: Partial<Service>) => void;
  addService: (service: Omit<Service, "id">) => Service;
  deleteService: (id: string) => void;

  // Shop Schedule Settings (Scoped to Current Shop)
  updateShopSettings: (updated: Partial<ShopSettings>) => void;
  toggleShopBreak: (targetDayId?: string) => void;
  toggleClosedDay: (dayOfWeek: number) => void;
  getSlotsForDay: (dayId: string, barberId?: string) => TimeSlot[];

  // Admin Alerts (Scoped to Current Shop)
  dismissAdminAlert: (id: string) => void;
  clearAllAdminAlerts: () => void;

  // Reset All Demo Data
  resetDemoData: () => void;

  // Silent Cloud Refresh (Canlı Randevu & State Senkronizasyonu)
  refreshFromCloud: (options?: { force?: boolean }) => Promise<{
    ok: boolean;
    updated: boolean;
    skipped?: boolean;
    syncedAt: number;
  }>;
}

const STORAGE_KEYS = {
  SHOPS: "vip_barber_saas_shops_v4",
  GLOBAL_BLACKLIST: "vip_barber_saas_global_blacklist_v4",
  MASTER_PIN: "vip_barber_saas_master_pin_v4",
  DISMISSED_ALERTS: "vip_barber_dismissed_alerts_v1",
  DELETED_SHOPS: "vip_barber_deleted_slugs_v1",
  DELETED_APPOINTMENTS: "vip_barber_deleted_appointments_v1",
};

const MAX_LOCAL_DELETED_APPOINTMENTS = 500;
const MAX_SHOP_DELETED_APPOINTMENTS = 300;

export function getDeletedAppointmentIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DELETED_APPOINTMENTS);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return new Set(arr.filter((x): x is string => typeof x === "string" && x.length > 0));
      }
    }
  } catch {}
  return new Set();
}

export function recordDeletedAppointmentIds(ids: string[]) {
  if (typeof window === "undefined" || !ids || ids.length === 0) return;
  try {
    const existing = Array.from(getDeletedAppointmentIds());
    const merged = Array.from(
      new Set([...existing, ...ids.filter((x) => typeof x === "string" && x.length > 0)])
    ).slice(-MAX_LOCAL_DELETED_APPOINTMENTS);
    localStorage.setItem(STORAGE_KEYS.DELETED_APPOINTMENTS, JSON.stringify(merged));
  } catch {}
}

function mergeDeletedAppointmentIds(...lists: (string[] | undefined)[]): string[] {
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

function formatSupabaseWriteError(err: {
  message?: string;
  code?: string;
  details?: string | null;
  hint?: string | null;
}): string {
  const parts = [err.message || "Bilinmeyen veritabanı hatası"];
  if (err.code) parts.push(`Kod: ${err.code}`);
  if (err.details) parts.push(err.details);
  if (err.hint) parts.push(`İpucu: ${err.hint}`);
  return parts.join(" — ");
}

export function getDeletedShopSlugs(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DELETED_SHOPS);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
}

export function recordDeletedShopSlug(slug: string) {
  if (typeof window === "undefined" || !slug) return;
  try {
    const current = getDeletedShopSlugs();
    current.add(slug.toLowerCase().trim());
    localStorage.setItem(
      STORAGE_KEYS.DELETED_SHOPS,
      JSON.stringify(Array.from(current))
    );
  } catch {}
}

export function getDismissedAlertIds(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DISMISSED_ALERTS);
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {}
  return new Set();
}

export function recordDismissedAlertId(id: string) {
  if (typeof window === "undefined" || !id) return;
  try {
    const current = getDismissedAlertIds();
    current.add(id);
    localStorage.setItem(
      STORAGE_KEYS.DISMISSED_ALERTS,
      JSON.stringify(Array.from(current))
    );
  } catch {}
}

const BarberContext = createContext<BarberContextType | undefined>(undefined);

export function generateCancelToken(length = 12): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  let result = "";
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    for (let i = 0; i < length; i++) {
      result += alphabet[bytes[i] % alphabet.length];
    }
    return result;
  }
  for (let i = 0; i < length; i++) {
    result += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return result;
}

export function normalizePhone(phone: string): string {
  const normalized90 = normalizeTurkishPhoneTo90(phone);
  if (normalized90 && normalized90.startsWith("90") && normalized90.length === 12) {
    return "0" + normalized90.slice(2);
  }
  const digits = sanitizePhoneDigits(phone);
  if (digits.length === 10 && digits.startsWith("5")) {
    return "0" + digits;
  }
  return digits;
}

export function slugifyShopName(text: string): string {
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
  return text
    .split("")
    .map((ch) => trMap[ch] || ch)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function timeToMinutes(timeStr: string): number {
  if (!timeStr || typeof timeStr !== "string") return 0;
  const parts = timeStr.trim().split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

export function minutesToTime(totalMinutes: number): string {
  const safeTotal = Number.isFinite(totalMinutes)
    ? Math.max(0, Math.round(totalMinutes))
    : 0;
  const h = Math.floor(safeTotal / 60) % 24;
  const m = safeTotal % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function extractCreatedAtMsFromApt(apt: Appointment): number | null {
  if (typeof apt.createdAtMs === "number" && Number.isFinite(apt.createdAtMs) && apt.createdAtMs > 0) {
    return apt.createdAtMs;
  }
  if (typeof apt.id === "string") {
    const match = apt.id.match(/^apt-(\d{13})(?:-[a-z0-9]+)?$/i);
    if (match) {
      const ts = Number(match[1]);
      if (Number.isFinite(ts) && ts > 0) return ts;
    }
  }
  return null;
}

export function isAppointmentPast(appointment: Appointment): boolean {
  const nowTr = getTurkeyNow();
  const todayIso = toStrictIsoDate(getLiveDaysMetadata(1)[0]?.id);
  const nowMinutes = nowTr.getHours() * 60 + nowTr.getMinutes();
  const aptDate =
    getAppointmentIsoDate(appointment) || toStrictIsoDate(appointment.dayId);

  if (aptDate < todayIso) return true;
  if (aptDate > todayIso) return false;

  // Bugün içinde az önce (son 10 dk içinde) oluşturulan anlık telefon/yürüyen müşteri randevularını
  // 15 dk'lık hizmet seçilse dahi hemen geçmiş/iptal durumuna düşürme
  const createdMs = extractCreatedAtMsFromApt(appointment);
  if (createdMs && Date.now() - createdMs < 10 * 60 * 1000) {
    return false;
  }

  const startM = timeToMinutes(appointment.appointment_time || appointment.time);
  const duration = Math.max(30, Number(appointment.totalDuration) || 30);
  const computedEndM = startM + duration;
  const rawEndM =
    appointment.endTime && !String(appointment.endTime).includes("NaN")
      ? parseCloseTimeToMinutes(
          appointment.endTime,
          appointment.appointment_time || appointment.time
        )
      : computedEndM;
  const endM = Math.max(
    Number.isFinite(rawEndM) && rawEndM > startM ? rawEndM : computedEndM,
    startM + 30
  );

  return endM <= nowMinutes;
}

export function generateAppointmentCode(shopSlug?: string): string {
  const prefix = shopSlug
    ? shopSlug
        .replace(/[^a-zA-Z]/g, "")
        .slice(0, 3)
        .toUpperCase() || "BRB"
    : "BRB";
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `#${prefix}-${randomNum}`;
}

export function generateVerificationCode(): string {
  const randomNum = Math.floor(1000 + Math.random() * 9000);
  return `#${randomNum}`;
}

export function validateTurkishMobilePhone(phone: string): {
  isValid: boolean;
  error?: string;
  cleanPhone: string;
  formattedPhone: string;
} {
  const normalized90 = normalizeTurkishPhoneTo90(phone);
  let normalized = sanitizePhoneDigits(phone);
  if (normalized90 && normalized90.startsWith("90") && normalized90.length === 12) {
    normalized = "0" + normalized90.slice(2);
  } else {
    if (normalized.startsWith("90") && normalized.length === 12) {
      normalized = normalized.substring(2);
    }
    if (normalized.length === 10 && normalized.startsWith("5")) {
      normalized = "0" + normalized;
    }
  }

  if (normalized.length !== 11 || !normalized.startsWith("05")) {
    return {
      isValid: false,
      error: "Lütfen 05XX XXX XX XX formatında geçerli bir cep telefonu numarası giriniz.",
      cleanPhone: normalized,
      formattedPhone: phone,
    };
  }

  const prefix3 = normalized.substring(0, 3);
  const validMobilePrefixes = ["050", "051", "052", "053", "054", "055", "056"];
  if (!validMobilePrefixes.includes(prefix3)) {
    return {
      isValid: false,
      error: "Geçersiz operatör kodu. Numaranız 053X, 054X, 055X veya 050X ile başlamalıdır.",
      cleanPhone: normalized,
      formattedPhone: phone,
    };
  }

  const restOfNumber = normalized.substring(2);
  const last7 = normalized.substring(4);
  const isAllSameLast7 = /^(\d)\1{6}$/.test(last7);
  const isAllSame9 = /^(\d)\1{8}$/.test(restOfNumber);
  const sequentialAsc = "0123456789012345";
  const sequentialDesc = "9876543210987654";
  const isSequential =
    sequentialAsc.includes(last7) || sequentialDesc.includes(last7);

  if (
    isAllSameLast7 ||
    isAllSame9 ||
    isSequential ||
    last7 === "0000000" ||
    restOfNumber === "5551234567" ||
    last7 === "1234567"
  ) {
    return {
      isValid: false,
      error: "Lütfen gerçek bir cep telefonu numarası giriniz (Sahte veya tekrarlı numara tespit edildi).",
      cleanPhone: normalized,
      formattedPhone: phone,
    };
  }

  const formatted = `${normalized.substring(0, 4)} ${normalized.substring(4, 7)} ${normalized.substring(7, 9)} ${normalized.substring(9, 11)}`;

  return {
    isValid: true,
    cleanPhone: normalized,
    formattedPhone: formatted,
  };
}

function deduplicateServices(list: Service[]): Service[] {
  const map = new Map<string, Service>();
  for (const item of list) {
    const key = item.name.trim().toLocaleLowerCase("tr-TR");
    if (map.has(key)) {
      const existing = map.get(key)!;
      map.set(key, {
        ...existing,
        price: item.price,
        duration: item.duration,
        description: item.description || existing.description,
        vip: item.vip ?? existing.vip,
      });
    } else {
      map.set(key, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Normalizes any legacy/hardcoded dayId ("day-1", etc.) or outdated dateLabel
 * into real-time Türkiye dates (new Date()) and sorts appointments chronologically (09:00 -> 21:00).
 * Ayrıca daha önce "Tamam" ile kapatılmış (dismissed) uyarıları kalıcı olarak filtreler.
 */
function sanitizeShopDates(shop: TenantShop): TenantShop {
  const dismissedSet = getDismissedAlertIds();
  const localDeletedApts = getDeletedAppointmentIds();
  const shopDeletedList = mergeDeletedAppointmentIds(shop.deletedAppointmentIds);
  const deletedAptSet = new Set<string>([
    ...Array.from(localDeletedApts),
    ...shopDeletedList,
  ]);

  const sanitizedAppointments = (shop.appointments || [])
    .filter((apt) => apt && apt.id && !deletedAptSet.has(apt.id))
    .map((apt) => {
      const strictDate = getAppointmentIsoDate(apt) || toStrictIsoDate(apt.dayId);
      const resolved = resolveDayMetadata(strictDate);
      const startM = timeToMinutes(apt.appointment_time || apt.time);
      const dur = Number(apt.totalDuration) || 30;
      const safeEndTime =
        apt.endTime && !String(apt.endTime).includes("NaN")
          ? apt.endTime
          : minutesToTime(startM + dur);

      const normalizedApt: Appointment = {
        ...apt,
        totalDuration: dur,
        endTime: safeEndTime,
        dayId: resolved.id,
        date: resolved.id,
        appointment_date: resolved.id,
        appointment_time: apt.time,
        dateLabel: resolved.chipLabel,
      };

      let nextStatus = normalizedApt.status;
      if (
        normalizedApt.status === "upcoming" ||
        normalizedApt.status === "confirmed" ||
        normalizedApt.status === "pending"
      ) {
        if (isAppointmentPast(normalizedApt)) {
          nextStatus =
            normalizedApt.status === "pending" ? "cancelled" : "completed";
        }
      }

      return {
        ...normalizedApt,
        status: nextStatus,
      };
    })
    .sort((a, b) => {
      if (a.dayId !== b.dayId) {
        return a.dayId.localeCompare(b.dayId);
      }
      return timeToMinutes(a.time) - timeToMinutes(b.time);
    });

  const sanitizedWaitlist = (shop.waitlist || []).map((wl) => {
    const strictDate = toStrictIsoDate(wl.dayId);
    const resolved = resolveDayMetadata(strictDate);
    return {
      ...wl,
      dayId: resolved.id,
      requestedDateLabel: resolved.label,
    };
  });

  const sanitizedAlerts = (shop.adminAlerts || []).filter(
    (a) => !dismissedSet.has(a.id)
  );

  const normalizedShopSettings: ShopSettings = {
    ...INITIAL_SHOP_SETTINGS,
    ...(shop.shopSettings || {}),
    openTime:
      shop.shopSettings?.openTime && /^\d{1,2}:\d{2}$/.test(shop.shopSettings.openTime.trim())
        ? shop.shopSettings.openTime.trim()
        : INITIAL_SHOP_SETTINGS.openTime,
    closeTime:
      shop.shopSettings?.closeTime && /^\d{1,2}:\d{2}$/.test(shop.shopSettings.closeTime.trim())
        ? shop.shopSettings.closeTime.trim()
        : INITIAL_SHOP_SETTINGS.closeTime,
    slotInterval: Math.max(
      15,
      Number(shop.shopSettings?.slotInterval) || INITIAL_SHOP_SETTINGS.slotInterval
    ),
    closedDays: Array.isArray(shop.shopSettings?.closedDays)
      ? shop.shopSettings.closedDays
      : INITIAL_SHOP_SETTINGS.closedDays,
    breakEnabled: false,
  };

  const sanitizedServices = deduplicateServices(shop.services || []);
  const allServiceIds = sanitizedServices.map((s) => s.id);

  return {
    ...shop,
    adminPin: shop.adminPin || "1234",
    shopSettings: normalizedShopSettings,
    barbers: (shop.barbers || []).map((b, idx) => ({
      ...b,
      id: b.id && String(b.id).trim() ? String(b.id).trim() : `barber-${idx + 1}`,
      commissionRate:
        typeof b.commissionRate === "number" ? b.commissionRate : 50,
      customPrices: b.customPrices || {},
      workingHours: resolveBarberWorkingHours(b, normalizedShopSettings),
      activeDays: resolveBarberActiveDays(b, normalizedShopSettings),
      serviceIds:
        Array.isArray(b.serviceIds) &&
        b.serviceIds.some((sid) => allServiceIds.includes(sid))
          ? b.serviceIds
          : allServiceIds,
    })),
    services: sanitizedServices,
    appointments: sanitizedAppointments,
    ...(shopDeletedList.length > 0
      ? { deletedAppointmentIds: shopDeletedList }
      : {}),
    waitlist: sanitizedWaitlist,
    adminAlerts: sanitizedAlerts,
  };
}

/**
 * İki dükkan kaydının randevularını (appointments) veri kaybı olmadan birleştirir;
 * ancak silinmiş (deletedIds) randevuları ASLA geri getirmez.
 */
function mergeAppointmentsLists(
  primaryApts: Appointment[] = [],
  secondaryApts: Appointment[] = [],
  deletedIds?: Set<string>
): Appointment[] {
  return mergeAppointmentsSafe(primaryApts, secondaryApts, deletedIds);
}

/**
 * Supabase bulut verisi ile yerel veriyi güvenli şekilde birleştirir:
 * - Gerçek dükkanlar (isFallback !== true veya şifresi "1234" olmayanlar) her zaman otomatik üretilen fallback ("1234") dükkanları ezer.
 * - Yerelde şifresi "1234" olmayan gerçek bir dükkan varsa ve buluttaki kopyası "1234" ile ezilmişse, yereldeki gerçek şifre, usta ve hizmetler kurtarılır.
 * - Her iki taraftaki randevular (appointments) ID bazlı birleştirilerek hiçbir randevunun kaybolmaması sağlanır.
 */
function mergeShopsSafely(
  localShops: TenantShop[],
  remoteShops: TenantShop[]
): TenantShop[] {
  const deletedSlugs = getDeletedShopSlugs();
  const localDeletedAptsArr = Array.from(getDeletedAppointmentIds());
  const safeLocal = (localShops || [])
    .map(sanitizeShopDates)
    .filter((s) => !deletedSlugs.has(s.slug.toLowerCase()));
  const safeRemote = (remoteShops || [])
    .map(sanitizeShopDates)
    .filter((s) => !deletedSlugs.has(s.slug.toLowerCase()));

  if (safeRemote.length === 0) return safeLocal;
  if (safeLocal.length === 0) return safeRemote;

  const mergedMap = new Map<string, TenantShop>();

  // 1. Önce Supabase (remote) dükkanlarını baz al
  for (const rShop of safeRemote) {
    const key = slugifyShopName(rShop.slug) || rShop.slug.toLowerCase();
    mergedMap.set(key, rShop);
  }

  // 2. Yerel dükkanları karşılaştır ve eksik dükkanları / gerçek şifreleri / randevuları kurtar
  for (const lShop of safeLocal) {
    const key = slugifyShopName(lShop.slug) || lShop.slug.toLowerCase();
    const existingRemote = mergedMap.get(key);
    if (!existingRemote) {
      mergedMap.set(key, {
        ...lShop,
        isFallback: lShop.isFallback ?? false,
        updatedAt: lShop.updatedAt || Date.now(),
      });
    } else {
      const combinedDeletedIds = mergeDeletedAppointmentIds(
        localDeletedAptsArr,
        existingRemote.deletedAppointmentIds,
        lShop.deletedAppointmentIds
      );
      const combinedDeletedSet = new Set<string>(combinedDeletedIds);

      // Otomatik kurtarma (isFallback: true) dükkanı ASLA gerçek Supabase dükkanını ezemez!
      if (lShop.isFallback && !existingRemote.isFallback) {
        continue;
      }
      if (!lShop.isFallback && existingRemote.isFallback) {
        mergedMap.set(key, {
          ...lShop,
          appointments: mergeAppointmentsLists(
            lShop.appointments,
            existingRemote.appointments,
            combinedDeletedSet
          ),
          ...(combinedDeletedIds.length > 0
            ? { deletedAppointmentIds: combinedDeletedIds }
            : {}),
          isFallback: false,
          updatedAt: Math.max(Number(lShop.updatedAt) || 0, Date.now()),
        });
        continue;
      }

      // Yereldeki dükkanın şifresi özel bir şifreyse (!== "1234") ve buluttaki "1234" olarak kalmışsa, yereldeki gerçek dükkanı koru!
      const localPin = (lShop.adminPin || "1234").trim();
      const remotePin = (existingRemote.adminPin || "1234").trim();
      const localHasRealCustomPin = localPin !== "1234" && remotePin === "1234";

      const localTime = Number(lShop.updatedAt) || 0;
      const remoteTime = Number(existingRemote.updatedAt) || 0;

      if (localHasRealCustomPin || localTime > remoteTime) {
        const mergedWpEnabled =
          lShop.whatsappEnabled !== undefined
            ? lShop.whatsappEnabled
            : lShop.whatsapp_enabled !== undefined
            ? lShop.whatsapp_enabled
            : existingRemote.whatsappEnabled ?? existingRemote.whatsapp_enabled;
        const mergedWpInstanceName =
          lShop.whatsappInstanceName !== undefined
            ? lShop.whatsappInstanceName
            : lShop.shopSettings?.whatsappInstanceName !== undefined
            ? lShop.shopSettings.whatsappInstanceName
            : existingRemote.whatsappInstanceName ??
              existingRemote.shopSettings?.whatsappInstanceName;
        const mergedWpPhone =
          lShop.whatsappPhone !== undefined
            ? lShop.whatsappPhone
            : lShop.shopSettings?.whatsappPhone !== undefined
            ? lShop.shopSettings.whatsappPhone
            : existingRemote.whatsappPhone ??
              existingRemote.shopSettings?.whatsappPhone;
        const mergedWpRegId =
          lShop.whatsapp_reg_id !== undefined && lShop.whatsapp_reg_id !== null
            ? lShop.whatsapp_reg_id
            : existingRemote.whatsapp_reg_id;
        const mergedReminderMinutes =
          lShop.reminderMinutes !== undefined
            ? lShop.reminderMinutes
            : lShop.shopSettings?.reminderMinutes !== undefined
            ? lShop.shopSettings.reminderMinutes
            : existingRemote.reminderMinutes ??
              existingRemote.shopSettings?.reminderMinutes;
        const mergedReminderTemplate =
          lShop.reminderTemplate !== undefined
            ? lShop.reminderTemplate
            : lShop.shopSettings?.reminderTemplate !== undefined
            ? lShop.shopSettings.reminderTemplate
            : existingRemote.reminderTemplate ??
              existingRemote.shopSettings?.reminderTemplate;
        const mergedBookingConfirmationTemplate =
          lShop.bookingConfirmationTemplate !== undefined
            ? lShop.bookingConfirmationTemplate
            : lShop.shopSettings?.bookingConfirmationTemplate !== undefined
            ? lShop.shopSettings.bookingConfirmationTemplate
            : existingRemote.bookingConfirmationTemplate ??
              existingRemote.shopSettings?.bookingConfirmationTemplate;
        mergedMap.set(key, {
          ...lShop,
          ...(mergedWpEnabled !== undefined
            ? {
                whatsapp_enabled: mergedWpEnabled,
                whatsappEnabled: mergedWpEnabled,
              }
            : {}),
          ...(mergedWpInstanceName !== undefined
            ? { whatsappInstanceName: mergedWpInstanceName }
            : {}),
          ...(mergedWpPhone !== undefined
            ? { whatsappPhone: mergedWpPhone }
            : {}),
          ...(mergedWpRegId !== undefined
            ? {
                whatsapp_reg_id: mergedWpRegId,
                whatsappRegId: mergedWpRegId,
              }
            : {}),
          ...(mergedReminderMinutes !== undefined
            ? { reminderMinutes: mergedReminderMinutes }
            : {}),
          ...(mergedReminderTemplate !== undefined
            ? { reminderTemplate: mergedReminderTemplate }
            : {}),
          ...(mergedBookingConfirmationTemplate !== undefined
            ? { bookingConfirmationTemplate: mergedBookingConfirmationTemplate }
            : {}),
          shopSettings: {
            ...lShop.shopSettings,
            ...(mergedWpEnabled !== undefined
              ? {
                  whatsapp_enabled: mergedWpEnabled,
                  whatsappEnabled: mergedWpEnabled,
                }
              : {}),
            ...(mergedWpInstanceName !== undefined
              ? { whatsappInstanceName: mergedWpInstanceName }
              : {}),
            ...(mergedWpPhone !== undefined
              ? { whatsappPhone: mergedWpPhone }
              : {}),
            ...(mergedReminderMinutes !== undefined
              ? { reminderMinutes: mergedReminderMinutes }
              : {}),
            ...(mergedReminderTemplate !== undefined
              ? { reminderTemplate: mergedReminderTemplate }
              : {}),
            ...(mergedBookingConfirmationTemplate !== undefined
              ? {
                  bookingConfirmationTemplate:
                    mergedBookingConfirmationTemplate,
                }
              : {}),
          },
          appointments: mergeAppointmentsLists(
            lShop.appointments,
            existingRemote.appointments,
            combinedDeletedSet
          ),
          adminAlerts: mergeAdminAlertsSafe(
            lShop.adminAlerts,
            existingRemote.adminAlerts,
            getDismissedAlertIds()
          ),
          ...(combinedDeletedIds.length > 0
            ? { deletedAppointmentIds: combinedDeletedIds }
            : {}),
          isFallback: false,
          updatedAt: Math.max(localTime, remoteTime, Date.now()),
        });
      } else {
        const mergedWpEnabled =
          existingRemote.whatsappEnabled !== undefined
            ? existingRemote.whatsappEnabled
            : existingRemote.whatsapp_enabled !== undefined
            ? existingRemote.whatsapp_enabled
            : lShop.whatsappEnabled ?? lShop.whatsapp_enabled;
        const mergedWpInstanceName =
          existingRemote.whatsappInstanceName !== undefined
            ? existingRemote.whatsappInstanceName
            : existingRemote.shopSettings?.whatsappInstanceName !== undefined
            ? existingRemote.shopSettings.whatsappInstanceName
            : lShop.whatsappInstanceName ??
              lShop.shopSettings?.whatsappInstanceName;
        const mergedWpPhone =
          existingRemote.whatsappPhone !== undefined
            ? existingRemote.whatsappPhone
            : existingRemote.shopSettings?.whatsappPhone !== undefined
            ? existingRemote.shopSettings.whatsappPhone
            : lShop.whatsappPhone ?? lShop.shopSettings?.whatsappPhone;
        const mergedWpRegId =
          existingRemote.whatsapp_reg_id !== undefined &&
          existingRemote.whatsapp_reg_id !== null
            ? existingRemote.whatsapp_reg_id
            : lShop.whatsapp_reg_id;
        const mergedReminderMinutes =
          existingRemote.reminderMinutes !== undefined
            ? existingRemote.reminderMinutes
            : existingRemote.shopSettings?.reminderMinutes !== undefined
            ? existingRemote.shopSettings.reminderMinutes
            : lShop.reminderMinutes ?? lShop.shopSettings?.reminderMinutes;
        const mergedReminderTemplate =
          existingRemote.reminderTemplate !== undefined
            ? existingRemote.reminderTemplate
            : existingRemote.shopSettings?.reminderTemplate !== undefined
            ? existingRemote.shopSettings.reminderTemplate
            : lShop.reminderTemplate ?? lShop.shopSettings?.reminderTemplate;
        const mergedBookingConfirmationTemplate =
          existingRemote.bookingConfirmationTemplate !== undefined
            ? existingRemote.bookingConfirmationTemplate
            : existingRemote.shopSettings?.bookingConfirmationTemplate !==
              undefined
            ? existingRemote.shopSettings.bookingConfirmationTemplate
            : lShop.bookingConfirmationTemplate ??
              lShop.shopSettings?.bookingConfirmationTemplate;
        mergedMap.set(key, {
          ...existingRemote,
          ...(mergedWpEnabled !== undefined
            ? {
                whatsapp_enabled: mergedWpEnabled,
                whatsappEnabled: mergedWpEnabled,
              }
            : {}),
          ...(mergedWpInstanceName !== undefined
            ? { whatsappInstanceName: mergedWpInstanceName }
            : {}),
          ...(mergedWpPhone !== undefined
            ? { whatsappPhone: mergedWpPhone }
            : {}),
          ...(mergedWpRegId !== undefined
            ? {
                whatsapp_reg_id: mergedWpRegId,
                whatsappRegId: mergedWpRegId,
              }
            : {}),
          ...(mergedReminderMinutes !== undefined
            ? { reminderMinutes: mergedReminderMinutes }
            : {}),
          ...(mergedReminderTemplate !== undefined
            ? { reminderTemplate: mergedReminderTemplate }
            : {}),
          ...(mergedBookingConfirmationTemplate !== undefined
            ? { bookingConfirmationTemplate: mergedBookingConfirmationTemplate }
            : {}),
          shopSettings: {
            ...existingRemote.shopSettings,
            ...(mergedBookingConfirmationTemplate !== undefined
              ? {
                  bookingConfirmationTemplate:
                    mergedBookingConfirmationTemplate,
                }
              : {}),
            ...(mergedWpEnabled !== undefined
              ? {
                  whatsapp_enabled: mergedWpEnabled,
                  whatsappEnabled: mergedWpEnabled,
                }
              : {}),
            ...(mergedWpInstanceName !== undefined
              ? { whatsappInstanceName: mergedWpInstanceName }
              : {}),
            ...(mergedWpPhone !== undefined
              ? { whatsappPhone: mergedWpPhone }
              : {}),
            ...(mergedReminderMinutes !== undefined
              ? { reminderMinutes: mergedReminderMinutes }
              : {}),
            ...(mergedReminderTemplate !== undefined
              ? { reminderTemplate: mergedReminderTemplate }
              : {}),
          },
          appointments: mergeAppointmentsLists(
            existingRemote.appointments,
            lShop.appointments,
            combinedDeletedSet
          ),
          adminAlerts: mergeAdminAlertsSafe(
            existingRemote.adminAlerts,
            lShop.adminAlerts,
            getDismissedAlertIds()
          ),
          ...(combinedDeletedIds.length > 0
            ? { deletedAppointmentIds: combinedDeletedIds }
            : {}),
        });
      }
    }
  }

  return Array.from(mergedMap.values());
}

// Helper component that syncs URL (both `/:slug` path and `?shop=:slug` query) with context state
function ShopUrlQuerySync({
  onSlugChange,
}: {
  onSlugChange: (slugFromUrl: string | null) => void;
}) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const shopParam = searchParams?.get("shop") || null;

  useEffect(() => {
    if (shopParam) {
      onSlugChange(shopParam);
      return;
    }

    if (pathname) {
      const parts = pathname.replace(/^\/+/, "").split("/").filter(Boolean);
      let clean = parts[0]?.trim();
      if (clean?.toLowerCase() === "s" && parts[1]) {
        clean = parts[1].trim();
      }
      const reserved = [
        "admin",
        "super-admin",
        "api",
        "iptal",
        "cancel",
        "reels",
        "_next",
        "favicon.ico",
        "manifest.json",
        "sw.js",
      ];
      if (clean && !reserved.includes(clean.toLowerCase())) {
        onSlugChange(clean);
        return;
      }
    }

    onSlugChange(null);
  }, [shopParam, pathname, onSlugChange]);

  return null;
}

// Otomatik Dükkan Kurtarma (Fallback): URL'deki slug localStorage veya DB'de yoksa anında hazır VIP dükkan üretir
function formatSlugToVipName(slug: string): string {
  const words = slug
    .trim()
    .split(/[-_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toLocaleUpperCase("tr-TR") + w.slice(1));
  if (words.length === 0) return "VIP Berber Salonu";
  const joined = words.join(" ");
  return /vip$/i.test(joined) ? joined : `${joined} VIP`;
}

function buildFallbackShopFromSlug(slug: string): TenantShop {
  const cleanSlug = slugifyShopName(slug) || slug.trim().toLowerCase() || "salon-harun";
  const matchedDefault = INITIAL_SHOPS.find(
    (s) => s.slug.toLowerCase() === cleanSlug.toLowerCase()
  );
  if (matchedDefault) {
    return sanitizeShopDates({
      ...matchedDefault,
      subscriptionStatus: "active",
    });
  }

  const template =
    INITIAL_SHOPS.find((s) => s.slug === "salon-harun") || INITIAL_SHOPS[0];
  const displayName = formatSlugToVipName(cleanSlug);

  return sanitizeShopDates({
    slug: cleanSlug,
    name: displayName,
    subtitle: "VIP Grooming & Gentlemen's Club",
    phone: "0212 555 00 00",
    district: "İstanbul",
    monthlyFee: 1000,
    subscriptionStatus: "active",
    subscriptionEndDate: "30 Gün Sonra",
    createdAt: new Date().toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    }),
    adminPin: "1234",
    depositPolicy: "require_deposit",
    depositAmount: 100,
    iban: "",
    barbers: template.barbers.map((b) => ({ ...b, customPrices: { ...(b.customPrices || {}) } })),
    services: template.services.map((s) => ({ ...s })),
    shopSettings: { ...template.shopSettings },
    appointments: [],
    waitlist: [],
    adminAlerts: [],
    stats: {
      savedRevenue: 0,
      waitlistFilled: 0,
      preventedNoShows: 0,
    },
    isFallback: true,
    updatedAt: 1,
  });
}

export function BarberProvider({ children }: { children: React.ReactNode }) {
  const [shops, setShops] = useState<TenantShop[]>(() =>
    INITIAL_SHOPS.map(sanitizeShopDates)
  );
  const [globalBlacklist, setGlobalBlacklist] = useState<BlacklistEntry[]>(
    INITIAL_GLOBAL_BLACKLIST
  );
  const [currentShopSlug, setCurrentShopSlugState] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const shopQ = params.get("shop");
      if (shopQ && shopQ.trim()) {
        return slugifyShopName(shopQ) || shopQ.trim().toLowerCase();
      }
      try {
        const lockedId = localStorage.getItem("pwa_locked_shop_id");
        if (lockedId && lockedId.trim()) {
          return slugifyShopName(lockedId) || lockedId.trim().toLowerCase();
        }
      } catch {}
    }
    return "atelier-noir";
  });
  const [hasShopQueryParam, setHasShopQueryParam] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const shopQ = params.get("shop");
      if (shopQ && shopQ.trim()) return true;
    }
    return false;
  });
  const [masterPin, setMasterPinState] = useState<string>("2006");
  const [hydrated, setHydrated] = useState(false);

  // Realtime çakışmasını (echo / ping-pong döngüsünü) ve yüklenme öncesi race condition'ı önleyen kilitler
  const clientIdRef = useRef<string>(
    `client-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
  );
  const inFlightWritesRef = useRef<number>(0);
  const lastLocalMutationAtRef = useRef<number>(0);
  const isApplyingRemoteRef = useRef<boolean>(false);
  const supabaseLoadedRef = useRef<boolean>(false);
  const inFlightRefreshRef = useRef<boolean>(false);
  const lastRemoteUpdatedAtRef = useRef<string | null>(null);
  const shopsRef = useRef<TenantShop[]>(shops);
  const globalBlacklistRef = useRef<BlacklistEntry[]>(globalBlacklist);
  const masterPinRef = useRef<string>(masterPin);

  // Sıralı (FIFO) Bulut Yazma Kuyruğu + Onaylanmamış Yerel Randevu Koruması
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const queuedSyncVersionRef = useRef<number>(0);
  const completedSyncVersionRef = useRef<number>(0);
  const pendingAppointmentsRef = useRef<
    Map<string, Map<string, { apt: Appointment; version: number }>>
  >(new Map());
  const pendingDeletedIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    shopsRef.current = shops;
  }, [shops]);
  useEffect(() => {
    globalBlacklistRef.current = globalBlacklist;
  }, [globalBlacklist]);
  useEffect(() => {
    masterPinRef.current = masterPin;
  }, [masterPin]);

  const registerPendingAppointmentMutation = useCallback(
    (shopSlug: string, apt: Appointment) => {
      const shopKey = slugifyShopName(shopSlug) || shopSlug.trim().toLowerCase();
      if (!shopKey || !apt?.id) return;
      let shopMap = pendingAppointmentsRef.current.get(shopKey);
      if (!shopMap) {
        shopMap = new Map();
        pendingAppointmentsRef.current.set(shopKey, shopMap);
      }
      shopMap.set(apt.id, {
        apt,
        version: queuedSyncVersionRef.current + 1,
      });
    },
    []
  );

  const applyPendingLocalGuards = useCallback(
    (sourceShops: TenantShop[]): TenantShop[] => {
      if (
        pendingAppointmentsRef.current.size === 0 &&
        pendingDeletedIdsRef.current.size === 0
      ) {
        return sourceShops;
      }

      const pendingDeletedArr = Array.from(pendingDeletedIdsRef.current);

      return sourceShops.map((shop) => {
        const shopKey =
          slugifyShopName(shop.slug) || shop.slug.trim().toLowerCase();
        const pendingMap = pendingAppointmentsRef.current.get(shopKey);
        const hasPendingApts = Boolean(pendingMap && pendingMap.size > 0);
        const hasPendingDeletesInShop =
          pendingDeletedArr.length > 0 &&
          shop.appointments.some((a) => pendingDeletedIdsRef.current.has(a.id));

        if (!hasPendingApts && !hasPendingDeletesInShop) {
          return shop;
        }

        const nextDeletedIds =
          pendingDeletedArr.length > 0
            ? mergeDeletedAppointmentIds(
                shop.deletedAppointmentIds,
                pendingDeletedArr
              )
            : shop.deletedAppointmentIds;
        const deletedSet = new Set<string>([
          ...Array.from(getDeletedAppointmentIds()),
          ...(nextDeletedIds || []),
          ...pendingDeletedArr,
        ]);

        const pendingAptsList = pendingMap
          ? Array.from(pendingMap.values())
              .map((entry) => entry.apt)
              .filter((a) => !deletedSet.has(a.id))
          : [];

        const mergedApts = mergeAppointmentsLists(
          pendingAptsList,
          shop.appointments,
          deletedSet
        ).sort((a, b) => {
          const dateA = getAppointmentIsoDate(a);
          const dateB = getAppointmentIsoDate(b);
          if (dateA !== dateB) return dateA.localeCompare(dateB);
          return timeToMinutes(a.time) - timeToMinutes(b.time);
        });

        return {
          ...shop,
          appointments: mergedApts,
          ...(nextDeletedIds && nextDeletedIds.length > 0
            ? { deletedAppointmentIds: nextDeletedIds }
            : {}),
        };
      });
    },
    []
  );

  const enqueueSerializedWrite = useCallback(
    <T,>(task: () => Promise<T>): Promise<T> => {
      inFlightWritesRef.current += 1;
      lastLocalMutationAtRef.current = Date.now();
      const nextRun = writeQueueRef.current
        .catch(() => {})
        .then(async () => {
          try {
            return await task();
          } finally {
            inFlightWritesRef.current = Math.max(
              0,
              inFlightWritesRef.current - 1
            );
            lastLocalMutationAtRef.current = Date.now();
          }
        });
      writeQueueRef.current = nextRun.then(
        () => {},
        () => {}
      );
      return nextRun;
    },
    []
  );

  const loadFromStorage = useCallback((): TenantShop[] => {
    let loadedShops: TenantShop[] = [];
    try {
      const deletedSlugs = getDeletedShopSlugs();
      const savedShops = localStorage.getItem(STORAGE_KEYS.SHOPS);
      const savedBlacklist = localStorage.getItem(STORAGE_KEYS.GLOBAL_BLACKLIST);
      const savedMasterPin = localStorage.getItem(STORAGE_KEYS.MASTER_PIN);

      if (savedShops) {
        const parsed: TenantShop[] = JSON.parse(savedShops);
        if (Array.isArray(parsed)) {
          const filtered = parsed
            .map(sanitizeShopDates)
            .filter((s) => !deletedSlugs.has(s.slug.toLowerCase()));
          if (filtered.length > 0) {
            loadedShops = filtered;
            shopsRef.current = filtered;
            setShops(filtered);
          } else {
            loadedShops = INITIAL_SHOPS.map(sanitizeShopDates);
            shopsRef.current = loadedShops;
            setShops(loadedShops);
          }
        }
      }

      if (savedBlacklist) {
        const parsedBl: BlacklistEntry[] = JSON.parse(savedBlacklist);
        if (Array.isArray(parsedBl) && parsedBl.length > 0) {
          const safeBl = parsedBl.filter((entry) => {
            const clean = normalizePhone(entry.phone);
            return clean && clean.length >= 10 && clean !== "05550000000";
          });
          globalBlacklistRef.current = safeBl;
          setGlobalBlacklist(safeBl);
        }
      }

      if (savedMasterPin && savedMasterPin.trim()) {
        masterPinRef.current = savedMasterPin.trim();
        setMasterPinState(savedMasterPin.trim());
      }
    } catch {
      // ignore localStorage errors
    }
    return loadedShops;
  }, []);

  // Doğrudan hem localStorage'a hem de Supabase'e sıralı (FIFO queue) + CAS (Compare-And-Swap) korumalı güvenli yazma fonksiyonu
  const syncDirectlyToCloud = useCallback(
    async (
      nextShops: TenantShop[],
      nextBlacklist?: BlacklistEntry[],
      nextMasterPin?: string
    ): Promise<void> => {
      const nowTs = Date.now();
      lastLocalMutationAtRef.current = nowTs;

      // Değişen veya yeni eklenen gerçek dükkanlara updatedAt damgası vur (fallback dükkanları gerçek dükkanların üzerine yazma)
      const prevMap = new Map<string, TenantShop>();
      for (const p of shopsRef.current || []) {
        prevMap.set(slugifyShopName(p.slug) || p.slug.toLowerCase(), p);
      }

      const rawStampedShops = nextShops.map((shop) => {
        if (shop.isFallback) return shop;
        const key = slugifyShopName(shop.slug) || shop.slug.toLowerCase();
        const prevShop = prevMap.get(key);
        if (!prevShop || JSON.stringify(prevShop) !== JSON.stringify(shop)) {
          return { ...shop, updatedAt: nowTs, isFallback: false };
        }
        return shop;
      });

      const stampedShops = applyPendingLocalGuards(rawStampedShops);
      shopsRef.current = stampedShops;
      if (nextBlacklist) {
        globalBlacklistRef.current = nextBlacklist;
      }
      if (nextMasterPin) {
        masterPinRef.current = nextMasterPin;
      }

      try {
        localStorage.setItem(STORAGE_KEYS.SHOPS, JSON.stringify(stampedShops));
        if (nextBlacklist) {
          localStorage.setItem(
            STORAGE_KEYS.GLOBAL_BLACKLIST,
            JSON.stringify(nextBlacklist)
          );
        }
        if (nextMasterPin) {
          localStorage.setItem(STORAGE_KEYS.MASTER_PIN, nextMasterPin);
        }
      } catch (storageErr) {
        console.error("[LocalStorage Sync Error]:", storageErr);
      }

      if (!isSupabaseConfigured || !supabase) {
        return;
      }

      const myVersion = ++queuedSyncVersionRef.current;

      await enqueueSerializedWrite(async () => {
        // Kuyruktaki bir önceki toplu yazma bu sürümü de zaten kaydettiyse gereksiz ağ isteği yapma
        if (completedSyncVersionRef.current >= myVersion) {
          return;
        }

        const targetVersion = queuedSyncVersionRef.current;

        try {
          const outcome = await atomicUpdateGlobalAppState<{
            mergedShops: TenantShop[];
          }>((currentRemote) => {
            // HER ZAMAN en güncel shopsRef.current değerini oku (eski render closure verisini ASLA kullanma!)
            const latestLocalShops = applyPendingLocalGuards(shopsRef.current);
            const remoteShops = Array.isArray(currentRemote.shops)
              ? currentRemote.shops
              : [];

            const mergedToSave =
              remoteShops.length > 0
                ? applyPendingLocalGuards(
                    mergeShopsSafely(latestLocalShops, remoteShops)
                  )
                : latestLocalShops;

            return {
              nextData: {
                ...currentRemote,
                shops: mergedToSave,
                globalBlacklist:
                  globalBlacklistRef.current ||
                  currentRemote.globalBlacklist ||
                  [],
                masterPin:
                  masterPinRef.current || currentRemote.masterPin || "2006",
                updatedByClientId: clientIdRef.current,
              },
              result: { mergedShops: mergedToSave },
            };
          });

          if (!outcome.ok) {
            console.error("[Supabase Atomic Sync Error]:", outcome.error);
            return;
          }

          if (outcome.writtenAt) {
            lastRemoteUpdatedAtRef.current = outcome.writtenAt;
          }
          completedSyncVersionRef.current = Math.max(
            completedSyncVersionRef.current,
            targetVersion
          );

          // Veritabanına kalıcı olarak yazıldığı doğrulanan bekleyen randevu kilitlerini temizle
          for (const [shopKey, shopMap] of pendingAppointmentsRef.current.entries()) {
            for (const [aptId, entry] of shopMap.entries()) {
              if (entry.version <= targetVersion) {
                shopMap.delete(aptId);
              }
            }
            if (shopMap.size === 0) {
              pendingAppointmentsRef.current.delete(shopKey);
            }
          }

          // Yazma sırasında (ağ beklemesinde) kullanıcı yeni bir işlem yaptıysa onu da koruyarak state'i uzlaştır
          const reconciled = applyPendingLocalGuards(
            mergeShopsSafely(shopsRef.current, outcome.result.mergedShops)
          );
          const beforeStr = JSON.stringify(shopsRef.current);
          shopsRef.current = reconciled;
          try {
            localStorage.setItem(
              STORAGE_KEYS.SHOPS,
              JSON.stringify(reconciled)
            );
          } catch {}

          if (beforeStr !== JSON.stringify(reconciled)) {
            isApplyingRemoteRef.current = true;
            setShops(reconciled);
          }
        } catch (err) {
          console.error("[Supabase Serialized Sync Exception]:", err);
        }
      });
    },
    [applyPendingLocalGuards, enqueueSerializedWrite]
  );

  // 1. Initial Load: Önce Supabase'den çekilmesini (await) bekle, tamamlanmadan ASLA fallback dükkan yaratma!
  useEffect(() => {
    let isMounted = true;

    async function initData() {
      // Step A: LocalStorage'daki önbelleği oku
      const localLoaded = loadFromStorage();

      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const initialSlug = params.get("shop");
        if (initialSlug && initialSlug.trim()) {
          const normalized = slugifyShopName(initialSlug) || initialSlug.trim().toLowerCase();
          setCurrentShopSlugState(normalized);
          setHasShopQueryParam(true);
        } else {
          setHasShopQueryParam(false);
          try {
            const lockedShopId = localStorage.getItem("pwa_locked_shop_id");
            const savedSessionRaw = localStorage.getItem(
              "vip_barber_persistent_admin_session_v1"
            );
            if (lockedShopId && lockedShopId.trim()) {
              setCurrentShopSlugState(
                slugifyShopName(lockedShopId) || lockedShopId.trim().toLowerCase()
              );
            } else if (savedSessionRaw) {
              const parsed = JSON.parse(savedSessionRaw);
              if (parsed?.shopSlug) {
                const rawSessionSlug = String(parsed.shopSlug);
                setCurrentShopSlugState(
                  slugifyShopName(rawSessionSlug) || rawSessionSlug.trim().toLowerCase()
                );
              }
            }
          } catch {
            // ignore
          }
        }
      }

      // Step B: Supabase'den gerçek dükkanları, şifreleri ve randevuları çek (Tamamlanmadan hydrated=true olmaz!)
      if (isSupabaseConfigured && supabase) {
        try {
          const { data, error } = await supabase
            .from("app_state")
            .select("key, data, updated_at")
            .eq("key", "global_state")
            .maybeSingle();

          if (error) {
            console.error("[Supabase Init Fetch Error]:", error);
          } else if (data && data.data) {
            supabaseLoadedRef.current = true;
            if (typeof data.updated_at === "string" && data.updated_at) {
              lastRemoteUpdatedAtRef.current = data.updated_at;
            }
            const remote = data.data as {
              shops?: TenantShop[];
              globalBlacklist?: BlacklistEntry[];
              masterPin?: string;
            };

            if (isMounted && Array.isArray(remote.shops) && remote.shops.length > 0) {
              const deletedSlugs = getDeletedShopSlugs();
              const sanitizedRemoteOnly = remote.shops
                .map(sanitizeShopDates)
                .filter((s) => !deletedSlugs.has(s.slug.toLowerCase()));
              const mergedShops = applyPendingLocalGuards(
                mergeShopsSafely(localLoaded, remote.shops)
              );
              if (mergedShops.length > 0) {
                isApplyingRemoteRef.current = true;
                shopsRef.current = mergedShops;
                setShops(mergedShops);
                try {
                  localStorage.setItem(
                    STORAGE_KEYS.SHOPS,
                    JSON.stringify(mergedShops)
                  );
                } catch {}

                // Yerelde olup Supabase'de henüz olmayan dükkan, gerçek şifre (!== '1234'), usta, hizmet veya randevu varsa CAS korumalı birleştir!
                const isReadOnlyRoute =
                  typeof window !== "undefined" &&
                  (window.location.pathname.startsWith("/iptal") ||
                    window.location.pathname.startsWith("/cancel"));

                if (
                  !isReadOnlyRoute &&
                  JSON.stringify(mergedShops) !==
                    JSON.stringify(sanitizedRemoteOnly)
                ) {
                  void enqueueSerializedWrite(async () => {
                    const migrateOutcome = await atomicUpdateGlobalAppState(
                      (currentRemote) => {
                        const freshRemoteShops = Array.isArray(
                          currentRemote.shops
                        )
                          ? currentRemote.shops
                          : [];
                        const nextMerged = applyPendingLocalGuards(
                          mergeShopsSafely(shopsRef.current, freshRemoteShops)
                        );
                        return {
                          nextData: {
                            ...currentRemote,
                            shops: nextMerged,
                            globalBlacklist:
                              currentRemote.globalBlacklist ||
                              globalBlacklistRef.current,
                            masterPin:
                              currentRemote.masterPin || masterPinRef.current,
                            updatedByClientId: clientIdRef.current,
                          },
                          result: null,
                        };
                      }
                    );
                    if (!migrateOutcome.ok) {
                      console.error(
                        "[Supabase Auto-Migrate Upsert Error]:",
                        migrateOutcome.error
                      );
                    } else if (migrateOutcome.writtenAt) {
                      lastRemoteUpdatedAtRef.current = migrateOutcome.writtenAt;
                    }
                  });
                }
              }
            }

            if (isMounted && Array.isArray(remote.globalBlacklist)) {
              isApplyingRemoteRef.current = true;
              globalBlacklistRef.current = remote.globalBlacklist;
              setGlobalBlacklist(remote.globalBlacklist);
            }

            if (isMounted && remote.masterPin) {
              isApplyingRemoteRef.current = true;
              masterPinRef.current = remote.masterPin;
              setMasterPinState(remote.masterPin);
            }
          } else {
            // Tablo boş ise mevcut localStorage verisini (yoksa varsayılan dükkanları) buluta ilk tohumlama olarak gönder
            supabaseLoadedRef.current = true;
            const isReadOnlyRoute =
              typeof window !== "undefined" &&
              (window.location.pathname.startsWith("/iptal") ||
                window.location.pathname.startsWith("/cancel"));
            if (!isReadOnlyRoute) {
              const seedShops =
                localLoaded.length > 0
                  ? localLoaded
                  : INITIAL_SHOPS.map(sanitizeShopDates);
              const seedOutcome = await atomicUpdateGlobalAppState((curr) => {
                if (Array.isArray(curr.shops) && curr.shops.length > 0) {
                  return { abort: true, result: null };
                }
                return {
                  nextData: {
                    shops: seedShops,
                    globalBlacklist: INITIAL_GLOBAL_BLACKLIST,
                    masterPin: "2006",
                    updatedByClientId: clientIdRef.current,
                  },
                  result: null,
                };
              });
              if (!seedOutcome.ok) {
                console.error("[Supabase Seed Upsert Error]:", seedOutcome.error);
              }
            }
          }
        } catch (err) {
          console.error("[Supabase Init Exception]:", err);
        }
      } else {
        supabaseLoadedRef.current = true;
      }

      if (isMounted) {
        setHydrated(true);
      }
    }

    initData();

    // Realtime subscription: SADECE başka bir sekme veya cihazdan gelen güncellemeleri al.
    // Kendi yaptığımız UPDATE / upsert işlemlerinin yankısını (echo) yoksay ki kartlar asla gidip gelmesin!
    let channel: any = null;
    if (isSupabaseConfigured && supabase) {
      channel = supabase
        .channel("app_state_realtime")
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "app_state",
            filter: "key=eq.global_state",
          },
          (payload: any) => {
            const nextData = payload.new?.data;
            if (!nextData) return;

            // 1. Kendi istemcimizin yaptığı güncelleme yankısıysa (echo) kesinlikle yoksay
            if (
              nextData.updatedByClientId &&
              nextData.updatedByClientId === clientIdRef.current
            ) {
              if (
                typeof payload.new?.updated_at === "string" &&
                payload.new.updated_at
              ) {
                lastRemoteUpdatedAtRef.current = payload.new.updated_at;
              }
              return;
            }

            // 2. Şu an aktif bir yerel yazma işlemi varsa veya son 4 sn içinde yerel bir kayıt yapıldıysa
            // eski bulut paketinin yerel Optimistic Update'i ezmesine izin verme (lastRemoteUpdatedAtRef güncellenmez ki sonraki poll yakalasın!)
            if (
              inFlightWritesRef.current > 0 ||
              Date.now() - lastLocalMutationAtRef.current < 4000
            ) {
              return;
            }

            if (
              typeof payload.new?.updated_at === "string" &&
              payload.new.updated_at
            ) {
              lastRemoteUpdatedAtRef.current = payload.new.updated_at;
            }

            setShops((prevShops) => {
              if (Array.isArray(nextData.shops)) {
                const mergedNext = applyPendingLocalGuards(
                  mergeShopsSafely(prevShops, nextData.shops)
                );
                if (JSON.stringify(prevShops) !== JSON.stringify(mergedNext)) {
                  isApplyingRemoteRef.current = true;
                  shopsRef.current = mergedNext;
                  try {
                    localStorage.setItem(
                      STORAGE_KEYS.SHOPS,
                      JSON.stringify(mergedNext)
                    );
                  } catch {}
                  return mergedNext;
                }
              }
              return prevShops;
            });

            setGlobalBlacklist((prevBl) => {
              if (
                Array.isArray(nextData.globalBlacklist) &&
                JSON.stringify(prevBl) !== JSON.stringify(nextData.globalBlacklist)
              ) {
                isApplyingRemoteRef.current = true;
                globalBlacklistRef.current = nextData.globalBlacklist;
                return nextData.globalBlacklist;
              }
              return prevBl;
            });

            if (nextData.masterPin) {
              setMasterPinState((prev) => {
                if (prev !== nextData.masterPin) {
                  isApplyingRemoteRef.current = true;
                  masterPinRef.current = nextData.masterPin;
                  return nextData.masterPin;
                }
                return prev;
              });
            }
          }
        )
        .subscribe();
    }

    const handleStorageChange = (e: StorageEvent) => {
      if (
        inFlightWritesRef.current > 0 ||
        Date.now() - lastLocalMutationAtRef.current < 3000
      ) {
        return;
      }
      if (
        !e.key ||
        e.key === STORAGE_KEYS.SHOPS ||
        e.key === STORAGE_KEYS.GLOBAL_BLACKLIST ||
        e.key === STORAGE_KEYS.MASTER_PIN
      ) {
        loadFromStorage();
      }
    };
    window.addEventListener("storage", handleStorageChange);

    return () => {
      isMounted = false;
      window.removeEventListener("storage", handleStorageChange);
      if (channel && supabase) {
        supabase.removeChannel(channel);
      }
    };
  }, [applyPendingLocalGuards, enqueueSerializedWrite, loadFromStorage]);

  // 1B. Sessiz Bulut Yenileme (Admin paneli canlı polling & manuel yenileme için)
  const refreshFromCloud = useCallback(
    async (options?: { force?: boolean }): Promise<{
      ok: boolean;
      updated: boolean;
      skipped?: boolean;
      syncedAt: number;
    }> => {
      const force = Boolean(options?.force);
      const now = Date.now();

      if (!isSupabaseConfigured || !supabase) {
        return { ok: true, updated: false, skipped: true, syncedAt: now };
      }

      if (inFlightRefreshRef.current) {
        return { ok: true, updated: false, skipped: true, syncedAt: now };
      }

      // Manuel yenilemede (force: true) eğer o an devam eden bir kaydetme isteği varsa,
      // kaydetme bitmeden eski bulut verisini çekip ekrandaki yeni randevuyu ezmemek için kuyruğun bitmesini bekle!
      if (force && inFlightWritesRef.current > 0) {
        await writeQueueRef.current.catch(() => {});
      }

      if (
        !force &&
        (inFlightWritesRef.current > 0 ||
          Date.now() - lastLocalMutationAtRef.current < 4000)
      ) {
        return { ok: true, updated: false, skipped: true, syncedAt: Date.now() };
      }

      inFlightRefreshRef.current = true;
      try {
        const { data, error } = await supabase
          .from("app_state")
          .select("key, data, updated_at")
          .eq("key", "global_state")
          .maybeSingle();

        if (error || !data?.data) {
          if (error) {
            console.warn("[Supabase Silent Refresh Warning]:", error.message);
          }
          return { ok: false, updated: false, syncedAt: Date.now() };
        }

        // Ağ isteği sürerken kullanıcı yeni bir kaydetme/silme işlemi başlattıysa eski polling yanıtını çöpe at!
        if (
          inFlightWritesRef.current > 0 ||
          (!force && Date.now() - lastLocalMutationAtRef.current < 4000)
        ) {
          return { ok: true, updated: false, skipped: true, syncedAt: Date.now() };
        }

        const remoteUpdatedAt =
          typeof data.updated_at === "string" ? data.updated_at : null;

        // Sunucu satırı son çektiğimizden beri hiç değişmediyse gereksiz merge/render yapma
        if (
          !force &&
          remoteUpdatedAt &&
          lastRemoteUpdatedAtRef.current &&
          remoteUpdatedAt === lastRemoteUpdatedAtRef.current
        ) {
          return { ok: true, updated: false, syncedAt: Date.now() };
        }

        const remote = data.data as {
          shops?: TenantShop[];
          globalBlacklist?: BlacklistEntry[];
          masterPin?: string;
          updatedByClientId?: string;
        };

        if (remoteUpdatedAt) {
          lastRemoteUpdatedAtRef.current = remoteUpdatedAt;
        }

        let didUpdate = false;

        if (Array.isArray(remote.shops) && remote.shops.length > 0) {
          const currentShopsSnapshot = shopsRef.current;
          const mergedNext = applyPendingLocalGuards(
            mergeShopsSafely(currentShopsSnapshot, remote.shops)
          );
          if (JSON.stringify(currentShopsSnapshot) !== JSON.stringify(mergedNext)) {
            didUpdate = true;
            isApplyingRemoteRef.current = true;
            shopsRef.current = mergedNext;
            setShops(mergedNext);
            try {
              localStorage.setItem(
                STORAGE_KEYS.SHOPS,
                JSON.stringify(mergedNext)
              );
            } catch {}
          }
        }

        if (Array.isArray(remote.globalBlacklist)) {
          setGlobalBlacklist((prevBl) => {
            if (JSON.stringify(prevBl) !== JSON.stringify(remote.globalBlacklist)) {
              didUpdate = true;
              isApplyingRemoteRef.current = true;
              globalBlacklistRef.current = remote.globalBlacklist!;
              return remote.globalBlacklist!;
            }
            return prevBl;
          });
        }

        if (remote.masterPin) {
          setMasterPinState((prev) => {
            if (prev !== remote.masterPin) {
              didUpdate = true;
              isApplyingRemoteRef.current = true;
              masterPinRef.current = remote.masterPin!;
              return remote.masterPin!;
            }
            return prev;
          });
        }

        return { ok: true, updated: didUpdate, syncedAt: Date.now() };
      } catch (err) {
        console.warn("[Supabase Silent Refresh Exception]:", err);
        return { ok: false, updated: false, syncedAt: Date.now() };
      } finally {
        inFlightRefreshRef.current = false;
      }
    },
    [applyPendingLocalGuards]
  );

  // 1B. Saati geçen randevuları canlı olarak her 30 saniyede bir yerel ekranda "completed" / "cancelled" durumuna geçir
  // (Salt yerel görünüm türetmesidir; devam eden bulut kayıtlarıyla yarışmaması için gereksiz Supabase upsert tetiklemez)
  useEffect(() => {
    const interval = setInterval(() => {
      if (inFlightWritesRef.current > 0) return;
      setShops((prevShops) => {
        const sanitized = applyPendingLocalGuards(
          prevShops.map(sanitizeShopDates)
        );
        if (JSON.stringify(prevShops) !== JSON.stringify(sanitized)) {
          isApplyingRemoteRef.current = true;
          shopsRef.current = sanitized;
          return sanitized;
        }
        return prevShops;
      });
    }, 30000);
    return () => clearInterval(interval);
  }, [applyPendingLocalGuards]);

  // 1C. Arka Plan 30 Dakika Kala Otomatik SMS Hatırlatma Motoru (Her 5 dakikada bir aktif randevuları tarar)
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    // İptal onay sayfasında arka plan cron tetikleme
    if (
      window.location.pathname.startsWith("/iptal") ||
      window.location.pathname.startsWith("/cancel")
    ) {
      return;
    }

    const triggerSmsCronCheck = async () => {
      try {
        const res = await fetch("/api/cron/sms-reminders", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        if (!res.ok) return;
        const json = await res.json();
        if (
          json?.ok &&
          Array.isArray(json.sentAppointments) &&
          json.sentAppointments.length > 0
        ) {
          const sentIds = new Set<string>(
            json.sentAppointments.map(
              (item: { appointmentId: string }) => item.appointmentId
            )
          );
          const nowIso = new Date().toISOString();
          // Sunucu zaten app_state'e sms_sent: true kaydetti; yerelde yalnızca ekranı yansıt (tekrar bulut yazımı tetikleme!)
          setShops((prevShops) => {
            let changed = false;
            const updated = prevShops.map((shop) => {
              const hasMatch = shop.appointments.some((a) => sentIds.has(a.id));
              if (!hasMatch) return shop;
              changed = true;
              return {
                ...shop,
                appointments: shop.appointments.map((a) =>
                  sentIds.has(a.id)
                    ? { ...a, sms_sent: true, sms_sent_at: nowIso, reminderSent: true }
                    : a
                ),
              };
            });
            if (changed) {
              isApplyingRemoteRef.current = true;
              shopsRef.current = updated;
              return updated;
            }
            return prevShops;
          });
        }
      } catch {
        // Arka plan kontrol hatasını yut, mevcut akışı bozma
      }
    };

    const initialTimer = setTimeout(triggerSmsCronCheck, 5000);
    const interval = setInterval(triggerSmsCronCheck, 5 * 60 * 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [hydrated]);

  // 2. State her değiştiğinde: LocalStorage'a kaydet; eğer doğrudan syncDirectlyToCloud çağrılmadıysa aynı sıralı kuyruğa yönlendir
  useEffect(() => {
    if (!hydrated) return;

    // A) LocalStorage kaydet (Boş dizi yazarak mevcut dükkanları asla silme)
    if (!shops || shops.length === 0) return;
    try {
      localStorage.setItem(STORAGE_KEYS.SHOPS, JSON.stringify(shops));
      localStorage.setItem(
        STORAGE_KEYS.GLOBAL_BLACKLIST,
        JSON.stringify(globalBlacklist)
      );
      localStorage.setItem(STORAGE_KEYS.MASTER_PIN, masterPin);
    } catch {
      // ignore
    }

    // İptal sayfasında istemci tarafı otomatik bulut yazımı yapma
    if (
      typeof window !== "undefined" &&
      (window.location.pathname.startsWith("/iptal") ||
        window.location.pathname.startsWith("/cancel"))
    ) {
      isApplyingRemoteRef.current = false;
      return;
    }

    // Uzak sunucudan veya salt yerel zamanlayıcıdan gelen güncelleme uygulanıyorsa tekrar buluta geri gönderme
    if (isApplyingRemoteRef.current) {
      isApplyingRemoteRef.current = false;
      return;
    }

    // Eğer syncDirectlyToCloud zaten az önce çalıştıysa veya kuyruk aktifse ikinci kez işlem başlatma
    if (
      inFlightWritesRef.current > 0 ||
      Date.now() - lastLocalMutationAtRef.current < 2000
    ) {
      return;
    }

    // B) Doğrudan syncDirectlyToCloud çağrılmayan yan state değişimlerini (örn. updateMasterPin) aynı sıralı CAS kuyruğuna sok
    if (isSupabaseConfigured && supabase) {
      const timeout = setTimeout(() => {
        if (
          inFlightWritesRef.current > 0 ||
          Date.now() - lastLocalMutationAtRef.current < 1800
        ) {
          return;
        }
        void syncDirectlyToCloud(
          shopsRef.current,
          globalBlacklistRef.current,
          masterPinRef.current
        );
      }, 400);

      return () => clearTimeout(timeout);
    }
  }, [shops, globalBlacklist, masterPin, hydrated, syncDirectlyToCloud]);

  const handleUrlSlugChange = useCallback((slugFromUrl: string | null) => {
    if (slugFromUrl && slugFromUrl.trim()) {
      const cleaned =
        slugifyShopName(slugFromUrl) || slugFromUrl.trim().toLowerCase();
      setCurrentShopSlugState((prev) => (prev === cleaned ? prev : cleaned));
      setHasShopQueryParam(true);
    } else {
      setHasShopQueryParam(false);
    }
  }, []);

  const setCurrentShopSlug = useCallback((slug: string) => {
    const cleaned = slugifyShopName(slug) || slug.trim().toLowerCase();
    setCurrentShopSlugState(cleaned);
  }, []);

  const currentShop = useMemo(() => {
    const targetSlug = slugifyShopName(currentShopSlug) || currentShopSlug.toLowerCase();
    const found = shops.find(
      (s) => (slugifyShopName(s.slug) || s.slug.toLowerCase()) === targetSlug
    );
    if (found) return found;
    // Supabase yüklenmeden (hydrated === false iken) ASLA varsayılan "1234" şifreli dükkan döndürme
    if (hydrated && hasShopQueryParam && targetSlug) {
      return buildFallbackShopFromSlug(targetSlug);
    }
    return shops[0] || INITIAL_SHOPS[0];
  }, [shops, currentShopSlug, hasShopQueryParam, hydrated]);

  // Otomatik Dükkan Yaratma (Fallback): SADECE Supabase sorgusu hatasız bittikten sonra (hydrated && supabaseLoadedRef)
  // ve aranan slug hem Supabase'de hem localStorage'da gerçekten hiç yoksa çalıştır!
  useEffect(() => {
    if (!hydrated || !supabaseLoadedRef.current || !hasShopQueryParam || !currentShopSlug) {
      return;
    }
    // Admin, Süper Admin, İptal veya Reels ekranında asla otomatik "1234" fallback dükkan üretme
    if (
      typeof window !== "undefined" &&
      (window.location.pathname.startsWith("/admin") ||
        window.location.pathname.startsWith("/super-admin") ||
        window.location.pathname.startsWith("/iptal") ||
        window.location.pathname.startsWith("/cancel") ||
        window.location.pathname.startsWith("/reels"))
    ) {
      return;
    }

    const targetSlug = slugifyShopName(currentShopSlug) || currentShopSlug.toLowerCase();
    if (
      targetSlug === "iptal" ||
      targetSlug === "cancel" ||
      targetSlug === "reels" ||
      targetSlug === "admin" ||
      targetSlug === "super-admin" ||
      targetSlug === "api"
    ) {
      return;
    }
    const exists = shops.some(
      (s) => (slugifyShopName(s.slug) || s.slug.toLowerCase()) === targetSlug
    );
    if (exists) return;

    const recoveredShop = buildFallbackShopFromSlug(targetSlug);
    setShops((prev) => {
      if (
        prev.some(
          (s) =>
            (slugifyShopName(s.slug) || s.slug.toLowerCase()) ===
            recoveredShop.slug.toLowerCase()
        )
      ) {
        return prev;
      }
      const next = [...prev, recoveredShop];
      void syncDirectlyToCloud(next);
      return next;
    });
  }, [hydrated, hasShopQueryParam, currentShopSlug, shops, syncDirectlyToCloud]);

  // Dükkanın kendi telefon numarasının veya test numarasının yanlışlıkla kara listede kalmasını önleyen otomatik kilit
  useEffect(() => {
    const cleanShop = normalizePhone(currentShop.phone);
    setGlobalBlacklist((prev) => {
      const polluted = prev.some(
        (b) => (cleanShop && normalizePhone(b.phone) === cleanShop) || normalizePhone(b.phone) === "05550000000"
      );
      if (polluted) {
        const cleaned = prev.filter(
          (b) =>
            (!cleanShop || normalizePhone(b.phone) !== cleanShop) &&
            normalizePhone(b.phone) !== "05550000000"
        );
        try {
          localStorage.setItem(STORAGE_KEYS.GLOBAL_BLACKLIST, JSON.stringify(cleaned));
        } catch {
          // ignore
        }
        return cleaned;
      }
      return prev;
    });
  }, [currentShop.phone]);

  // Fallback kurtarma sayesinde URL'de ?shop=slug varsa dükkan her zaman mevcut kabul edilir
  const currentShopExists = useMemo(() => {
    if (hasShopQueryParam) return true;
    return shops.length > 0;
  }, [shops.length, hasShopQueryParam]);

  // Helper to update ONLY the current active shop in `shops` (Optimistic Local Update + Single Direct Cloud Write)
  const updateCurrentShop = useCallback(
    (updater: (shop: TenantShop) => TenantShop) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          shop.slug.toLowerCase() === currentShop.slug.toLowerCase()
            ? updater(shop)
            : shop
        );
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  // SUPER ADMIN: Add a new isolated Barber Shop Tenant
  const addShop = useCallback((input: NewShopInput): TenantShop => {
    const cleanSlug =
      slugifyShopName(input.slug || input.name) || `berber-${Date.now()}`;
    const displayName = input.name.trim() || "Yeni VIP Berber";

    const newTenant: TenantShop = {
      slug: cleanSlug,
      name: displayName,
      subtitle: "VIP Grooming & Gentlemen's Club",
      phone: input.phone.trim() || "0212 555 00 00",
      district: input.district?.trim() || "İstanbul",
      monthlyFee: Math.max(0, Number(input.monthlyFee) || 1000),
      subscriptionStatus: "active",
      subscriptionEndDate: input.subscriptionEndDate?.trim() || "30 Gün Sonra",
      createdAt: "Bugün",
      adminPin: input.adminPin?.trim() || "1234",
      depositPolicy: "require_deposit",
      depositAmount: 100,
      barbers: [
        {
          id: "any",
          name: "Fark Etmez (En Erken Saat)",
          role: `Akıllı Koltuk Eşleştirme • ${displayName} Standart Tarife`,
          chairName: "İlk Müsait VIP Koltuk",
          rating: 4.95,
          reviewCount: 120,
          experience: "Tüm Ustalar",
          earliestSlot: "Bugün En Erken",
          specialties: ["En Erken Saat Garantisi", "Standart Tarife", "Hızlı Onay"],
          isAnyOption: true,
          badge: "En Hızlı Seçenek",
          avatarGradient: "from-[#b47b48] via-[#c88a53] to-[#8c5828]",
          initials: "VIP",
          commissionRate: 50,
          customPrices: {},
        },
        {
          id: `${cleanSlug}-master`,
          name: `Başberber (${displayName.split(" ")[0]})`,
          role: "Kurucu & Master Barber",
          chairName: "VIP Koltuk #1 (Gold Deri Süit)",
          rating: 4.98,
          reviewCount: 85,
          experience: "14 Yıl Deneyim",
          earliestSlot: "VIP Koltuk #1",
          specialties: ["Anatomik Saç Kesimi", "Sıcak Havlu Sakal", "VIP Damat"],
          badge: "Master Barber • %100 Kasa",
          avatarGradient: "from-[#3b281c] via-[#261a12] to-[#14100d]",
          initials: "MB",
          commissionRate: 100,
          customPrices: {
            [`${cleanSlug}-haircut`]: 500,
          },
        },
        {
          id: `${cleanSlug}-stylist`,
          name: "Stilist Emir",
          role: "Senior Fade & Sakal Uzmanı",
          chairName: "Koltuk #2 (Studio Zone)",
          rating: 4.92,
          reviewCount: 64,
          experience: "8 Yıl Deneyim",
          earliestSlot: "Koltuk #2",
          specialties: ["Skin Fade", "Modern Crop", "Sakal Kontür"],
          badge: "Trend Uzmanı • %40 Prim",
          avatarGradient: "from-[#4a3222] via-[#2d1e15] to-[#14100d]",
          initials: "SE",
          commissionRate: 40,
          customPrices: {},
        },
      ],
      services: [
        {
          id: `${cleanSlug}-haircut`,
          name: "Saç Kesimi",
          description: "Kafa anatomisine özel saç kesimi, yıkama ve fön ile şekillendirme.",
          price: 400,
          duration: 30,
          category: "hair",
          popular: true,
        },
        {
          id: `${cleanSlug}-beard`,
          name: "Sakal Tıraşı & Tasarımı",
          description: "Sıcak havlu kompresi, geleneksel ustura ve organik sakal bakımı.",
          price: 200,
          duration: 15,
          category: "beard",
          popular: true,
        },
        {
          id: `${cleanSlug}-combo`,
          name: "Saç & Sakal Komple Bakım",
          description: "Anatomik saç kesimi, sıcak havlulu sakal tıraşı, yıkama ve maske.",
          price: 550,
          duration: 45,
          category: "package",
          popular: true,
        },
        {
          id: `${cleanSlug}-vip`,
          name: "VIP Damat & Özel Gün Paketi",
          description: "Özel koltukta tam bakım, cilt bakımı, keratin spa ve espresso ikramı.",
          price: 1500,
          duration: 90,
          category: "package",
          vip: true,
        },
      ],
      shopSettings: {
        openTime: "09:00",
        closeTime: "21:00",
        slotInterval: 30,
        breakEnabled: false,
        breakStart: "13:00",
        breakEnd: "14:00",
        closedDays: [0],
        autoSmsEnabled: Boolean(input.auto_sms_enabled ?? input.autoSmsEnabled ?? false),
        auto_sms_enabled: Boolean(input.auto_sms_enabled ?? input.autoSmsEnabled ?? false),
      },
      appointments: [],
      waitlist: [],
      adminAlerts: [],
      stats: {
        savedRevenue: 0,
        waitlistFilled: 0,
        preventedNoShows: 0,
      },
      autoSmsEnabled: Boolean(input.auto_sms_enabled ?? input.autoSmsEnabled ?? false),
      auto_sms_enabled: Boolean(input.auto_sms_enabled ?? input.autoSmsEnabled ?? false),
      updatedAt: Date.now(),
      isFallback: false,
    };

    setShops((prev) => {
      const exists = prev.some(
        (s) => (slugifyShopName(s.slug) || s.slug.toLowerCase()) === cleanSlug
      );
      const nextShops = exists
        ? prev.map((s) =>
            (slugifyShopName(s.slug) || s.slug.toLowerCase()) === cleanSlug
              ? newTenant
              : s
          )
        : [...prev, newTenant];
      void syncDirectlyToCloud(nextShops);
      return nextShops;
    });

    return newTenant;
  }, [syncDirectlyToCloud]);

  // SUPER ADMIN: Freeze / Activate / Expire Subscription Toggle
  const toggleShopSubscription = useCallback(
    (slug: string) => {
      setShops((prev) => {
        const nextShops = prev.map((shop) => {
          if (shop.slug !== slug) return shop;
          const nextStatus: SubscriptionStatus =
            shop.subscriptionStatus === "active" ? "expired" : "active";
          return {
            ...shop,
            subscriptionStatus: nextStatus,
            subscriptionEndDate:
              nextStatus === "active"
                ? "30 Gün Sonra"
                : shop.subscriptionEndDate || "Süresi Doldu",
          };
        });

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN: Explicitly Update Subscription Status & End Date
  const updateShopSubscription = useCallback(
    (slug: string, status: SubscriptionStatus, endDate?: string) => {
      setShops((prev) => {
        const nextShops = prev.map((shop) =>
          shop.slug === slug
            ? {
                ...shop,
                subscriptionStatus: status,
                subscriptionEndDate:
                  endDate !== undefined ? endDate : shop.subscriptionEndDate,
              }
            : shop
        );

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN & SHOP ADMIN: Toggle "Otomatik 30 Dk Kala SMS Aktif" (on/off)
  const toggleShopAutoSms = useCallback(
    (slug: string, enabled?: boolean) => {
      const targetNorm = slugifyShopName(slug) || slug.trim().toLowerCase();
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (
            (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) !== targetNorm
          ) {
            return shop;
          }
          const currentVal = Boolean(
            shop.auto_sms_enabled ??
              shop.autoSmsEnabled ??
              shop.shopSettings?.auto_sms_enabled ??
              shop.shopSettings?.autoSmsEnabled
          );
          const nextVal = enabled !== undefined ? enabled : !currentVal;
          return {
            ...shop,
            auto_sms_enabled: nextVal,
            autoSmsEnabled: nextVal,
            shopSettings: {
              ...shop.shopSettings,
              auto_sms_enabled: nextVal,
              autoSmsEnabled: nextVal,
            },
            updatedAt: Date.now(),
            isFallback: false,
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN: Update Specific Shop's VatanSMS WhatsApp Reminder Config (whatsapp_enabled & whatsapp_reg_id)
  const updateShopWhatsAppConfig = useCallback(
    (
      slug: string,
      config: {
        whatsapp_enabled?: boolean;
        whatsappEnabled?: boolean;
        whatsapp_reg_id?: string | null;
        whatsappInstanceName?: string;
        whatsappPhone?: string;
        reminderMinutes?: number;
        reminderTemplate?: string;
      },
      options?: { skipCloudSync?: boolean }
    ) => {
      const targetNorm = slugifyShopName(slug) || slug.trim().toLowerCase();
      if (options?.skipCloudSync) {
        isApplyingRemoteRef.current = true;
      }
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (
            (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) !==
            targetNorm
          ) {
            return shop;
          }
          const currentEnabled = Boolean(
            shop.whatsappEnabled ??
              shop.whatsapp_enabled ??
              shop.shopSettings?.whatsappEnabled ??
              shop.shopSettings?.whatsapp_enabled ??
              false
          );
          const currentRegId =
            shop.whatsapp_reg_id ??
            shop.whatsappRegId ??
            shop.shopSettings?.whatsapp_reg_id ??
            shop.shopSettings?.whatsappRegId ??
            null;
          const currentInstanceName =
            shop.whatsappInstanceName ??
            shop.shopSettings?.whatsappInstanceName;
          const currentWaPhone =
            shop.whatsappPhone ?? shop.shopSettings?.whatsappPhone;
          const currentReminderMinutes =
            shop.reminderMinutes ?? shop.shopSettings?.reminderMinutes;
          const currentReminderTemplate =
            shop.reminderTemplate ?? shop.shopSettings?.reminderTemplate;

          const nextEnabled =
            config.whatsappEnabled !== undefined
              ? Boolean(config.whatsappEnabled)
              : config.whatsapp_enabled !== undefined
              ? Boolean(config.whatsapp_enabled)
              : currentEnabled;

          const nextRegId =
            config.whatsapp_reg_id !== undefined
              ? config.whatsapp_reg_id && config.whatsapp_reg_id.trim() !== ""
                ? config.whatsapp_reg_id.trim()
                : null
              : currentRegId;

          const nextInstanceName =
            config.whatsappInstanceName !== undefined
              ? config.whatsappInstanceName
              : currentInstanceName;

          const nextWaPhone =
            config.whatsappPhone !== undefined
              ? config.whatsappPhone
              : currentWaPhone;

          const nextReminderMinutes =
            config.reminderMinutes !== undefined
              ? Math.max(0, Number(config.reminderMinutes) || 0)
              : currentReminderMinutes;

          const nextReminderTemplate =
            config.reminderTemplate !== undefined
              ? config.reminderTemplate
              : currentReminderTemplate;

          return {
            ...shop,
            whatsapp_enabled: nextEnabled,
            whatsappEnabled: nextEnabled,
            whatsapp_reg_id: nextRegId,
            whatsappRegId: nextRegId,
            ...(nextInstanceName !== undefined
              ? { whatsappInstanceName: nextInstanceName }
              : {}),
            ...(nextWaPhone !== undefined
              ? { whatsappPhone: nextWaPhone }
              : {}),
            ...(nextReminderMinutes !== undefined
              ? { reminderMinutes: nextReminderMinutes }
              : {}),
            ...(nextReminderTemplate !== undefined
              ? { reminderTemplate: nextReminderTemplate }
              : {}),
            shopSettings: {
              ...shop.shopSettings,
              whatsapp_enabled: nextEnabled,
              whatsappEnabled: nextEnabled,
              whatsapp_reg_id: nextRegId,
              whatsappRegId: nextRegId,
              ...(nextInstanceName !== undefined
                ? { whatsappInstanceName: nextInstanceName }
                : {}),
              ...(nextWaPhone !== undefined
                ? { whatsappPhone: nextWaPhone }
                : {}),
              ...(nextReminderMinutes !== undefined
                ? { reminderMinutes: nextReminderMinutes }
                : {}),
              ...(nextReminderTemplate !== undefined
                ? { reminderTemplate: nextReminderTemplate }
                : {}),
            },
            updatedAt: Date.now(),
            isFallback: false,
          };
        });
        shopsRef.current = nextShops;
        if (!options?.skipCloudSync) {
          void syncDirectlyToCloud(nextShops);
        }
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN: Update Specific Shop's PIN
  const updateShopPinBySlug = useCallback(
    (slug: string, newPin: string) => {
      const cleaned = newPin.trim();
      if (!cleaned) return;
      setShops((prevShops) => {
        const targetNorm = slugifyShopName(slug) || slug.trim().toLowerCase();
        const nextShops = prevShops.map((s) =>
          (slugifyShopName(s.slug) || s.slug.toLowerCase()) === targetNorm
            ? { ...s, adminPin: cleaned, updatedAt: Date.now(), isFallback: false }
            : s
        );

        void syncDirectlyToCloud(nextShops);

        try {
          const target = slug.trim().toLowerCase();
          localStorage.removeItem(`vip_barber_admin_unlocked_${target}`);
          sessionStorage.removeItem(`vip_barber_admin_unlocked_${target}`);
          const savedSessionRaw = localStorage.getItem(
            "vip_barber_persistent_admin_session_v1"
          );
          if (savedSessionRaw) {
            const parsed = JSON.parse(savedSessionRaw);
            if (parsed?.shopSlug?.toLowerCase() === target) {
              localStorage.removeItem("vip_barber_persistent_admin_session_v1");
            }
          }
        } catch {
          // ignore
        }

        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN & SHOP ADMIN: Update specific barber's WhatsApp instance name
  const updateShopBarberWhatsApp = useCallback(
    (
      slug: string,
      barberId: string,
      whatsappInstance?: string,
      options?: { skipCloudSync?: boolean }
    ) => {
      const targetNorm = slugifyShopName(slug) || slug.trim().toLowerCase();
      const cleaned = (whatsappInstance || "").trim() || undefined;
      if (options?.skipCloudSync) {
        isApplyingRemoteRef.current = true;
      }
      setShops((prevShops) => {
        const nextShops = prevShops.map((s) => {
          if ((slugifyShopName(s.slug) || s.slug.toLowerCase()) !== targetNorm) {
            return s;
          }
          return {
            ...s,
            barbers: (s.barbers || []).map((b) =>
              b.id === barberId ? { ...b, whatsappInstance: cleaned } : b
            ),
            updatedAt: Date.now(),
          };
        });
        if (!options?.skipCloudSync) {
          void syncDirectlyToCloud(nextShops);
        }
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN & SHOP ADMIN: Update Shop Details (Name, Phone, District, Fee, Subtitle)
  const updateShopDetails = useCallback(
    (slug: string, details: UpdateShopDetailsInput) => {
      const targetSlug = slug.trim().toLowerCase();
      if (!targetSlug) return;

      setShops((prevShops) => {
        const nextShops = prevShops.map((s) => {
          if (s.slug.toLowerCase() !== targetSlug) return s;
          return {
            ...s,
            name:
              details.name !== undefined && details.name.trim()
                ? details.name.trim()
                : s.name,
            phone:
              details.phone !== undefined && details.phone.trim()
                ? details.phone.trim()
                : s.phone,
            district:
              details.district !== undefined && details.district.trim()
                ? details.district.trim()
                : s.district,
            monthlyFee:
              details.monthlyFee !== undefined
                ? Math.max(0, Number(details.monthlyFee) || 0)
                : s.monthlyFee,
            subtitle:
              details.subtitle !== undefined
                ? details.subtitle.trim()
                : s.subtitle,
            iban:
              details.iban !== undefined
                ? details.iban.trim()
                : s.iban,
            depositAmount:
              details.depositAmount !== undefined
                ? Math.max(0, Number(details.depositAmount) || 0)
                : s.depositAmount,
            logo_url:
              details.logo_url !== undefined
                ? details.logo_url.trim() || undefined
                : s.logo_url,
            ...(details.reminderMinutes !== undefined
              ? { reminderMinutes: Math.max(0, Number(details.reminderMinutes) || 0) }
              : {}),
            ...(details.reminderTemplate !== undefined
              ? { reminderTemplate: details.reminderTemplate }
              : {}),
            ...(details.barberWhatsAppInstances
              ? {
                  barbers: (s.barbers || []).map((b) => {
                    if (
                      b.isAnyOption ||
                      !Object.prototype.hasOwnProperty.call(
                        details.barberWhatsAppInstances,
                        b.id
                      )
                    ) {
                      return b;
                    }
                    const nextInst = (
                      details.barberWhatsAppInstances?.[b.id] || ""
                    ).trim();
                    return {
                      ...b,
                      whatsappInstance: nextInst || undefined,
                    };
                  }),
                }
              : {}),
            shopSettings: {
              ...s.shopSettings,
              ...(details.reminderMinutes !== undefined
                ? { reminderMinutes: Math.max(0, Number(details.reminderMinutes) || 0) }
                : {}),
              ...(details.reminderTemplate !== undefined
                ? { reminderTemplate: details.reminderTemplate }
                : {}),
            },
            updatedAt: Date.now(),
          };
        });

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [syncDirectlyToCloud]
  );

  // SUPER ADMIN: Permanently delete a shop (and all of its data) from global_state
  const deleteShop = useCallback(
    (slug: string) => {
      const target = slug.trim().toLowerCase();
      if (!target) return;

      recordDeletedShopSlug(target);

      setShops((prevShops) => {
        const nextShops = prevShops.filter(
          (s) => s.slug.toLowerCase() !== target
        );

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });

      // Silinen dükkanın açık admin oturumunu kapat
      try {
        localStorage.removeItem(`vip_barber_admin_unlocked_${target}`);
        sessionStorage.removeItem(`vip_barber_admin_unlocked_${target}`);
        const savedSessionRaw = localStorage.getItem(
          "vip_barber_persistent_admin_session_v1"
        );
        if (savedSessionRaw) {
          const parsed = JSON.parse(savedSessionRaw);
          if (parsed?.shopSlug?.toLowerCase() === target) {
            localStorage.removeItem("vip_barber_persistent_admin_session_v1");
          }
        }
      } catch {
        // ignore
      }
    },
    [syncDirectlyToCloud]
  );

  // SHOP ADMIN: Update Current Shop's Deposit Policy & Amount
  const updateCurrentShopDepositPolicy = useCallback(
    (policy: DepositPolicyType, amount: number) => {
      updateCurrentShop((shop) => ({
        ...shop,
        depositPolicy: policy,
        depositAmount: Math.max(0, Number(amount) || 100),
      }));
    },
    [updateCurrentShop]
  );

  // SHOP ADMIN: Update Current Shop's 4-Digit PIN
  const updateCurrentShopPin = useCallback(
    (newPin: string) => {
      const cleaned = newPin.trim();
      if (!cleaned) return;
      updateCurrentShop((shop) => ({
        ...shop,
        adminPin: cleaned,
      }));
    },
    [updateCurrentShop]
  );

  // SUPER ADMIN: Update Master PIN
  const updateMasterPin = useCallback((newPin: string) => {
    const cleaned = newPin.trim();
    if (!cleaned) return;
    setMasterPinState(cleaned);
  }, []);

  // GLOBAL BLACKLIST CHECK (Ortak Kara Liste Ağı)
  const isPhoneBlacklisted = useCallback(
    (phone: string): BlacklistEntry | undefined => {
      if (!hasValidCustomerPhone(phone)) return undefined;
      const clean = normalizePhone(phone);
      if (!clean || clean.length < 10) return undefined;

      // GÜVENLİK KİLİDİ: Dükkanın kendi numarası ASLA kara listeli sayılamaz!
      const cleanShopPhone = normalizePhone(currentShop.phone);
      if (cleanShopPhone && clean === cleanShopPhone) return undefined;

      return globalBlacklist.find((entry) => normalizePhone(entry.phone) === clean);
    },
    [globalBlacklist, currentShop.phone]
  );

  // Custom Per-Barber Price Resolver
  const getServicePriceForBarber = useCallback(
    (service: Service, barber?: Barber | null): number => {
      if (barber?.customPrices) {
        const customPrice = barber.customPrices[service.id];
        if (
          typeof customPrice === "number" &&
          !Number.isNaN(customPrice) &&
          customPrice > 0
        ) {
          return customPrice;
        }
      }
      return typeof service.price === "number" &&
        !Number.isNaN(service.price) &&
        service.price > 0
        ? service.price
        : 0;
    },
    []
  );

  // Dynamic Slot Generator for Current Shop (Koltuk / Personel Bazlı & Kesin YYYY-MM-DD Tarih Eşleştirmeli)
  const getSlotsForDay = useCallback(
    (dayId: string, barberId?: string): TimeSlot[] => {
      const { shopSettings, appointments, barbers } = currentShop;
      const realBarbers = barbers.filter((b) => !b.isAnyOption);
      const targetBarber =
        barberId && barberId !== "any"
          ? barbers.find((b) => b.id === barberId) || null
          : null;
      const resolvedHours = resolveBarberWorkingHours(targetBarber, shopSettings);
      // KESİN ÇÖZÜM: Seçili tarihi YYYY-MM-DD formatında birebir eşleştir
      const selectedDate = toStrictIsoDate(dayId);
      const startMins = timeToMinutes(resolvedHours.openTime);
      const endMins = parseCloseTimeToMinutes(
        resolvedHours.closeTime,
        resolvedHours.openTime
      );
      const interval = Math.max(15, resolvedHours.slotInterval || 30);

      const slots: TimeSlot[] = [];

      // SADECE seçili tarihe (appointment_date === selectedDate) ait aktif randevu ve mola bloklarını filtrele!
      // Başka günün randevusu veya molası asla diğer günlerde görünmez.
      const dayAppointments = appointments
        .filter((a) => {
          const appointmentDate = getAppointmentIsoDate(a);
          return (
            appointmentDate === selectedDate &&
            a.status !== "cancelled" &&
            a.status !== "no_show"
          );
        })
        .map((a) => {
          const startM = timeToMinutes(a.appointment_time || a.time);
          const duration = Number(a.totalDuration) || 30;
          const slotCount = Math.ceil(duration / 30);
          const rawEndM =
            a.endTime && !String(a.endTime).includes("NaN")
              ? parseCloseTimeToMinutes(a.endTime, a.appointment_time || a.time)
              : startM + duration;
          const endM = Math.max(
            Number.isFinite(rawEndM) && rawEndM > startM ? rawEndM : startM + duration,
            startM + slotCount * 30
          );
          return { ...a, startM, endM };
        });

      for (let m = startMins; m + interval <= endMins; m += interval) {
        const timeLabel = minutesToTime(m);

        // 1. Seçili güne (selectedDate) ait bloke edilmiş saat aralığı veya öğle molası kontrolü
        const shopBlock = dayAppointments.find((a) => {
          if (!a.isBlockedSlot) return false;
          // Eğer blokaj belirli bir ustaya özel ise ve başka bir usta sorgulanıyorsa bloke etmez
          if (
            barberId &&
            barberId !== "any" &&
            a.barberId &&
            a.barberId !== "all" &&
            a.barberId !== barberId
          ) {
            return false;
          }
          return m < a.endM && m + interval > a.startM;
        });

        if (shopBlock) {
          const isBreakBlock =
            shopBlock.blockReason?.toLowerCase().includes("mola") ||
            shopBlock.blockReason?.toLowerCase().includes("öğle") ||
            shopBlock.blockReason?.toLowerCase().includes("yemek") ||
            shopBlock.customerName?.toLowerCase().includes("mola");

          slots.push({
            time: timeLabel,
            available: false,
            state: isBreakBlock ? "break" : "booked",
            bookedBy: shopBlock.customerName || "Kapalı / Mola",
          });
          continue;
        }

        // 2. Personel / Koltuk Bazlı Doluluk Kontrolü (Sadece selectedDate === appointment_date için)
        if (barberId && barberId !== "any") {
          const targetBarberLowerName = (targetBarber?.name || "")
            .trim()
            .toLowerCase();
          const activeApt = dayAppointments.find((a) => {
            if (a.isBlockedSlot) return false;
            const matchBarber =
              a.barberId === barberId ||
              (!a.barberId &&
                Boolean(targetBarberLowerName) &&
                Boolean(a.barberName) &&
                a.barberName.toLowerCase().includes(targetBarberLowerName));
            if (!matchBarber) return false;
            return m < a.endM && m + interval > a.startM;
          });

          if (activeApt) {
            slots.push({
              time: timeLabel,
              available: false,
              state: "booked",
              bookedBy: `${activeApt.customerName} (${activeApt.barberName})`,
            });
          } else {
            slots.push({
              time: timeLabel,
              available: true,
              state: "available",
            });
          }
        } else {
          // "Fark Etmez / Tümü":
          // Bir saat sadece salondaki TÜM ustalar o gün o saatte meşgulse dolu sayılır; en az 1 usta boşsa saat boştur!
          const bookedBarberIds = new Set(
            dayAppointments
              .filter((a) => {
                if (a.isBlockedSlot) return false;
                return m < a.endM && m + interval > a.startM;
              })
              .map((a) => a.barberId)
          );

          const allBarbersBooked =
            realBarbers.length > 0 &&
            realBarbers.every((b) => bookedBarberIds.has(b.id));

          if (allBarbersBooked) {
            slots.push({
              time: timeLabel,
              available: false,
              state: "booked",
              bookedBy: "Tüm Koltuklar Dolu",
            });
          } else {
            slots.push({
              time: timeLabel,
              available: true,
              state: "available",
            });
          }
        }
      }

      return slots;
    },
    [currentShop]
  );

  // Add Appointment to Current Shop
  const addAppointment = useCallback(
    (newAptData: Omit<Appointment, "id" | "appointmentCode">): Appointment => {
      const mutationTs = Date.now();
      const selectedDate = toStrictIsoDate(
        newAptData.appointment_date || newAptData.date || newAptData.dayId
      );
      const resolvedDay = resolveDayMetadata(selectedDate);
      const cleanedCustomerPhone = stripInvisiblePhoneChars(
        newAptData.customerPhone
      );
      const isOnlineCustomerBooking =
        !newAptData.isBlockedSlot && newAptData.bookingSource !== "phone";
      const isBlacklisted = Boolean(isPhoneBlacklisted(cleanedCustomerPhone));

      // KESİN GÜVENLİK KİLİDİ: Sadece ONLINE müşteri kendi kendine randevu alırken kara listedeyse "pending" olur;
      // berber kendi yönetim panelinden (bookingSource: "phone") manuel ekliyorsa ASLA "pending"e düşürülmez!
      const safeStatus: AppointmentStatus =
        isBlacklisted && isOnlineCustomerBooking ? "pending" : newAptData.status;
      const vCode =
        newAptData.verificationCode ||
        (safeStatus === "pending" ? generateVerificationCode() : undefined);
      const safeDuration = Number(newAptData.totalDuration) || 30;
      const startMinutes = timeToMinutes(newAptData.time);
      const safeEndTime =
        newAptData.endTime && !String(newAptData.endTime).includes("NaN")
          ? newAptData.endTime
          : minutesToTime(startMinutes + safeDuration);
      const uniqueSuffix = Math.random().toString(36).slice(2, 6);
      const newApt: Appointment = {
        ...newAptData,
        customerPhone: cleanedCustomerPhone,
        totalDuration: safeDuration,
        endTime: safeEndTime,
        status: safeStatus,
        requiresDeposit:
          (isBlacklisted && isOnlineCustomerBooking) ||
          newAptData.requiresDeposit,
        isBlacklisted: isBlacklisted || newAptData.isBlacklisted,
        dayId: selectedDate,
        date: selectedDate,
        appointment_date: selectedDate,
        appointment_time: newAptData.time,
        dateLabel: resolvedDay.chipLabel,
        id: `apt-${mutationTs}-${uniqueSuffix}`,
        appointmentCode: generateAppointmentCode(currentShop.slug),
        verificationCode: vCode,
        cancel_token:
          newAptData.cancel_token ||
          (!newAptData.isBlockedSlot ? generateCancelToken(12) : undefined),
        createdAtMs: mutationTs,
        updatedAt: mutationTs,
      };

      const servicesSummary = newApt.services.map((s) => s.name).join(" + ");

      const now = new Date(mutationTs);
      const timeStampStr = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;

      const targetShopNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      const createdAlert: AdminAlert | null = isOnlineCustomerBooking
        ? {
            id: `alert-booking-${newApt.id}`,
            title:
              newApt.status === "pending"
                ? `🔔 YENİ RANDEVU (${vCode || "Onay Bekliyor"}): ${newApt.customerName} - ${newApt.time}`
                : `🔔 YENİ RANDEVU GELDİ: ${newApt.customerName} - ${newApt.time}`,
            message: `${newApt.dateLabel} saat ${newApt.time} • ${servicesSummary}${
              Number(newApt.totalPrice) > 0 ? ` (${newApt.totalPrice} TL)` : ""
            } • Tel: ${newApt.customerPhone}`,
            timestamp: timeStampStr,
            type: "new_booking" as const,
            read: false,
            appointmentId: newApt.id,
            customerName: newApt.customerName,
            customerPhone: newApt.customerPhone,
            time: newApt.time,
            dateLabel: newApt.dateLabel,
            servicesSummary,
          }
        : null;

      // Arka plan polling / Realtime yarışına karşı yeni randevuyu henüz buluta yazılmadan önce koruma kilidine al
      registerPendingAppointmentMutation(currentShop.slug, newApt);

      // En güncel shopsRef.current üzerinden hesapla (React batching içinde eski closure okumamak için)
      const baseShops = shopsRef.current;
      const nextShops = baseShops.map((shop) => {
        const shopNorm = slugifyShopName(shop.slug) || shop.slug.toLowerCase();
        if (shopNorm !== targetShopNorm) return shop;

        const newBookingAlerts = createdAlert
          ? [createdAlert, ...shop.adminAlerts]
          : shop.adminAlerts;

        return {
          ...shop,
          appointments: mergeAppointmentsLists(
            [newApt],
            shop.appointments
          ).sort((a, b) => {
            const dateA = getAppointmentIsoDate(a);
            const dateB = getAppointmentIsoDate(b);
            if (dateA !== dateB) return dateA.localeCompare(dateB);
            return timeToMinutes(a.time) - timeToMinutes(b.time);
          }),
          adminAlerts: newBookingAlerts,
          stats: newApt.depositAmount
            ? {
                ...shop.stats,
                savedRevenue: shop.stats.savedRevenue + newApt.totalPrice,
                preventedNoShows: shop.stats.preventedNoShows + 1,
              }
            : shop.stats,
          updatedAt: mutationTs,
          isFallback: false,
        };
      });

      shopsRef.current = nextShops;
      setShops(nextShops);
      void syncDirectlyToCloud(nextShops);

      // iOS Safari'de berber/müşteri kayıttan hemen sonra ekranı kilitlese bile kaydın sunucuya ulaşmasını garanti et
      if (typeof window !== "undefined") {
        void fetch("/api/appointments/upsert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            shopSlug: currentShop.slug,
            appointment: newApt,
            alert: createdAlert,
            depositStatDelta: newApt.depositAmount
              ? { savedRevenue: newApt.totalPrice, preventedNoShows: 1 }
              : null,
          }),
        }).catch(() => {
          // Çevrimdışıysa istemci kuyruğu ve localStorage devrede kalır
        });
      }

      // Otomatik Müşteri Kaydı (UPSERT — hem manuel hem online randevular için arka planda çalışır)
      if (!newApt.isBlockedSlot && hasValidCustomerPhone(newApt.customerPhone)) {
        void upsertCustomerForShop({
          shopId: currentShop.slug,
          name: newApt.customerName,
          phone: newApt.customerPhone,
          lastVisitAt: buildVisitTimestamp(selectedDate, newApt.time),
        });
      }

      if (isOnlineCustomerBooking) {
        const assignedBarber = currentShop.barbers.find(
          (b) => b.id === newApt.barberId
        );
        const targetBarberPhone =
          assignedBarber?.phone && assignedBarber.phone.trim() !== ""
            ? assignedBarber.phone.trim()
            : currentShop.phone;

        void triggerAutomaticBookingNotification({
          appointmentId: newApt.id,
          appointmentCode: newApt.appointmentCode,
          shopSlug: currentShop.slug,
          shopName: currentShop.name,
          shopPhone: targetBarberPhone,
          customerName: newApt.customerName,
          customerPhone: newApt.customerPhone,
          barberId: newApt.barberId,
          barberName: newApt.barberName,
          dateLabel: newApt.dateLabel,
          time: newApt.time,
          servicesSummary,
          totalPrice: newApt.totalPrice,
          createdAtIso: now.toISOString(),
        });
      }

      return newApt;
    },
    [
      currentShop.slug,
      currentShop.name,
      currentShop.phone,
      currentShop.barbers,
      isPhoneBlacklisted,
      registerPendingAppointmentMutation,
      syncDirectlyToCloud,
    ]
  );

  // Add Blocked Time Range (Özel Durum / Saati Kapat)
  const addBlockedTimeRange = useCallback(
    (input: BlockedTimeRangeInput): Appointment => {
      const nowTs = Date.now();
      const selectedDate = toStrictIsoDate(input.dayId);
      const resolvedDay = resolveDayMetadata(selectedDate);
      const startM = timeToMinutes(input.startTime);
      const rawEndM = timeToMinutes(input.endTime);
      const finalEndM = rawEndM > startM ? rawEndM : startM + 30;
      const finalEndTime = minutesToTime(finalEndM);
      const durationMins = finalEndM - startM;
      const uniqueSuffix = Math.random().toString(36).slice(2, 6);

      const blockedApt: Appointment = {
        id: `blk-${nowTs}-${uniqueSuffix}`,
        appointmentCode: `#KILIT-${Math.floor(100 + Math.random() * 900)}`,
        dayId: selectedDate,
        date: selectedDate,
        appointment_date: selectedDate,
        appointment_time: input.startTime,
        dateLabel: input.dateLabel || resolvedDay.chipLabel,
        time: input.startTime,
        endTime: finalEndTime,
        customerName: `Saat Kapatıldı: ${input.reason}`,
        customerPhone: "",
        barberId: input.barberId,
        barberName: input.barberName,
        chairLabel: input.chairLabel,
        services: [
          {
            name: `Özel Durum: ${input.reason}`,
            price: 0,
            duration: durationMins,
          },
        ],
        totalPrice: 0,
        totalDuration: durationMins,
        trustBadge: "trusted",
        trustDetail: `Berber Tarafından Kapatıldı (${input.startTime} - ${finalEndTime})`,
        status: "upcoming",
        reminderSent: true,
        bookingSource: "blocked",
        isBlockedSlot: true,
        blockReason: input.reason,
        createdAtMs: nowTs,
        updatedAt: nowTs,
      };

      registerPendingAppointmentMutation(currentShop.slug, blockedApt);

      updateCurrentShop((shop) => ({
        ...shop,
        appointments: mergeAppointmentsLists(
          [blockedApt],
          shop.appointments
        ).sort((a, b) => a.time.localeCompare(b.time)),
        updatedAt: nowTs,
        isFallback: false,
      }));

      if (typeof window !== "undefined") {
        void fetch("/api/appointments/upsert", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            shopSlug: currentShop.slug,
            appointment: blockedApt,
          }),
        }).catch(() => {});
      }

      return blockedApt;
    },
    [
      currentShop.slug,
      registerPendingAppointmentMutation,
      updateCurrentShop,
    ]
  );

  // Ortak Yardımcı: Randevu veya kilitli saati ÖNCE Supabase bulutundan sıralı CAS kuyruğuyla kalıcı olarak siler,
  // hata olursa gerçek hatayı döner ve veritabanından gerçekten silinmeden ekrandan kaldırmaz.
  const persistAppointmentDeletion = useCallback(
    async (
      id: string,
      options?: { withWaitlistAndAlert?: boolean }
    ): Promise<DeleteAppointmentResult> => {
      const targetSlugNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      const applyDeletionToShops = (
        sourceShops: TenantShop[]
      ): {
        nextShops: TenantShop[];
        removedIds: string[];
        cancelledApt?: Appointment;
        notifiedCount: number;
        alertText: string;
      } => {
        const removedIdsSet = new Set<string>([id]);
        let cancelledApt: Appointment | undefined;
        let notifiedCount = 0;
        let alertText = "";
        const nowTs = Date.now();

        const nextShops = sourceShops.map((shop) => {
          const shopNorm =
            slugifyShopName(shop.slug) || shop.slug.toLowerCase();
          const hasIdInShop = shop.appointments.some((a) => a.id === id);
          if (shopNorm !== targetSlugNorm && !hasIdInShop) {
            return shop;
          }

          const foundInShop = shop.appointments.find((a) => a.id === id);
          if (foundInShop && !cancelledApt) {
            cancelledApt = foundInShop;
          }
          const foundDate = foundInShop ? getAppointmentIsoDate(foundInShop) : "";
          const foundNormPhone = foundInShop
            ? normalizePhone(foundInShop.customerPhone)
            : "";

          const remainingAppointments = shop.appointments.filter((a) => {
            if (a.id === id) {
              removedIdsSet.add(a.id);
              return false;
            }
            if (
              foundInShop &&
              !foundInShop.isBlockedSlot &&
              !a.isBlockedSlot &&
              foundNormPhone.length >= 10 &&
              getAppointmentIsoDate(a) === foundDate &&
              a.time === foundInShop.time &&
              a.barberId === foundInShop.barberId &&
              normalizePhone(a.customerPhone) === foundNormPhone
            ) {
              removedIdsSet.add(a.id);
              return false;
            }
            return true;
          });

          const nextDeletedIds = mergeDeletedAppointmentIds(
            shop.deletedAppointmentIds,
            Array.from(removedIdsSet)
          );

          if (!options?.withWaitlistAndAlert) {
            return {
              ...shop,
              appointments: remainingAppointments,
              deletedAppointmentIds: nextDeletedIds,
              updatedAt: nowTs,
              isFallback: false,
            };
          }

          const matchingWaitlist = foundInShop
            ? shop.waitlist.filter(
                (w) =>
                  toStrictIsoDate(w.dayId) === foundDate &&
                  w.requestedTime === foundInShop.time
              )
            : [];
          const count = matchingWaitlist.length;
          if (foundInShop) {
            notifiedCount = count;
            alertText =
              count > 0
                ? `Saat ${foundInShop.time} randevusu (${foundInShop.customerName}) iptal edildi/silindi! Yedek listedeki ${count} kişiye otomatik WhatsApp bildirimi gönderildi.`
                : `Saat ${foundInShop.time} randevusu (${foundInShop.customerName}) silindi! Saat dilimi takvimde anında 'Boş / Alınabilir' duruma geçti.`;
          }

          return {
            ...shop,
            appointments: remainingAppointments,
            deletedAppointmentIds: nextDeletedIds,
            waitlist:
              count > 0 && foundInShop
                ? shop.waitlist.map((w) =>
                    toStrictIsoDate(w.dayId) === foundDate &&
                    w.requestedTime === foundInShop.time
                      ? { ...w, notified: true }
                      : w
                  )
                : shop.waitlist,
            stats:
              count > 0 && foundInShop
                ? {
                    ...shop.stats,
                    savedRevenue: shop.stats.savedRevenue + foundInShop.totalPrice,
                    waitlistFilled: shop.stats.waitlistFilled + 1,
                  }
                : shop.stats,
            adminAlerts: alertText
              ? [
                  {
                    id: `alert-${nowTs}`,
                    title: "Randevu Silindi & Saat Boşa Çıkarıldı",
                    message: alertText,
                    timestamp: "Az önce",
                    type: "cancellation_waitlist" as const,
                    read: false,
                  },
                  ...shop.adminAlerts,
                ]
              : shop.adminAlerts,
            updatedAt: nowTs,
            isFallback: false,
          };
        });

        return {
          nextShops,
          removedIds: Array.from(removedIdsSet),
          cancelledApt,
          notifiedCount,
          alertText,
        };
      };

      if (isSupabaseConfigured && supabase) {
        pendingDeletedIdsRef.current.add(id);
        return enqueueSerializedWrite(async () => {
          try {
            const savedPendingEntry =
              pendingAppointmentsRef.current.get(targetSlugNorm)?.get(id);
            pendingAppointmentsRef.current.get(targetSlugNorm)?.delete(id);

            const outcome = await atomicUpdateGlobalAppState<{
              nextShops: TenantShop[];
              removedIds: string[];
              cancelledApt?: Appointment;
              notifiedCount: number;
              alertText: string;
            }>((existingGlobal) => {
              const baseShops =
                Array.isArray(existingGlobal.shops) &&
                existingGlobal.shops.length > 0
                  ? applyPendingLocalGuards(
                      mergeShopsSafely(shopsRef.current, existingGlobal.shops)
                    )
                  : applyPendingLocalGuards(shopsRef.current);

              const delResult = applyDeletionToShops(baseShops);
              return {
                nextData: {
                  ...existingGlobal,
                  shops: delResult.nextShops,
                  globalBlacklist:
                    globalBlacklistRef.current ||
                    existingGlobal.globalBlacklist ||
                    [],
                  masterPin:
                    masterPinRef.current || existingGlobal.masterPin || "2006",
                  updatedByClientId: clientIdRef.current,
                },
                result: delResult,
              };
            });

            if (!outcome.ok) {
              pendingDeletedIdsRef.current.delete(id);
              if (savedPendingEntry) {
                let shopMap = pendingAppointmentsRef.current.get(targetSlugNorm);
                if (!shopMap) {
                  shopMap = new Map();
                  pendingAppointmentsRef.current.set(targetSlugNorm, shopMap);
                }
                shopMap.set(id, savedPendingEntry);
              }
              return {
                ok: false,
                error: `Veritabanından silinemedi: ${outcome.error || "Bilinmeyen hata"}`,
                notifiedCount: 0,
                alertText: "",
              };
            }

            if (outcome.writtenAt) {
              lastRemoteUpdatedAtRef.current = outcome.writtenAt;
            }

            const {
              nextShops,
              removedIds,
              cancelledApt,
              notifiedCount,
              alertText,
            } = outcome.result;

            for (const remId of removedIds) {
              pendingDeletedIdsRef.current.delete(remId);
              pendingAppointmentsRef.current.get(targetSlugNorm)?.delete(remId);
            }
            recordDeletedAppointmentIds(removedIds);
            lastLocalMutationAtRef.current = Date.now();
            isApplyingRemoteRef.current = true;
            shopsRef.current = nextShops;
            try {
              localStorage.setItem(
                STORAGE_KEYS.SHOPS,
                JSON.stringify(nextShops)
              );
            } catch {}
            setShops(nextShops);

            return {
              ok: true,
              cancelledApt,
              notifiedCount,
              alertText,
            };
          } catch (err) {
            pendingDeletedIdsRef.current.delete(id);
            const msg =
              (err as Error)?.message ||
              "Ağ bağlantısı hatası nedeniyle veritabanına ulaşılamadı.";
            console.error("[Supabase Delete Exception]:", err);
            return {
              ok: false,
              error: `Silme işlemi başarısız: ${msg}`,
              notifiedCount: 0,
              alertText: "",
            };
          }
        });
      }

      // Supabase yapılandırılmamışsa (yalnızca yerel mod)
      const { nextShops, removedIds, cancelledApt, notifiedCount, alertText } =
        applyDeletionToShops(shopsRef.current);
      recordDeletedAppointmentIds(removedIds);
      lastLocalMutationAtRef.current = Date.now();
      shopsRef.current = nextShops;
      try {
        localStorage.setItem(STORAGE_KEYS.SHOPS, JSON.stringify(nextShops));
      } catch {}
      setShops(nextShops);

      return {
        ok: true,
        cancelledApt,
        notifiedCount,
        alertText,
      };
    },
    [applyPendingLocalGuards, currentShop.slug, enqueueSerializedWrite]
  );

  // Remove / Unlock a Blocked Time Range or Appointment (Verified Cloud Delete)
  const removeAppointmentOrBlock = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      const res = await persistAppointmentDeletion(id, {
        withWaitlistAndAlert: false,
      });
      return { ok: res.ok, error: res.error };
    },
    [persistAppointmentDeletion]
  );

  // Update Staff / Chair assigned to an appointment
  const updateAppointmentBarber = useCallback(
    (
      appointmentId: string,
      barberId: string,
      barberName: string,
      chairLabel: string
    ) => {
      const nowTs = Date.now();
      const targetShopNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (
            (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) !==
            targetShopNorm
          ) {
            return shop;
          }
          return {
            ...shop,
            appointments: shop.appointments.map((a) => {
              if (a.id !== appointmentId) return a;
              const updated = {
                ...a,
                barberId,
                barberName,
                chairLabel,
                updatedAt: nowTs,
              };
              registerPendingAppointmentMutation(shop.slug, updated);
              return updated;
            }),
            updatedAt: nowTs,
            isFallback: false,
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, registerPendingAppointmentMutation, syncDirectlyToCloud]
  );

  // Update Customer Phone for an appointment (Scoped to Current Shop & Synced to Cloud)
  const updateAppointmentPhone = useCallback(
    (appointmentId: string, newPhone: string) => {
      const cleaned = stripInvisiblePhoneChars(newPhone);
      if (!cleaned) return;
      const nowTs = Date.now();

      const activeShopSnapshot = shopsRef.current.find(
        (s) => s.slug === currentShop.slug
      );
      const targetApt = activeShopSnapshot?.appointments.find(
        (a) => a.id === appointmentId
      );

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (shop.slug !== currentShop.slug) return shop;
          return {
            ...shop,
            appointments: shop.appointments.map((a) => {
              if (a.id !== appointmentId) return a;
              const updated = { ...a, customerPhone: cleaned, updatedAt: nowTs };
              registerPendingAppointmentMutation(shop.slug, updated);
              return updated;
            }),
            adminAlerts: shop.adminAlerts.map((alert) =>
              alert.appointmentId === appointmentId
                ? {
                    ...alert,
                    customerPhone: cleaned,
                    message: alert.message.replace(/Tel:\s*[^\s•]+/, `Tel: ${cleaned}`),
                  }
                : alert
            ),
            updatedAt: nowTs,
            isFallback: false,
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });

      if (targetApt && !targetApt.isBlockedSlot && hasValidCustomerPhone(cleaned)) {
        void upsertCustomerForShop({
          shopId: currentShop.slug,
          name: targetApt.customerName,
          phone: cleaned,
          lastVisitAt: buildVisitTimestamp(
            targetApt.appointment_date || targetApt.date || targetApt.dayId,
            targetApt.appointment_time || targetApt.time
          ),
        });
      }
    },
    [currentShop.slug, registerPendingAppointmentMutation, syncDirectlyToCloud]
  );

  // Add Waitlist Entry to Current Shop
  const addWaitlistEntry = useCallback(
    (
      newEntryData: Omit<WaitlistEntry, "id" | "createdAt" | "notified">
    ): WaitlistEntry => {
      const selectedDate = toStrictIsoDate(newEntryData.dayId);
      const created: WaitlistEntry = {
        ...newEntryData,
        dayId: selectedDate,
        id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        createdAt: "Az önce",
        notified: false,
      };
      updateCurrentShop((shop) => ({
        ...shop,
        waitlist: [created, ...shop.waitlist],
      }));
      return created;
    },
    [updateCurrentShop]
  );

  // Mark Appointment Completed in Current Shop
  const markAppointmentCompleted = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      updateCurrentShop((shop) => ({
        ...shop,
        appointments: shop.appointments.map((apt) => {
          if (apt.id !== id) return apt;
          const updated: Appointment = {
            ...apt,
            status: "completed",
            updatedAt: nowTs,
          };
          registerPendingAppointmentMutation(shop.slug, updated);
          return updated;
        }),
      }));
    },
    [registerPendingAppointmentMutation, updateCurrentShop]
  );

  // Revert Appointment to Confirmed / Waiting (Geri Bekleyene Al)
  const revertAppointmentToConfirmed = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      updateCurrentShop((shop) => ({
        ...shop,
        appointments: shop.appointments.map((apt) => {
          if (apt.id !== id) return apt;
          const updated: Appointment = {
            ...apt,
            status: "confirmed",
            updatedAt: nowTs,
          };
          registerPendingAppointmentMutation(shop.slug, updated);
          return updated;
        }),
      }));
    },
    [registerPendingAppointmentMutation, updateCurrentShop]
  );

  // Confirm Appointment (WhatsApp Onay Kodu Doğrulandı -> status: "confirmed")
  const confirmAppointment = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      updateCurrentShop((shop) => ({
        ...shop,
        appointments: shop.appointments.map((apt) => {
          if (apt.id !== id) return apt;
          const updated: Appointment = {
            ...apt,
            status: "confirmed",
            updatedAt: nowTs,
          };
          registerPendingAppointmentMutation(shop.slug, updated);
          return updated;
        }),
      }));
    },
    [registerPendingAppointmentMutation, updateCurrentShop]
  );

  // Check if a customer phone already has an active / pending appointment on target day
  const checkHasActiveAppointmentForDay = useCallback(
    (phone: string, dayId: string): Appointment | undefined => {
      const cleanPhone = normalizePhone(phone);
      const selectedDate = toStrictIsoDate(dayId);
      return currentShop.appointments.find((apt) => {
        if (apt.isBlockedSlot) return false;
        const sameDay = getAppointmentIsoDate(apt) === selectedDate;
        const samePhone = normalizePhone(apt.customerPhone) === cleanPhone;
        const isLive =
          apt.status === "pending" ||
          apt.status === "confirmed" ||
          apt.status === "upcoming";
        return sameDay && samePhone && isLive;
      });
    },
    [currentShop.appointments]
  );

  // Mark Appointment No-Show -> Adds to GLOBAL BLACKLIST NETWORK + Notifies Current Shop Waitlist
  const markAppointmentNoShow = useCallback(
    (
      id: string,
      customDeposit?: number
    ): { blacklistedPhone: string; notifiedWaitlist?: WaitlistEntry } => {
      const targetApt = currentShop.appointments.find((a) => a.id === id);
      let matchedWaitlist: WaitlistEntry | undefined;

      if (!targetApt) {
        return { blacklistedPhone: "" };
      }

      const cleanPhone = normalizePhone(targetApt.customerPhone);
      const cleanShopPhone = normalizePhone(currentShop.phone);
      const depositToApply = typeof customDeposit === "number" && customDeposit >= 0
        ? customDeposit
        : currentShop.depositAmount || 100;

      // KESİN GÜVENLİK KİLİDİ: Numara geçerli değilse veya dükkanın kendi numarasıysa ASLA kara listeye ekleme!
      const canAddToBlacklist =
        hasValidCustomerPhone(targetApt.customerPhone) &&
        cleanPhone.length >= 10 &&
        (!cleanShopPhone || cleanPhone !== cleanShopPhone);

      // 1. Add to Global Blacklist Network (Ortak Kara Liste Ağı) - Sadece geçerli müşteri numarası varsa!
      if (canAddToBlacklist) {
        setGlobalBlacklist((prev) => {
          const exists = prev.some((b) => normalizePhone(b.phone) === cleanPhone);
          const nextBl = exists
            ? prev.map((b) =>
                normalizePhone(b.phone) === cleanPhone
                  ? {
                      ...b,
                      missedDate: `${targetApt.dateLabel} - ${targetApt.time}`,
                      missedService: `${targetApt.services
                        .map((s) => s.name)
                        .join(" + ")}${
                        Number(targetApt.totalPrice) > 0
                          ? ` (${targetApt.totalPrice} TL)`
                          : ""
                      }`,
                      requiredDeposit: depositToApply,
                      reportedByShopSlug: currentShop.slug,
                      reportedByShopName: currentShop.name,
                    }
                  : b
              )
            : [
                {
                  phone: cleanPhone,
                  name: targetApt.customerName,
                  missedDate: `${targetApt.dateLabel} - ${targetApt.time}`,
                  missedService: `${targetApt.services
                    .map((s) => s.name)
                    .join(" + ")}${
                    Number(targetApt.totalPrice) > 0
                      ? ` (${targetApt.totalPrice} TL)`
                      : ""
                  }`,
                  requiredDeposit: depositToApply,
                  reportedByShopSlug: currentShop.slug,
                  reportedByShopName: currentShop.name,
                },
                ...prev,
              ];
          globalBlacklistRef.current = nextBl;
          return nextBl;
        });
      }

      const targetDate = getAppointmentIsoDate(targetApt);

      // 2. Update Current Shop's Appointment, Waitlist, Stats & Alerts
      const candidate =
        currentShop.waitlist.find(
          (w) =>
            !w.notified &&
            toStrictIsoDate(w.dayId) === targetDate &&
            w.requestedTime === targetApt.time
        ) ||
        currentShop.waitlist.find(
          (w) => !w.notified && toStrictIsoDate(w.dayId) === targetDate
        );

      if (candidate) {
        matchedWaitlist = { ...candidate, notified: true };
      }

      const nowTs = Date.now();
      updateCurrentShop((shop) => {
        const updatedWaitlist = candidate
          ? shop.waitlist.map((w) =>
              w.id === candidate.id ? { ...w, notified: true } : w
            )
          : shop.waitlist;

        const newAlerts = candidate
          ? [
              {
                id: `alert-${nowTs}`,
                title: "No-Show Sonrası Yedek Liste Devreye Girdi",
                message: `Saat ${targetApt.time} randevusu No-Show olarak işaretlendi ve Ortak Kara Liste Ağına eklendi! Yedek listedeki ${candidate.customerName} adlı müşteriye otomatik WhatsApp daveti gönderildi.`,
                timestamp: "Az önce",
                type: "noshow_waitlist" as const,
                read: false,
              },
              ...shop.adminAlerts,
            ]
          : shop.adminAlerts;

        return {
          ...shop,
          appointments: shop.appointments.map((apt) => {
            if (apt.id !== id) return apt;
            const updated: Appointment = {
              ...apt,
              status: "no_show",
              updatedAt: nowTs,
            };
            registerPendingAppointmentMutation(shop.slug, updated);
            return updated;
          }),
          waitlist: updatedWaitlist,
          adminAlerts: newAlerts,
          stats: {
            savedRevenue:
              shop.stats.savedRevenue + (candidate ? candidate.totalPrice : 0),
            waitlistFilled: shop.stats.waitlistFilled + (candidate ? 1 : 0),
            preventedNoShows: shop.stats.preventedNoShows + 1,
          },
        };
      });

      return {
        blacklistedPhone: cleanPhone,
        notifiedWaitlist: matchedWaitlist,
      };
    },
    [currentShop, registerPendingAppointmentMutation, updateCurrentShop]
  );

  // Remove Phone from Global Blacklist Network
  const removeFromBlacklist = useCallback(
    (phone: string) => {
      const cleanPhone = normalizePhone(phone);
      if (!cleanPhone) return;
      const nowTs = Date.now();

      let nextBlRef: BlacklistEntry[] | undefined;
      // 1. Remove from Global Blacklist
      setGlobalBlacklist((prev) => {
        const filtered = prev.filter(
          (entry) => normalizePhone(entry.phone) !== cleanPhone
        );
        nextBlRef = filtered;
        globalBlacklistRef.current = filtered;
        return filtered;
      });

      // 2. Revert appointments belonging to this customer marked as 'no_show'
      setShops((prevShops) => {
        const nextShops = prevShops.map((s) => ({
          ...s,
          appointments: s.appointments.map((apt) => {
            if (
              normalizePhone(apt.customerPhone) === cleanPhone &&
              apt.status === "no_show"
            ) {
              const reverted: Appointment = {
                ...apt,
                status: "upcoming",
                updatedAt: nowTs,
              };
              registerPendingAppointmentMutation(s.slug, reverted);
              return reverted;
            }
            return apt;
          }),
        }));
        void syncDirectlyToCloud(nextShops, nextBlRef);
        return nextShops;
      });
    },
    [registerPendingAppointmentMutation, syncDirectlyToCloud]
  );

  // Send WhatsApp Reminder
  const sendWhatsAppReminder = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      const now = new Date(nowTs);
      const timeString = `${String(now.getHours()).padStart(2, "0")}:${String(
        now.getMinutes()
      ).padStart(2, "0")}`;

      updateCurrentShop((shop) => ({
        ...shop,
        appointments: shop.appointments.map((apt) => {
          if (apt.id !== id) return apt;
          const updated: Appointment = {
            ...apt,
            reminderSent: true,
            reminderSentAt: timeString,
            updatedAt: nowTs,
          };
          registerPendingAppointmentMutation(shop.slug, updated);
          return updated;
        }),
      }));
    },
    [registerPendingAppointmentMutation, updateCurrentShop]
  );

  // Notify Waitlist Customer
  const notifyWaitlistCustomer = useCallback(
    (id: string) => {
      const target = currentShop.waitlist.find((w) => w.id === id);
      if (!target) return;

      updateCurrentShop((shop) => ({
        ...shop,
        waitlist: shop.waitlist.map((w) =>
          w.id === id ? { ...w, notified: true } : w
        ),
        stats: {
          ...shop.stats,
          savedRevenue: shop.stats.savedRevenue + target.totalPrice,
          waitlistFilled: shop.stats.waitlistFilled + 1,
        },
      }));
    },
    [currentShop.waitlist, updateCurrentShop]
  );

  // Customer Self-Service: Find Appointments in Current Shop
  const findCustomerAppointments = useCallback(
    (query: string): Appointment[] => {
      const trimmed = query.trim();
      if (!trimmed) return [];

      const upper = trimmed.toUpperCase();
      const digits = normalizePhone(trimmed);

      return currentShop.appointments.filter((apt) => {
        if (apt.status === "cancelled") return false;
        const codeMatch =
          apt.appointmentCode.toUpperCase() === upper ||
          apt.appointmentCode.replace("#", "").toUpperCase() === upper;
        const phoneMatch =
          digits.length >= 7 &&
          normalizePhone(apt.customerPhone).includes(digits);
        return codeMatch || phoneMatch;
      });
    },
    [currentShop.appointments]
  );

  // Customer Self-Service & Admin Delete: Cancel/Remove Appointment in Current Shop (Verified Cloud Delete)
  const cancelAppointmentByCustomer = useCallback(
    async (id: string): Promise<DeleteAppointmentResult> => {
      return persistAppointmentDeletion(id, {
        withWaitlistAndAlert: true,
      });
    },
    [persistAppointmentDeletion]
  );

  // Customer Self-Service: Reschedule Appointment in Current Shop
  const rescheduleAppointmentByCustomer = useCallback(
    (
      id: string,
      newDayId: string,
      newDateLabel: string,
      newTime: string
    ): Appointment | undefined => {
      const target = currentShop.appointments.find((a) => a.id === id);
      if (!target) return undefined;

      const nowTs = Date.now();
      const selectedDate = toStrictIsoDate(newDayId);
      const duration = Number(target.totalDuration) || 30;
      const newEndTime = minutesToTime(
        timeToMinutes(newTime) + duration
      );
      const updatedApt: Appointment = {
        ...target,
        totalDuration: duration,
        dayId: selectedDate,
        date: selectedDate,
        appointment_date: selectedDate,
        appointment_time: newTime,
        dateLabel: newDateLabel,
        time: newTime,
        endTime: newEndTime,
        updatedAt: nowTs,
      };

      registerPendingAppointmentMutation(currentShop.slug, updatedApt);

      updateCurrentShop((shop) => ({
        ...shop,
        appointments: shop.appointments
          .map((a) => (a.id === id ? updatedApt : a))
          .sort((a, b) => a.time.localeCompare(b.time)),
        adminAlerts: [
          {
            id: `alert-${nowTs}`,
            title: "Randevu Saati Değiştirildi",
            message: `${target.customerName} (${target.appointmentCode}) randevusunu ${target.time} saatinden ${newDateLabel} ${newTime} saatine taşıdı. Eski saat (${target.time}) boşa çıktı.`,
            timestamp: "Az önce",
            type: "reschedule",
            read: false,
          },
          ...shop.adminAlerts,
        ],
      }));

      return updatedApt;
    },
    [
      currentShop.appointments,
      currentShop.slug,
      registerPendingAppointmentMutation,
      updateCurrentShop,
    ]
  );

  // Berber Paneli: Erken Saate Alma & Eski Saati Anında Boşa Çıkarma (Çakışma / Çift Kayıt Engelli)
  const shiftAppointmentToEarlySlot = useCallback(
    (
      id: string,
      newTime: string,
      newDayId?: string,
      newDateLabel?: string
    ): Appointment | undefined => {
      let movedApt: Appointment | undefined;
      const nowTs = Date.now();

      updateCurrentShop((shop) => {
        const target = shop.appointments.find((a) => a.id === id);
        if (!target) return shop;

        const targetDayId = toStrictIsoDate(newDayId || getAppointmentIsoDate(target));
        const targetDateLabel = newDateLabel || target.dateLabel;
        const duration = Number(target.totalDuration) || 30;
        const newEndTime = minutesToTime(
          timeToMinutes(newTime) + duration
        );

        movedApt = {
          ...target,
          totalDuration: duration,
          dayId: targetDayId,
          date: targetDayId,
          appointment_date: targetDayId,
          appointment_time: newTime,
          dateLabel: targetDateLabel,
          time: newTime,
          endTime: newEndTime,
          canComeEarly: false, // Erken saate alındı
          status: target.status === "pending" ? "confirmed" : target.status,
          updatedAt: nowTs,
        };

        registerPendingAppointmentMutation(shop.slug, movedApt);

        // Eski saat anında boşa çıkarıldı çünkü hedef randevunun zamanı newTime oldu
        // Tek ve güncel randevu nesnesi listeye yerleştirilir
        return {
          ...shop,
          appointments: shop.appointments
            .map((a) => (a.id === id ? movedApt! : a))
            .sort((a, b) => a.time.localeCompare(b.time)),
        };
      });

      return movedApt;
    },
    [registerPendingAppointmentMutation, updateCurrentShop]
  );

  // BARBERS / CHAIRS CRUD (Scoped to Current Shop)
  const addBarber = useCallback(
    (barberData: Omit<Barber, "id">): Barber => {
      const nowTs = Date.now();
      const defaultWorkingHours = resolveBarberWorkingHours(
        null,
        currentShop.shopSettings
      );
      const defaultActiveDays = resolveBarberActiveDays(
        null,
        currentShop.shopSettings
      );
      const defaultServiceIds = (currentShop.services || []).map((s) => s.id);

      const created: Barber = {
        ...barberData,
        id: `barber-${nowTs}-${Math.random().toString(36).slice(2, 6)}`,
        customPrices: barberData.customPrices || {},
        workingHours:
          barberData.workingHours?.openTime && barberData.workingHours?.closeTime
            ? barberData.workingHours
            : defaultWorkingHours,
        activeDays:
          Array.isArray(barberData.activeDays) && barberData.activeDays.length > 0
            ? barberData.activeDays
            : defaultActiveDays,
        serviceIds:
          Array.isArray(barberData.serviceIds) && barberData.serviceIds.length > 0
            ? barberData.serviceIds
            : defaultServiceIds,
      };

      const targetShopNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) ===
          targetShopNorm
            ? {
                ...shop,
                barbers: [...shop.barbers, created],
                updatedAt: nowTs,
                isFallback: false,
              }
            : shop
        );

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });

      return created;
    },
    [
      currentShop.slug,
      currentShop.shopSettings,
      currentShop.services,
      syncDirectlyToCloud,
    ]
  );

  const updateBarber = useCallback(
    (id: string, updated: Partial<Barber>) => {
      const nowTs = Date.now();
      const targetShopNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) ===
          targetShopNorm
            ? {
                ...shop,
                barbers: shop.barbers.map((b) =>
                  b.id === id ? { ...b, ...updated } : b
                ),
                updatedAt: nowTs,
                isFallback: false,
              }
            : shop
        );

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const deleteBarber = useCallback(
    (id: string) => {
      const nowTs = Date.now();
      const targetShopNorm =
        slugifyShopName(currentShop.slug) || currentShop.slug.toLowerCase();

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          (slugifyShopName(shop.slug) || shop.slug.toLowerCase()) ===
          targetShopNorm
            ? {
                ...shop,
                barbers: shop.barbers.filter((b) => b.id !== id || b.isAnyOption),
                updatedAt: nowTs,
                isFallback: false,
              }
            : shop
        );

        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  // SERVICES CRUD (Scoped to Current Shop)
  const updateService = useCallback(
    (id: string, updated: Partial<Service>) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          shop.slug === currentShop.slug
            ? {
                ...shop,
                services: shop.services.map((s) =>
                  s.id === id ? { ...s, ...updated } : s
                ),
              }
            : shop
        );
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const addService = useCallback(
    (serviceData: Omit<Service, "id">): Service => {
      const normalizedNewName = serviceData.name
        .trim()
        .toLocaleLowerCase("tr-TR");
      let resultService: Service = {
        ...serviceData,
        id: `srv-${Date.now()}`,
      };

      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (shop.slug !== currentShop.slug) return shop;
          const existing = shop.services.find(
            (s) => s.name.trim().toLocaleLowerCase("tr-TR") === normalizedNewName
          );
          if (existing) {
            resultService = {
              ...existing,
              ...serviceData,
              id: existing.id,
            };
            return {
              ...shop,
              services: shop.services.map((s) =>
                s.id === existing.id ? resultService : s
              ),
            };
          }
          return {
            ...shop,
            services: [...shop.services, resultService],
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });

      return resultService;
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const deleteService = useCallback(
    (id: string) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          shop.slug === currentShop.slug
            ? {
                ...shop,
                services: shop.services.filter((s) => s.id !== id),
              }
            : shop
        );
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  // SHOP SCHEDULE SETTINGS (Scoped to Current Shop)
  const updateShopSettings = useCallback(
    (updated: Partial<ShopSettings>) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (shop.slug !== currentShop.slug) return shop;
          
          let nextAppointments = shop.appointments;
          // Eğer mola kapatılıyorsa, mükerrer veya hayalet mola kayıtlarını temizle
          if (updated.breakEnabled === false) {
            nextAppointments = nextAppointments.filter(
              (a) =>
                !(
                  a.isBlockedSlot &&
                  (a.blockReason?.toLowerCase().includes("mola") ||
                    a.blockReason?.toLowerCase().includes("öğle") ||
                    a.blockReason?.toLowerCase().includes("yemek"))
                )
            );
          }

          const nextAutoSms =
            updated.auto_sms_enabled !== undefined
              ? updated.auto_sms_enabled
              : updated.autoSmsEnabled !== undefined
              ? updated.autoSmsEnabled
              : shop.auto_sms_enabled ?? shop.autoSmsEnabled;

          const nextReminderMinutes =
            updated.reminderMinutes !== undefined
              ? Math.max(0, Number(updated.reminderMinutes) || 0)
              : shop.reminderMinutes ?? shop.shopSettings?.reminderMinutes;

          const nextReminderTemplate =
            updated.reminderTemplate !== undefined
              ? updated.reminderTemplate
              : shop.reminderTemplate ?? shop.shopSettings?.reminderTemplate;

          const nextBookingConfirmationTemplate =
            updated.bookingConfirmationTemplate !== undefined
              ? updated.bookingConfirmationTemplate
              : shop.bookingConfirmationTemplate ??
                shop.shopSettings?.bookingConfirmationTemplate;

          const nextShopSettings: ShopSettings = {
            ...shop.shopSettings,
            ...updated,
            auto_sms_enabled: nextAutoSms,
            autoSmsEnabled: nextAutoSms,
            ...(nextReminderMinutes !== undefined
              ? { reminderMinutes: nextReminderMinutes }
              : {}),
            ...(nextReminderTemplate !== undefined
              ? { reminderTemplate: nextReminderTemplate }
              : {}),
            ...(nextBookingConfirmationTemplate !== undefined
              ? {
                  bookingConfirmationTemplate:
                    nextBookingConfirmationTemplate,
                }
              : {}),
            breakEnabled: false,
          };

          const shouldSyncBarberHours =
            updated.openTime !== undefined ||
            updated.closeTime !== undefined ||
            updated.slotInterval !== undefined;

          const nextBarbers = shouldSyncBarberHours
            ? (shop.barbers || []).map((b) =>
                b.workingHours?.isCustom
                  ? b
                  : {
                      ...b,
                      workingHours: resolveBarberWorkingHours(
                        null,
                        nextShopSettings
                      ),
                    }
              )
            : shop.barbers;

          return {
            ...shop,
            auto_sms_enabled: nextAutoSms,
            autoSmsEnabled: nextAutoSms,
            ...(nextReminderMinutes !== undefined
              ? { reminderMinutes: nextReminderMinutes }
              : {}),
            ...(nextReminderTemplate !== undefined
              ? { reminderTemplate: nextReminderTemplate }
              : {}),
            ...(nextBookingConfirmationTemplate !== undefined
              ? {
                  bookingConfirmationTemplate: nextBookingConfirmationTemplate,
                }
              : {}),
            shopSettings: nextShopSettings,
            barbers: nextBarbers,
            appointments: nextAppointments,
            updatedAt: Date.now(),
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const toggleShopBreak = useCallback(
    (targetDayId?: string) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (shop.slug !== currentShop.slug) return shop;
          // KESİN ÇÖZÜM: Sadece seçili günün (YYYY-MM-DD) molasını aç/kapat! Diğer günleri ASLA etkileme.
          const selectedDate = toStrictIsoDate(
            targetDayId || getLiveDaysMetadata(1)[0].id
          );

          // Mola durumunu SADECE seçili tarihteki (appointment_date === selectedDate) kayıtlardan türet
          const hasBreakAlready = shop.appointments.some(
            (a) =>
              a.isBlockedSlot &&
              getAppointmentIsoDate(a) === selectedDate &&
              (a.blockReason?.toLowerCase().includes("mola") ||
                a.blockReason?.toLowerCase().includes("öğle") ||
                a.blockReason?.toLowerCase().includes("yemek") ||
                a.customerName?.toLowerCase().includes("mola"))
          );

          let nextAppointments = shop.appointments;
          let nextDeletedIds = shop.deletedAppointmentIds;

          if (hasBreakAlready) {
            // Mola varsa: Sadece seçili günün (selectedDate) mola kaydını sil ve silinen ID listesine ekle
            const removedBreakIds: string[] = [];
            nextAppointments = nextAppointments.filter((a) => {
              const isTargetBreak =
                a.isBlockedSlot &&
                getAppointmentIsoDate(a) === selectedDate &&
                (a.blockReason?.toLowerCase().includes("mola") ||
                  a.blockReason?.toLowerCase().includes("öğle") ||
                  a.blockReason?.toLowerCase().includes("yemek") ||
                  a.customerName?.toLowerCase().includes("mola"));
              if (isTargetBreak) {
                removedBreakIds.push(a.id);
                return false;
              }
              return true;
            });
            recordDeletedAppointmentIds(removedBreakIds);
            nextDeletedIds = mergeDeletedAppointmentIds(
              shop.deletedAppointmentIds,
              removedBreakIds
            );
          } else {
            // Mola yoksa: Sadece seçili güne (selectedDate) mola saatini ekle
            const resolvedDay = resolveDayMetadata(selectedDate);
            const bStart = shop.shopSettings.breakStart || "13:00";
            const bEnd = shop.shopSettings.breakEnd || "14:00";
            const breakBlock: Appointment = {
              id: `block-break-${selectedDate}-${Date.now()}`,
              appointmentCode: `#MOLA-${Date.now().toString().slice(-4)}`,
              dayId: selectedDate,
              date: selectedDate,
              appointment_date: selectedDate,
              appointment_time: bStart,
              dateLabel: resolvedDay.chipLabel,
              time: bStart,
              endTime: bEnd,
              customerName: "Öğle Molası",
              customerPhone: "",
              barberId: "all",
              barberName: "Tüm Salon",
              chairLabel: "Tüm Koltuklar",
              services: [],
              totalPrice: 0,
              totalDuration: 60,
              trustBadge: "trusted",
              trustDetail: "Salon Öğle Molası",
              status: "confirmed",
              reminderSent: false,
              isBlockedSlot: true,
              blockReason: "Yemek Molası",
            };
            nextAppointments = [...nextAppointments, breakBlock];
          }

          return {
            ...shop,
            shopSettings: {
              ...shop.shopSettings,
              breakEnabled: false,
            },
            appointments: nextAppointments,
            ...(nextDeletedIds && nextDeletedIds.length > 0
              ? { deletedAppointmentIds: nextDeletedIds }
              : {}),
          };
        });
        void syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const toggleClosedDay = useCallback(
    (dayOfWeek: number) => {
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) => {
          if (shop.slug !== currentShop.slug) return shop;
          const exists = shop.shopSettings.closedDays.includes(dayOfWeek);
          const nextShopSettings: ShopSettings = {
            ...shop.shopSettings,
            closedDays: exists
              ? shop.shopSettings.closedDays.filter((d) => d !== dayOfWeek)
              : [...shop.shopSettings.closedDays, dayOfWeek],
          };
          const nextActiveDays = getShopActiveDays(nextShopSettings);
          return {
            ...shop,
            shopSettings: nextShopSettings,
            barbers: (shop.barbers || []).map((b) =>
              b.hasCustomActiveDays ? b : { ...b, activeDays: nextActiveDays }
            ),
          };
        });
        syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  // ADMIN ALERTS (Scoped to Current Shop)
  const dismissAdminAlert = useCallback(
    (id: string) => {
      recordDismissedAlertId(id);
      setShops((prevShops) => {
        const nextShops = prevShops.map((shop) =>
          shop.slug === currentShop.slug
            ? {
                ...shop,
                adminAlerts: (shop.adminAlerts || []).filter((a) => a.id !== id),
              }
            : shop
        );
        syncDirectlyToCloud(nextShops);
        return nextShops;
      });
    },
    [currentShop.slug, syncDirectlyToCloud]
  );

  const clearAllAdminAlerts = useCallback(() => {
    (currentShop.adminAlerts || []).forEach((a) => recordDismissedAlertId(a.id));
    setShops((prevShops) => {
      const nextShops = prevShops.map((shop) =>
        shop.slug === currentShop.slug
          ? {
              ...shop,
              adminAlerts: [],
            }
          : shop
      );
      syncDirectlyToCloud(nextShops);
      return nextShops;
    });
  }, [currentShop.slug, currentShop.adminAlerts, syncDirectlyToCloud]);

  // RESET ALL DEMO DATA
  const resetDemoData = useCallback(() => {
    setShops(INITIAL_SHOPS);
    setGlobalBlacklist(INITIAL_GLOBAL_BLACKLIST);
    setMasterPinState("2006");
    try {
      localStorage.removeItem(STORAGE_KEYS.SHOPS);
      localStorage.removeItem(STORAGE_KEYS.GLOBAL_BLACKLIST);
      localStorage.removeItem(STORAGE_KEYS.MASTER_PIN);
    } catch {
      // ignore
    }
  }, []);

  return (
    <BarberContext.Provider
      value={{
        shops,
        currentShop,
        currentShopSlug: currentShop.slug,
        hasShopQueryParam,
        hydrated,
        setCurrentShopSlug,
        addShop,
        toggleShopSubscription,
        updateShopSubscription,
        toggleShopAutoSms,
        updateShopWhatsAppConfig,
        updateShopPinBySlug,
        updateShopBarberWhatsApp,
        updateShopDetails,
        deleteShop,
        currentShopExists,
        updateCurrentShopDepositPolicy,
        updateCurrentShopPin,
        masterPin,
        updateMasterPin,
        appointments: currentShop.appointments,
        waitlist: currentShop.waitlist,
        barbers: currentShop.barbers,
        services: currentShop.services,
        shopSettings: currentShop.shopSettings,
        adminAlerts: currentShop.adminAlerts,
        stats: currentShop.stats,
        blacklist: globalBlacklist,
        globalBlacklist,
        addAppointment,
        addBlockedTimeRange,
        removeAppointmentOrBlock,
        addWaitlistEntry,
        markAppointmentCompleted,
        revertAppointmentToConfirmed,
        confirmAppointment,
        checkHasActiveAppointmentForDay,
        markAppointmentNoShow,
        removeFromBlacklist,
        sendWhatsAppReminder,
        notifyWaitlistCustomer,
        isPhoneBlacklisted,
        findCustomerAppointments,
        cancelAppointmentByCustomer,
        rescheduleAppointmentByCustomer,
        shiftAppointmentToEarlySlot,
        addBarber,
        updateBarber,
        deleteBarber,
        updateAppointmentBarber,
        updateAppointmentPhone,
        getServicePriceForBarber,
        updateService,
        addService,
        deleteService,
        updateShopSettings,
        toggleShopBreak,
        toggleClosedDay,
        getSlotsForDay,
        dismissAdminAlert,
        clearAllAdminAlerts,
        resetDemoData,
        refreshFromCloud,
      }}
    >
      <Suspense fallback={null}>
        <ShopUrlQuerySync onSlugChange={handleUrlSlugChange} />
      </Suspense>
      {children}
    </BarberContext.Provider>
  );
}

export function useBarber() {
  const context = useContext(BarberContext);
  if (!context) {
    throw new Error("useBarber must be used within a BarberProvider");
  }
  return context;
}
