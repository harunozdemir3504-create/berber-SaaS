"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  TrendingUp,
  Users,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  MessageSquare,
  Clock,
  Scissors,
  Phone,
  BellRing,
  Plus,
  Check,
  Ban,
  Settings,
  Calendar as CalendarIcon,
  CalendarDays,
  Trash2,
  Edit3,
  Save,
  Coffee,
  CalendarOff,
  ExternalLink,
  X,
  UserPlus,
  Armchair,
  Share2,
  Lock,
  Unlock,
  QrCode,
  AlertTriangle,
  RotateCcw,
  LogOut,
  User,
  Volume2,
  Copy,
  MapPin,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowLeft,
  Menu,
  Search,
  UserCheck,
  Zap,
  Sun,
  Moon,
  Download,
  PhoneCall,
  MessageCircle,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import AdminNotificationsPopover from "@/components/AdminNotificationsPopover";
import AdminQuickCreateModal, {
  type QuickCreateMode,
} from "@/components/AdminQuickCreateModal";
import AdminHorizontalCalendar, {
  BARBER_PASTEL_THEMES,
} from "@/components/AdminHorizontalCalendar";
import CustomerAutocompleteFields from "@/components/CustomerAutocompleteFields";
import CustomersCrmPanel from "@/components/CustomersCrmPanel";
import {
  getShopCustomerCount,
  checkCustomerBlockedForShop,
} from "@/lib/customers";
import {
  useBarber,
  formatPhoneForWhatsApp,
  formatPhoneDisplay,
  buildWhatsAppUrl,
  hasValidCustomerPhone,
  stripInvisiblePhoneChars,
  minutesToTime,
  timeToMinutes,
  getShopBookingUrl,
  getShopDisplayUrl,
  SITE_DOMAIN,
  SITE_URL,
} from "@/context/BarberContext";
import AdminPinGate, { lockAdminSession } from "@/components/AdminPinGate";
import PwaInstallBanner from "@/components/PwaInstallBanner";
import TimelineAppointmentCard from "@/components/TimelineAppointmentCard";
import QrPosterModal from "@/components/QrPosterModal";
import ShopLogo from "@/components/ShopLogo";
import BarberWhatsAppConnectPanel from "@/components/BarberWhatsAppConnectPanel";
import {
  Appointment,
  Barber,
  DEFAULT_AUTO_REPLY_COOLDOWN_HOURS,
  DEFAULT_AUTO_REPLY_MAX_COUNT,
  DEFAULT_AUTO_REPLY_MESSAGE,
  DEFAULT_BOOKING_CONFIRMATION_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  getAppointmentIsoDate,
  getLiveDaysMetadata,
  getTurkeyNow,
  parseCloseTimeToMinutes,
  REMINDER_MINUTE_OPTIONS,
  resolveBarberActiveDays,
  resolveBarberServices,
  resolveBarberWorkingHours,
  resolveDayMetadata,
  resolveShopBookingConfirmationTemplate,
  resolveShopReminderMinutes,
  resolveShopReminderTemplate,
  Service,
  toStrictIsoDate,
  WEEKDAYS_TR,
} from "@/data/mockData";
import {
  NewBookingNotificationPayload,
  playNewBookingChime,
  requestBrowserNotificationPermission,
  sendBrowserNotification,
  subscribeToLiveBookingEvents,
} from "@/lib/notifications";

type BottomNavTab = "appointments" | "calendar" | "quick_add" | "other";
type AppointmentFilterTab = "active" | "early_backup" | "history";
type AdminDayViewMode = "today" | "tomorrow" | "calendar" | "all";
type OtherSubTab =
  | "hub"
  | "customers"
  | "blacklist"
  | "services"
  | "schedule"
  | "whatsapp"
  | "qr_link"
  | "barbers"
  | "stats_blacklist"
  | "shop_info"
  | "appearance_account";
type RevenuePeriodFilter = "today" | "week" | "month" | "all";

const QUICK_ADD_GUNLER = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const;

const TR_FULL_MONTHS = [
  "Ocak",
  "Şubat",
  "Mart",
  "Nisan",
  "Mayıs",
  "Haziran",
  "Temmuz",
  "Ağustos",
  "Eylül",
  "Ekim",
  "Kasım",
  "Aralık",
] as const;

function formatFullTurkishCalendarDate(isoDate?: string | null): string {
  const input = String(isoDate || "").trim();
  const match = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return input || "";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (Number.isNaN(dt.getTime())) return input;
  const monthName = TR_FULL_MONTHS[month - 1] || "";
  const dayName = QUICK_ADD_GUNLER[dt.getDay()] || "";
  return `${day} ${monthName} ${year} ${dayName}`.trim();
}

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const match = String(isoDate || "")
    .trim()
    .match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return isoDate;
  const dt = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]) + deltaDays
  );
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(dt.getDate()).padStart(2, "0")}`;
}

function formatQuickShortDateWithDay(isoDate?: string | null): string {
  const input = String(isoDate || "").trim();
  const match = input.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!match) return "Diğer Günler";
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const localDate = new Date(year, month - 1, day);
  if (
    Number.isNaN(localDate.getTime()) ||
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month - 1 ||
    localDate.getDate() !== day
  ) {
    return "Diğer Günler";
  }
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const gunAdi = QUICK_ADD_GUNLER[localDate.getDay()] || "";
  return `${dd}.${mm} ${gunAdi}`.trim();
}

export default function AdminDashboardPage() {
  const {
    currentShop,
    currentShopSlug,
    hydrated,
    appointments,
    waitlist,
    globalBlacklist,
    barbers,
    services,
    shopSettings,
    adminAlerts,
    stats,
    addAppointment,
    markAppointmentCompleted,
    revertAppointmentToConfirmed,
    confirmAppointment,
    markAppointmentNoShow,
    cancelAppointmentByCustomer,
    shiftAppointmentToEarlySlot,
    removeFromBlacklist,
    isPhoneBlacklisted,
    sendWhatsAppReminder,
    notifyWaitlistCustomer,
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
    updateCurrentShopDepositPolicy,
    updateCurrentShopPin,
    updateShopDetails,
    getSlotsForDay,
    dismissAdminAlert,
    clearAllAdminAlerts,
    removeAppointmentOrBlock,
    addBlockedTimeRange,
    refreshFromCloud,
  } = useBarber();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  // Gerçek Zamanlı Canlı Tarih (new Date() - Türkiye Saati, Bugün + Önümüzdeki 7 Gün)
  const liveDays = useMemo(() => getLiveDaysMetadata(7), []);
  const todayDay = liveDays[0];
  const tomorrowDay = liveDays[1];

  // 🕒 CANLI TÜRKİYE SAATİ (Her 15 sn'de bir otomatik güncellenir)
  const [nowDate, setNowDate] = useState<Date>(() => getTurkeyNow());
  const [showPastTimelineSlots, setShowPastTimelineSlots] = useState<boolean>(false);

  // 🔄 CANLI RANDEVU SENKRONİZASYONU (Sekme aktifken 12 sn'de bir sessiz polling + manuel Yenile)
  const [isManualRefreshing, setIsManualRefreshing] = useState<boolean>(false);
  const [lastSyncedTimeLabel, setLastSyncedTimeLabel] = useState<string>("");
  const formatTrClockLabel = useCallback(() => {
    const t = getTurkeyNow();
    return `${String(t.getHours()).padStart(2, "0")}:${String(
      t.getMinutes()
    ).padStart(2, "0")}`;
  }, []);

  const isModalOrFormActiveRef = useRef<boolean>(false);

  useEffect(() => {
    if (!hydrated) return;
    setLastSyncedTimeLabel((prev) => prev || formatTrClockLabel());

    const runSilentSync = async () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      // Herhangi bir modal açıkken veya kullanıcı bir form alanına yazı yazarken
      // sessiz polling çalıştırma (iOS Safari klavye / state çakışmasını kesin önle)
      if (isModalOrFormActiveRef.current) {
        return;
      }
      if (typeof document !== "undefined") {
        const activeTag = document.activeElement?.tagName?.toUpperCase();
        if (
          activeTag === "INPUT" ||
          activeTag === "TEXTAREA" ||
          activeTag === "SELECT"
        ) {
          return;
        }
      }
      const res = await refreshFromCloud({ force: false });
      if (res.ok && res.updated) {
        setLastSyncedTimeLabel(formatTrClockLabel());
      }
    };

    const pollTimer = setInterval(() => {
      void runSilentSync();
    }, 12000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void runSilentSync();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearInterval(pollTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [hydrated, refreshFromCloud, formatTrClockLabel]);
  const currentSlotRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateClock = () => {
      if (isModalOrFormActiveRef.current) return;
      const next = getTurkeyNow();
      setNowDate((prev) =>
        prev.getFullYear() === next.getFullYear() &&
        prev.getMonth() === next.getMonth() &&
        prev.getDate() === next.getDate() &&
        prev.getHours() === next.getHours() &&
        prev.getMinutes() === next.getMinutes()
          ? prev
          : next
      );
    };
    updateClock();
    const timer = setInterval(updateClock, 15000);
    return () => clearInterval(timer);
  }, []);

  const nowMinutes = useMemo(
    () => nowDate.getHours() * 60 + nowDate.getMinutes(),
    [nowDate]
  );

  const nowTimeLabel = useMemo(
    () =>
      `${String(nowDate.getHours()).padStart(2, "0")}:${String(
        nowDate.getMinutes()
      ).padStart(2, "0")}`,
    [nowDate]
  );

  // Alt Navigasyon (Varsayılan ana ekran: 📅 Randevu Takvimi - Personel Yatay)
  const [bottomTab, setBottomTab] = useState<BottomNavTab>("calendar");
  const [appointmentFilter, setAppointmentFilter] =
    useState<AppointmentFilterTab>("active");
  // Koltuk / Personel Filtresi (Tümü | Harun Usta | Ali Usta vb.)
  const [adminStaffFilter, setAdminStaffFilter] = useState<string>("all");
  // Müşteri Arama Filtresi (Takvim ve Liste Görünümü için)
  const [calendarCustomerQuery, setCalendarCustomerQuery] = useState<string>("");
  // Görünüm Türü: "horizontal" (Personel Yatay - Varsayılan) veya "list" (Liste Görünümü)
  const [calendarViewType, setCalendarViewType] = useState<"horizontal" | "list">("horizontal");
  // Üst bar dükkan profil açılır menüsü ve WhatsApp link kopyalama durumu
  const [isShopMenuOpen, setIsShopMenuOpen] = useState<boolean>(false);
  const [copiedTopWaLink, setCopiedTopWaLink] = useState<boolean>(false);
  const shopMenuRef = useRef<HTMLDivElement | null>(null);
  // Hızlı Randevu Oluşturma Modalı (Kayıtlı Müşteri / Yeni Müşteri / Boş Saat)
  const [quickCreateModal, setQuickCreateModal] = useState<{
    open: boolean;
    mode: QuickCreateMode;
    dateIso: string;
    time?: string;
    barberId?: string;
    allowBlockTab?: boolean;
  }>({
    open: false,
    mode: "registered",
    dateIso: "",
  });
  // Gün Seçici Şerit: Varsayılan olarak her zaman "Bugün" ("today") seçili gelir
  const [adminDayMode, setAdminDayMode] = useState<AdminDayViewMode>("today");
  const [selectedCalendarDayId, setSelectedCalendarDayId] = useState<string>(
    () => getLiveDaysMetadata(7)[2]?.id || getLiveDaysMetadata(7)[0].id
  );
  const [otherSubTab, setOtherSubTab] =
    useState<OtherSubTab>("hub");
  const [revenuePeriod, setRevenuePeriod] =
    useState<RevenuePeriodFilter>("month");
  const [customerCount, setCustomerCount] = useState<number>(0);

  // Aktif dükkanın kayıtlı müşteri sayısını hafif HEAD sorgusuyla çek (Multi-tenant izole)
  useEffect(() => {
    let active = true;
    if (!currentShop?.slug) return;
    void getShopCustomerCount(currentShop.slug).then((cnt) => {
      if (active && typeof cnt === "number") {
        setCustomerCount(cnt);
      }
    });
    return () => {
      active = false;
    };
  }, [currentShop?.slug, appointments.length]);

  // Görünüm Modu: "timeline" (Takvim Çizelgesi) veya "list" (Liste Görünümü)
  const [viewMode, setViewMode] = useState<"timeline" | "list">("timeline");

  // Hızlı QR Kod Modalı State'leri
  const [isQuickQrModalOpen, setIsQuickQrModalOpen] = useState<boolean>(false);
  const [copiedQuickQrLink, setCopiedQuickQrLink] = useState<boolean>(false);

  // Öğle Molası Buton Kilidi (Anti-Bug / Çift Tıklama Engeli)
  const [isTogglingBreak, setIsTogglingBreak] = useState<boolean>(false);

  // Tekil Buton Kilidi (updatingId): Geldi / Onayla / İptal / Mola butonlarında çift tıklama ve gidip gelmeyi %100 engeller
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const updatingIdRef = useRef<string | null>(null);

  const runWithUpdatingLock = useCallback(
    async (id: string, action: () => void | Promise<void>) => {
      if (updatingIdRef.current === id) return;
      updatingIdRef.current = id;
      setUpdatingId(id);
      try {
        await action();
      } finally {
        setTimeout(() => {
          if (updatingIdRef.current === id) {
            updatingIdRef.current = null;
          }
          setUpdatingId((prev) => (prev === id ? null : prev));
        }, 250);
      }
    },
    []
  );

  // Sürükle - Bırak (Drag & Drop) ve Onay Modalı State'leri
  const [draggedApt, setDraggedApt] = useState<Appointment | null>(null);
  const [dragOverSlotTime, setDragOverSlotTime] = useState<string | null>(null);
  const [dragConfirmModal, setDragConfirmModal] = useState<{
    isOpen: boolean;
    appointment: Appointment | null;
    targetTime: string;
    targetBarberId?: string;
  }>({
    isOpen: false,
    appointment: null,
    targetTime: "",
  });

  // Mobil Dokunmatik Saat Değiştirme Modalı
  const [mobileRescheduleApt, setMobileRescheduleApt] = useState<Appointment | null>(null);

  // Takvim Randevu Tıklama & Bilgi/Aksiyon Modalı
  const [selectedDetailApt, setSelectedDetailApt] = useState<Appointment | null>(null);
  const dragMovedRef = useRef<boolean>(false);

  // SALON BİLGİLERİ DÜZENLEME STATE (Dükkan Adı, Telefon, İlçe, Slogan, IBAN, Kapora)
  const [shopNameInput, setShopNameInput] = useState<string>("");
  const [shopPhoneInput, setShopPhoneInput] = useState<string>("");
  const [shopDistrictInput, setShopDistrictInput] = useState<string>("");
  const [shopSubtitleInput, setShopSubtitleInput] = useState<string>("");
  const [shopPinInput, setShopPinInput] = useState<string>("");
  const [shopIbanInput, setShopIbanInput] = useState<string>("");
  const [shopDepositInput, setShopDepositInput] = useState<number>(100);
  const [shopLogoUrlInput, setShopLogoUrlInput] = useState<string>("");
  const [openTimeInput, setOpenTimeInput] = useState<string>("09:00");
  const [closeTimeInput, setCloseTimeInput] = useState<string>("21:00");
  const [reminderMinutesInput, setReminderMinutesInput] = useState<number>(30);
  const [reminderTemplateDraft, setReminderTemplateDraft] = useState<string>("");
  const [confirmationTemplateDraft, setConfirmationTemplateDraft] =
    useState<string>("");
  const initializedTemplateShopRef = useRef<string | null>(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState<boolean>(false);
  const [scheduleSavedSuccess, setScheduleSavedSuccess] = useState<boolean>(false);
  const [isSavingReminder, setIsSavingReminder] = useState<boolean>(false);
  const [reminderSavedSuccess, setReminderSavedSuccess] = useState<boolean>(false);
  const [isCopiedShopUrl, setIsCopiedShopUrl] = useState<boolean>(false);

  // ⛔ Saat Kapat / Mola Ekle Modalı State
  const [blockModal, setBlockModal] = useState<{
    isOpen: boolean;
    barberId: string;
    dayId: string;
    startTime: string;
    endTime: string;
    reason: string;
  }>({
    isOpen: false,
    barberId: "",
    dayId: "",
    startTime: "12:00",
    endTime: "13:00",
    reason: "Yemek Molası",
  });

  useEffect(() => {
    if (currentShop) {
      setShopNameInput(currentShop.name || "");
      setShopPhoneInput(currentShop.phone || "");
      setShopDistrictInput(currentShop.district || "");
      setShopSubtitleInput(currentShop.subtitle || "");
      setShopPinInput(currentShop.adminPin || "");
      setShopIbanInput(currentShop.iban || "TR33 0006 2000 0001 2345 6789 01");
      setShopDepositInput(currentShop.depositAmount || 100);
      setShopLogoUrlInput(currentShop.logo_url || "");
      setOpenTimeInput(currentShop.shopSettings?.openTime || "09:00");
      setCloseTimeInput(currentShop.shopSettings?.closeTime || "21:00");
      setReminderMinutesInput(resolveShopReminderMinutes(currentShop));
    }
  }, [
    currentShop?.slug,
    currentShop?.name,
    currentShop?.phone,
    currentShop?.district,
    currentShop?.subtitle,
    currentShop?.adminPin,
    currentShop?.iban,
    currentShop?.depositAmount,
    currentShop?.logo_url,
    currentShop?.shopSettings?.openTime,
    currentShop?.shopSettings?.closeTime,
    currentShop?.reminderMinutes,
    currentShop?.shopSettings?.reminderMinutes,
  ]);

  const [autoReplyEnabledDraft, setAutoReplyEnabledDraft] = useState<boolean>(false);
  const [autoReplyKeywordsDraft, setAutoReplyKeywordsDraft] = useState<string>("");
  const [autoReplyMessageDraft, setAutoReplyMessageDraft] = useState<string>(
    DEFAULT_AUTO_REPLY_MESSAGE
  );
  const [autoReplyCooldownHoursDraft, setAutoReplyCooldownHoursDraft] =
    useState<number>(DEFAULT_AUTO_REPLY_COOLDOWN_HOURS);
  const [autoReplyMaxCountDraft, setAutoReplyMaxCountDraft] =
    useState<number>(DEFAULT_AUTO_REPLY_MAX_COUNT);
  const [isSavingAutoReply, setIsSavingAutoReply] = useState<boolean>(false);
  const [autoReplySavedSuccess, setAutoReplySavedSuccess] = useState<boolean>(false);

  // Mesaj şablonu taslaklarını SADECE dükkan ilk yüklendiğinde veya aktif dükkan (id/slug) değiştiğinde doldur.
  // Polling / Supabase senkronizasyonu tetiklendiğinde kullanıcının yazdığı taslak state'i KESİNLİKLE ezmez.
  useEffect(() => {
    if (!hydrated || !currentShop) return;
    const shopKey = currentShop.id || currentShop.slug;
    if (!shopKey || initializedTemplateShopRef.current === shopKey) return;

    initializedTemplateShopRef.current = shopKey;
    const savedReminderTpl = resolveShopReminderTemplate(currentShop);
    const savedConfirmTpl = resolveShopBookingConfirmationTemplate(currentShop);

    setReminderTemplateDraft(
      savedReminderTpl.trim() !== ""
        ? savedReminderTpl
        : DEFAULT_REMINDER_TEMPLATE
    );
    setConfirmationTemplateDraft(
      savedConfirmTpl.trim() !== ""
        ? savedConfirmTpl
        : DEFAULT_BOOKING_CONFIRMATION_TEMPLATE
    );

    const s = currentShop.shopSettings;
    setAutoReplyEnabledDraft(Boolean(s?.autoReplyEnabled));
    setAutoReplyKeywordsDraft(s?.autoReplyKeywords || "");
    setAutoReplyMessageDraft(
      s?.autoReplyMessage && s.autoReplyMessage.trim() !== ""
        ? s.autoReplyMessage
        : DEFAULT_AUTO_REPLY_MESSAGE
    );
    const savedCooldown = Number(s?.autoReplyCooldownHours);
    setAutoReplyCooldownHoursDraft(
      Number.isFinite(savedCooldown) && savedCooldown > 0
        ? savedCooldown
        : DEFAULT_AUTO_REPLY_COOLDOWN_HOURS
    );
    const savedMaxCount = Number(s?.autoReplyMaxCount);
    setAutoReplyMaxCountDraft(
      Number.isFinite(savedMaxCount) && savedMaxCount >= 1
        ? Math.min(20, Math.round(savedMaxCount))
        : DEFAULT_AUTO_REPLY_MAX_COUNT
    );
  }, [hydrated, currentShop]);

  const handleSaveAutoReplySettings = () => {
    if (isSavingAutoReply) return;
    setIsSavingAutoReply(true);
    const safeCooldown = Math.max(
      1,
      Math.min(168, Math.round(Number(autoReplyCooldownHoursDraft) || DEFAULT_AUTO_REPLY_COOLDOWN_HOURS))
    );
    const safeMaxCount = Math.max(
      1,
      Math.min(20, Math.round(Number(autoReplyMaxCountDraft) || DEFAULT_AUTO_REPLY_MAX_COUNT))
    );
    const cleanMsg =
      autoReplyMessageDraft.trim() || DEFAULT_AUTO_REPLY_MESSAGE;
    updateShopSettings({
      autoReplyEnabled: autoReplyEnabledDraft,
      autoReplyKeywords: autoReplyKeywordsDraft.trim(),
      autoReplyMessage: cleanMsg,
      autoReplyCooldownHours: safeCooldown,
      autoReplyMaxCount: safeMaxCount,
    });
    setAutoReplyCooldownHoursDraft(safeCooldown);
    setAutoReplyMaxCountDraft(safeMaxCount);
    setAutoReplySavedSuccess(true);
    triggerToast(
      "Oto-Cevap Botu Kaydedildi ✅",
      autoReplyEnabledDraft
        ? `Anahtar kelime oto-cevap aktif (${safeCooldown} saat içinde en fazla ${safeMaxCount} yanıt).`
        : "Anahtar kelime oto-cevap ayarları kaydedildi (şu an kapalı).",
      "whatsapp"
    );
    setTimeout(() => setIsSavingAutoReply(false), 600);
    setTimeout(() => setAutoReplySavedSuccess(false), 2800);
  };

  const handleSaveMessageSettings = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSavingReminder) return;
    setIsSavingReminder(true);
    updateShopSettings({
      reminderMinutes: reminderMinutesInput,
      reminderTemplate: reminderTemplateDraft,
      bookingConfirmationTemplate: confirmationTemplateDraft,
    });
    setReminderSavedSuccess(true);
    triggerToast(
      "Mesaj Ayarları Kaydedildi",
      "Randevu onay mesajı ve hatırlatma mesajı şablonlarınız kalıcı olarak güncellendi.",
      "whatsapp"
    );
    setTimeout(() => {
      setIsSavingReminder(false);
    }, 600);
    setTimeout(() => {
      setReminderSavedSuccess(false);
    }, 2800);
  };

  const handleSaveScheduleSettings = () => {
    if (isSavingSchedule) return;
    setIsSavingSchedule(true);
    updateShopSettings({
      openTime: openTimeInput,
      closeTime: closeTimeInput,
      reminderMinutes: reminderMinutesInput,
      reminderTemplate: reminderTemplateDraft,
      bookingConfirmationTemplate: confirmationTemplateDraft,
    });
    setScheduleSavedSuccess(true);
    triggerToast(
      "Saat ve Mesaj Ayarları Kaydedildi",
      `Çalışma saatleri (${openTimeInput} - ${closeTimeInput}) ve mesaj ayarları güncellendi.`,
      "success"
    );
    setTimeout(() => {
      setIsSavingSchedule(false);
    }, 600);
    setTimeout(() => {
      setScheduleSavedSuccess(false);
    }, 2800);
  };

  const handleSaveShopInfo = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = shopNameInput.trim();
    const trimmedPhone = shopPhoneInput.trim();
    const trimmedDistrict = shopDistrictInput.trim();
    const trimmedPin = shopPinInput.trim();

    if (!trimmedName) {
      setToastMessage({
        title: "Eksik Bilgi",
        subtitle: "Salon adı boş bırakılamaz.",
        type: "warning",
      });
      return;
    }
    if (!trimmedPhone) {
      setToastMessage({
        title: "Eksik Bilgi",
        subtitle: "İletişim telefon numarası boş bırakılamaz.",
        type: "warning",
      });
      return;
    }

    updateShopDetails(currentShop.slug, {
      name: trimmedName,
      phone: trimmedPhone,
      district: trimmedDistrict || "İstanbul",
      subtitle: shopSubtitleInput.trim(),
      iban: shopIbanInput.trim(),
      depositAmount: Math.max(0, Number(shopDepositInput) || 0),
      logo_url: shopLogoUrlInput.trim(),
    });

    if (shopDepositInput) {
      updateCurrentShopDepositPolicy("require_deposit", Math.max(0, Number(shopDepositInput) || 0));
    }

    if (trimmedPin && trimmedPin !== currentShop.adminPin) {
      updateCurrentShopPin(trimmedPin);
    }

    setToastMessage({
      title: "Salon Bilgileri Güncellendi",
      subtitle: `${trimmedName} salonunun profil, IBAN ve kapora bilgileri başarıyla kaydedildi.`,
      type: "success",
    });
  };

  const handleCopyShopPageUrl = () => {
    const url = getShopBookingUrl(currentShop.slug);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(url);
    }
    setIsCopiedShopUrl(true);
    setTimeout(() => setIsCopiedShopUrl(false), 2000);
    setToastMessage({
      title: "Link Kopyalandı",
      subtitle: `${url} adresi panoya kopyalandı.`,
      type: "success",
    });
  };

  const [isQrModalOpen, setIsQrModalOpen] = useState<boolean>(false);
  const [copiedShareLink, setCopiedShareLink] = useState<boolean>(false);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);
  const [notifPermission, setNotifPermission] = useState<string>("default");

  // Berber Panelinde Müşteri Telefonu Hızlı Düzenleme State'i
  const [editingPhoneAptId, setEditingPhoneAptId] = useState<string | null>(null);
  const [editingPhoneValue, setEditingPhoneValue] = useState<string>("");

  // Canlı Yeni Randevu Üst Uyarı State
  const [liveBookingBanner, setLiveBookingBanner] =
    useState<NewBookingNotificationPayload | null>(null);

  // ⚡ Boşalan Saat & Erken Gelebilir Akıllı Öneri Uyarısı
  const [earlyFillAlert, setEarlyFillAlert] = useState<{
    vacatedTime: string;
    dayLabel: string;
    candidates: Appointment[];
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<{
    title: string;
    subtitle: string;
    type: "success" | "warning" | "whatsapp" | "error";
  } | null>(null);

  // ➕ HIZLI EKLE (3 Kutuluk Ultra-Sade Form State: 1. İsim, 2. Saat, 3. Hizmet)
  const realBarbers = useMemo(
    () => barbers.filter((b) => !b.isAnyOption),
    [barbers]
  );
  const [quickName, setQuickName] = useState<string>("");
  const [quickPhone, setQuickPhone] = useState<string>("");
  const [quickCustomerBlockedWarning, setQuickCustomerBlockedWarning] =
    useState<boolean>(false);

  // Manuel randevuda telefon girildiğinde engelli müşteri uyarısı kontrolü (engellemez, sadece uyarır)
  useEffect(() => {
    const digits = quickPhone.replace(/\D/g, "");
    if (!currentShop?.slug || digits.length < 10) {
      setQuickCustomerBlockedWarning(false);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      void checkCustomerBlockedForShop(currentShop.slug, quickPhone).then(
        (blocked) => {
          if (!cancelled) setQuickCustomerBlockedWarning(blocked);
        }
      );
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [currentShop?.slug, quickPhone]);
  const [quickDayId, setQuickDayId] = useState<string>(
    () => getLiveDaysMetadata(7)[0].id
  );
  const [quickTime, setQuickTime] = useState<string>("");
  const [quickServiceIds, setQuickServiceIds] = useState<string[]>([]);
  const [quickBarberId, setQuickBarberId] = useState<string>("");
  const [quickError, setQuickError] = useState<string>("");
  const [quickSendWhatsApp, setQuickSendWhatsApp] = useState<boolean>(true);

  useEffect(() => {
    if (!quickBarberId && realBarbers.length > 0) {
      setQuickBarberId(realBarbers[0].id);
    }
  }, [realBarbers, quickBarberId]);

  useEffect(() => {
    if (quickServiceIds.length === 0 && services.length > 0) {
      setQuickServiceIds([services[0].id]);
    }
  }, [services, quickServiceIds.length]);

  // Kara Liste Modalları
  const [noShowConfirmModal, setNoShowConfirmModal] = useState<{
    isOpen: boolean;
    appointment: Appointment | null;
    depositAmount: number;
  }>({
    isOpen: false,
    appointment: null,
    depositAmount: 100,
  });

  const [removeBlacklistModal, setRemoveBlacklistModal] = useState<{
    isOpen: boolean;
    phone: string;
    customerName: string;
  }>({
    isOpen: false,
    phone: "",
    customerName: "",
  });

  // 🔙 AKILLI GERİ TUŞU YÖNETİMİ (Mobil / PWA Tek Tuşla Çıkma Koruması)
  const [exitBackToast, setExitBackToast] = useState<boolean>(false);
  const backGuardArmedRef = useRef<boolean>(false);
  const exitWarningActiveRef = useRef<boolean>(false);
  const allowingExitRef = useRef<boolean>(false);
  const exitWarningTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!isShopMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        shopMenuRef.current &&
        !shopMenuRef.current.contains(e.target as Node)
      ) {
        setIsShopMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [isShopMenuOpen]);

  const hasAnyAdminModalOpen = Boolean(
    quickCreateModal.open ||
      isQuickQrModalOpen ||
      isQrModalOpen ||
      dragConfirmModal.isOpen ||
      mobileRescheduleApt ||
      selectedDetailApt ||
      blockModal.isOpen ||
      noShowConfirmModal.isOpen ||
      removeBlacklistModal.isOpen
  );
  isModalOrFormActiveRef.current = hasAnyAdminModalOpen;

  const adminBackStateRef = useRef({
    quickCreateModalOpen: quickCreateModal.open,
    isQuickQrModalOpen,
    isQrModalOpen,
    dragConfirmModalOpen: dragConfirmModal.isOpen,
    hasMobileReschedule: Boolean(mobileRescheduleApt),
    hasSelectedDetail: Boolean(selectedDetailApt),
    blockModalOpen: blockModal.isOpen,
    noShowModalOpen: noShowConfirmModal.isOpen,
    removeBlacklistModalOpen: removeBlacklistModal.isOpen,
    bottomTab,
  });
  adminBackStateRef.current = {
    quickCreateModalOpen: quickCreateModal.open,
    isQuickQrModalOpen,
    isQrModalOpen,
    dragConfirmModalOpen: dragConfirmModal.isOpen,
    hasMobileReschedule: Boolean(mobileRescheduleApt),
    hasSelectedDetail: Boolean(selectedDetailApt),
    blockModalOpen: blockModal.isOpen,
    noShowModalOpen: noShowConfirmModal.isOpen,
    removeBlacklistModalOpen: removeBlacklistModal.isOpen,
    bottomTab,
  };

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const initTimer = setTimeout(() => {
      if (!allowingExitRef.current && !backGuardArmedRef.current) {
        if (!window.history.state?.agyAdminBackGuard) {
          window.history.pushState(
            { ...(window.history.state || {}), agyAdminBackGuard: true },
            "",
            window.location.href
          );
        }
        backGuardArmedRef.current = true;
      }
    }, 180);
    return () => clearTimeout(initTimer);
  }, [hydrated]);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined" || allowingExitRef.current) return;
    if (hasAnyAdminModalOpen || bottomTab !== "calendar") {
      if (exitWarningTimerRef.current) {
        clearTimeout(exitWarningTimerRef.current);
        exitWarningTimerRef.current = null;
      }
      exitWarningActiveRef.current = false;
      setExitBackToast(false);
      if (!backGuardArmedRef.current) {
        window.history.pushState(
          { ...(window.history.state || {}), agyAdminBackGuard: true },
          "",
          window.location.href
        );
        backGuardArmedRef.current = true;
      }
    }
  }, [hydrated, hasAnyAdminModalOpen, bottomTab]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const rearmGuard = () => {
      window.history.pushState(
        { ...(window.history.state || {}), agyAdminBackGuard: true },
        "",
        window.location.href
      );
      backGuardArmedRef.current = true;
    };

    const handlePopState = () => {
      if (allowingExitRef.current) return;
      backGuardArmedRef.current = false;

      // 2 saniye içinde 2. kez geri basıldıysa çıkışa izin ver
      if (exitWarningActiveRef.current) {
        allowingExitRef.current = true;
        exitWarningActiveRef.current = false;
        if (exitWarningTimerRef.current) {
          clearTimeout(exitWarningTimerRef.current);
          exitWarningTimerRef.current = null;
        }
        setExitBackToast(false);
        window.history.back();
        return;
      }

      const st = adminBackStateRef.current;

      // 1) Açık modal/pencere varsa kapat
      if (st.quickCreateModalOpen) {
        setQuickCreateModal((prev) => ({ ...prev, open: false }));
        rearmGuard();
        return;
      }
      if (st.isQuickQrModalOpen) {
        setIsQuickQrModalOpen(false);
        rearmGuard();
        return;
      }
      if (st.isQrModalOpen) {
        setIsQrModalOpen(false);
        rearmGuard();
        return;
      }
      if (st.dragConfirmModalOpen) {
        setDragConfirmModal({ isOpen: false, appointment: null, targetTime: "" });
        rearmGuard();
        return;
      }
      if (st.hasMobileReschedule) {
        setMobileRescheduleApt(null);
        rearmGuard();
        return;
      }
      if (st.hasSelectedDetail) {
        setSelectedDetailApt(null);
        rearmGuard();
        return;
      }
      if (st.blockModalOpen) {
        setBlockModal((prev) => ({ ...prev, isOpen: false }));
        rearmGuard();
        return;
      }
      if (st.noShowModalOpen) {
        setNoShowConfirmModal({ isOpen: false, appointment: null, depositAmount: 100 });
        rearmGuard();
        return;
      }
      if (st.removeBlacklistModalOpen) {
        setRemoveBlacklistModal({ isOpen: false, phone: "", customerName: "" });
        rearmGuard();
        return;
      }

      // 2) Ana sekme dışında bir sekmedeyse (Diğer, Hızlı Ekle, Ciro vb.) ana takvime döndür
      if (st.bottomTab !== "calendar") {
        setBottomTab("calendar");
        rearmGuard();
        return;
      }

      // 3) Ana sekmedeyse tek geri basışında çıkma; 2 sn uyarı göster
      exitWarningActiveRef.current = true;
      setExitBackToast(true);
      if (exitWarningTimerRef.current) {
        clearTimeout(exitWarningTimerRef.current);
      }
      exitWarningTimerRef.current = setTimeout(() => {
        exitWarningActiveRef.current = false;
        setExitBackToast(false);
        exitWarningTimerRef.current = null;
        if (!allowingExitRef.current && !backGuardArmedRef.current) {
          rearmGuard();
        }
      }, 2000);
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      if (exitWarningTimerRef.current) {
        clearTimeout(exitWarningTimerRef.current);
      }
    };
  }, []);

  // Diğer Sekmesi: Çalışan & Hizmet Düzenleme State
  const [editingBarberId, setEditingBarberId] = useState<string | null>(null);
  const [editBarberName, setEditBarberName] = useState<string>("");
  const [editBarberRole, setEditBarberRole] = useState<string>("");
  const [editBarberChair, setEditBarberChair] = useState<string>("");
  const [editBarberPhone, setEditBarberPhone] = useState<string>("");
  const [editBarberWhatsappInstance, setEditBarberWhatsappInstance] =
    useState<string>("");
  const [expandedBarberWaId, setExpandedBarberWaId] = useState<string | null>(
    null
  );
  const [editBarberExp, setEditBarberExp] = useState<string>("");
  const [editBarberBadge, setEditBarberBadge] = useState<string>("");
  const [editBarberPrices, setEditBarberPrices] = useState<
    Record<string, string>
  >({});

  const [newBarberName, setNewBarberName] = useState<string>("");
  const [newBarberChair, setNewBarberChair] = useState<string>("VIP Koltuk #4");
  const [newBarberRole, setNewBarberRole] = useState<string>("Usta Berber");
  const [newBarberPhone, setNewBarberPhone] = useState<string>("");

  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>("");
  const [editDesc, setEditDesc] = useState<string>("");
  const [editPrice, setEditPrice] = useState<string>("");
  const [editDuration, setEditDuration] = useState<number>(30);

  const [newServiceName, setNewServiceName] = useState<string>("");
  const [newServicePrice, setNewServicePrice] = useState<string>("");
  const [newServiceDuration, setNewServiceDuration] = useState<string>("30");

  // OTOMATİK BİLDİRİM SİSTEMİ (Web Notification API + Sesli Uyarı + global_state / appointments Dinleyici)
  const knownAppointmentIdsRef = useRef<Set<string> | null>(null);
  const lastNotifiedAptIdRef = useRef<string | null>(null);

  const handleIncomingBookingNotification = useCallback(
    (payload: NewBookingNotificationPayload) => {
      if (
        payload.shopSlug &&
        payload.shopSlug.toLowerCase() !== currentShop.slug.toLowerCase()
      ) {
        return;
      }
      if (lastNotifiedAptIdRef.current === payload.appointmentId) {
        return;
      }
      lastNotifiedAptIdRef.current = payload.appointmentId;

      // Sessiz ve sade arka plan bildirimi (ekran pop-up ve ses kalabalığı yapmaz)
      sendBrowserNotification(payload);
    },
    [currentShop.slug]
  );

  // A) Tarayıcı bildirim izni kontrolü ve ilk etkileşimde izin isteme
  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    setNotifPermission(Notification.permission);

    const unlockAudioAndNotificationOnInteraction = () => {
      if ("Notification" in window && Notification.permission === "default") {
        requestBrowserNotificationPermission().then((perm) =>
          setNotifPermission(perm)
        );
      }
    };

    window.addEventListener(
      "click",
      unlockAudioAndNotificationOnInteraction,
      { once: true }
    );
    return () => {
      window.removeEventListener(
        "click",
        unlockAudioAndNotificationOnInteraction
      );
    };
  }, []);

  // B) BroadcastChannel & localStorage üzerinden anlık yeni randevu dinleme
  useEffect(() => {
    const unsubscribe = subscribeToLiveBookingEvents((payload) => {
      handleIncomingBookingNotification(payload);
    });
    return unsubscribe;
  }, [handleIncomingBookingNotification]);

  // C) global_state / appointments listesi değiştiğinde (Supabase Realtime dahil) yeni randevuyu tespit et
  useEffect(() => {
    if (knownAppointmentIdsRef.current === null) {
      knownAppointmentIdsRef.current = new Set(appointments.map((a) => a.id));
      return;
    }

    const prevSet = knownAppointmentIdsRef.current;
    const newlyAdded = appointments.filter(
      (a) =>
        !prevSet.has(a.id) &&
        !a.isBlockedSlot &&
        a.bookingSource !== "phone" &&
        a.status === "upcoming"
    );

    knownAppointmentIdsRef.current = new Set(appointments.map((a) => a.id));

    if (newlyAdded.length > 0) {
      const latest = newlyAdded[newlyAdded.length - 1];
      handleIncomingBookingNotification({
        appointmentId: latest.id,
        appointmentCode: latest.appointmentCode,
        shopSlug: currentShop.slug,
        shopName: currentShop.name,
        shopPhone: currentShop.phone,
        customerName: latest.customerName,
        customerPhone: latest.customerPhone,
        barberName: latest.barberName,
        dateLabel: latest.dateLabel,
        time: latest.time,
        servicesSummary: latest.services.map((s) => s.name).join(" + "),
        totalPrice: latest.totalPrice,
        createdAtIso: new Date().toISOString(),
      });
    }
  }, [
    appointments,
    currentShop.slug,
    currentShop.name,
    currentShop.phone,
    handleIncomingBookingNotification,
  ]);

  // Dükkan değiştiğinde referansları sıfırla
  useEffect(() => {
    knownAppointmentIdsRef.current = new Set(appointments.map((a) => a.id));
    setEditingBarberId(null);
    setEditingServiceId(null);
    setBannerDismissed(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentShopSlug]);

  const triggerToast = (
    title: string,
    subtitle: string,
    type: "success" | "warning" | "whatsapp" | "error"
  ) => {
    setToastMessage({ title, subtitle, type });
    const duration = type === "error" ? 8000 : 4500;
    setTimeout(() => {
      setToastMessage((prev) => (prev?.title === title ? null : prev));
    }, duration);
  };

  const handleSaveCustomerPhone = (aptId: string, aptCustomerName: string) => {
    const cleaned = editingPhoneValue.trim();
    if (!cleaned) {
      triggerToast("Uyarı", "Telefon numarası boş bırakılamaz.", "warning");
      return;
    }
    updateAppointmentPhone(aptId, cleaned);
    triggerToast(
      `${aptCustomerName} — Telefon Güncellendi ✅`,
      `Yeni numara: ${cleaned} olarak kaydedildi ve bulutla eşitlendi.`,
      "success"
    );
    setEditingPhoneAptId(null);
  };

  const handleEnableNotificationsAndSound = async () => {
    playNewBookingChime();
    const perm = await requestBrowserNotificationPermission();
    setNotifPermission(perm);
    triggerToast(
      "Sesli & Anlık Bildirim Test Edildi 🔔",
      perm === "granted"
        ? "Yeni randevu geldiğinde zil sesi çalacak ve bildirim çubuğuna uyarı düşecektir."
        : "Zil sesi aktif! Tarayıcı ayarlarından bildirim iznini de açabilirsiniz.",
      "success"
    );
  };

  const handleCopyBookingLink = () => {
    const shareUrl = getShopBookingUrl(currentShop.slug);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(shareUrl);
    }
    setCopiedShareLink(true);
    triggerToast(
      "Müşteri Randevu Linki Kopyalandı!",
      `${shareUrl} linkini Instagram veya WhatsApp'ta paylaşabilirsiniz.`,
      "success"
    );
    setTimeout(() => setCopiedShareLink(false), 2500);
  };

  const handleComplete = (apt: Appointment) => {
    void runWithUpdatingLock(apt.id, () => {
      markAppointmentCompleted(apt.id);
    });
  };

  const checkAndTriggerEarlyCandidates = (vacatedApt: Appointment) => {
    const vacatedDate = getAppointmentIsoDate(vacatedApt);
    const aptDayMeta = resolveDayMetadata(vacatedDate);
    const vacatedMinutes = timeToMinutes(vacatedApt.time);
    const candidates = appointments.filter((a) => {
      if (a.id === vacatedApt.id) return false;
      const isLive =
        a.status === "upcoming" ||
        a.status === "confirmed" ||
        a.status === "pending";
      if (!isLive) return false;
      if (!a.canComeEarly) return false;
      if (getAppointmentIsoDate(a) !== vacatedDate) return false;
      // Koltuk / Usta kontrolü: Boşalan saat sadece o ustanın kendi erken gelebilecek müşterilerine önerilsin
      if (
        vacatedApt.barberId &&
        a.barberId &&
        a.barberId !== vacatedApt.barberId
      ) {
        return false;
      }
      return timeToMinutes(a.time) > vacatedMinutes;
    });

    if (candidates.length > 0) {
      setEarlyFillAlert({
        vacatedTime: vacatedApt.time,
        dayLabel: aptDayMeta.chipLabel,
        candidates,
      });
    }
  };

  const handleCancelAndBlacklist = async (apt: Appointment): Promise<boolean> => {
    let deletedOk = false;
    await runWithUpdatingLock(apt.id, async () => {
      const res = await cancelAppointmentByCustomer(apt.id);
      if (!res.ok) {
        triggerToast(
          "Randevu Silinemedi! ⚠️",
          res.error || "Veritabanı silme işlemi başarısız oldu.",
          "error"
        );
        return;
      }
      deletedOk = true;
      markAppointmentNoShow(apt.id);
      triggerToast(
        `${apt.customerName} — İptal Edildi & Engellendi 🚫`,
        `${apt.customerPhone} numarası sahte randevu şüphesiyle kara listeye eklendi.`,
        "warning"
      );
      checkAndTriggerEarlyCandidates(apt);
    });
    return deletedOk;
  };

  const handleCancelByAdmin = async (apt: Appointment): Promise<boolean> => {
    let deletedOk = false;
    await runWithUpdatingLock(apt.id, async () => {
      const res = await cancelAppointmentByCustomer(apt.id);
      if (!res.ok) {
        triggerToast(
          "Randevu Silinemedi! ⚠️",
          res.error ||
            "Veritabanından silme işlemi başarısız oldu. Lütfen bağlantınızı veya Supabase yetkilerini kontrol edin.",
          "error"
        );
        return;
      }
      deletedOk = true;
      triggerToast(
        `${apt.customerName} — Silindi / İptal Edildi ❌`,
        res.notifiedCount > 0
          ? `Randevu veritabanından silindi ve yedek listedeki ${res.notifiedCount} müşteriye bildirim gönderildi.`
          : `Saat ${apt.time} kalıcı olarak silindi ve tekrar randevuya açıldı.`,
        "warning"
      );
      checkAndTriggerEarlyCandidates(apt);
    });
    return deletedOk;
  };

  const [expandedAptId, setExpandedAptId] = useState<string | null>(null);

  const toggleAptAccordion = (id: string) => {
    setExpandedAptId((prev) => (prev === id ? null : id));
  };

  const handleNoShow = (apt: Appointment) => {
    void runWithUpdatingLock(apt.id, () => {
      markAppointmentNoShow(apt.id);
      triggerToast(
        `${apt.customerName} — Gelmedi (No-Show)`,
        `Müşteri no-show olarak işaretlendi ve ortak kara liste ağına eklendi.`,
        "warning"
      );
      checkAndTriggerEarlyCandidates(apt);
    });
  };

  const handleSendReminder = (
    apt: Appointment,
    actionType: "reminder" | "approval" = "reminder"
  ) => {
    sendWhatsAppReminder(apt.id);
    const formattedNo = formatPhoneForWhatsApp(apt.customerPhone);
    triggerToast(
      actionType === "approval"
        ? `WhatsApp Onay Mesajı Açıldı`
        : `WhatsApp Hatırlatma Mesajı Açıldı`,
      `${apt.customerName} (+${formattedNo}) için mesaj hazırlandı.`,
      "whatsapp"
    );
  };

  // ➕ HIZLI EKLE KAYDETME FONKSİYONU (3 Kutu: İsim, Saat, Hizmet)
  const todayIsoStr = toStrictIsoDate(todayDay.isoDate || todayDay.id);
  const strictQuickDayId = toStrictIsoDate(quickDayId) || todayIsoStr;

  const quickSelectedDay = useMemo(
    () =>
      liveDays.find(
        (d) => toStrictIsoDate(d.isoDate || d.id) === strictQuickDayId
      ) || resolveDayMetadata(strictQuickDayId),
    [liveDays, strictQuickDayId]
  );
  const quickSelectedBarber =
    realBarbers.find((b) => b.id === quickBarberId) ||
    realBarbers[0] ||
    barbers[0];
  const quickAvailableServicesForBarber = useMemo(
    () => resolveBarberServices(quickSelectedBarber, services),
    [quickSelectedBarber, services]
  );
  const quickSelectedServices = useMemo(() => {
    const matched = quickAvailableServicesForBarber.filter((s) =>
      quickServiceIds.includes(s.id)
    );
    return matched.length > 0
      ? matched
      : quickAvailableServicesForBarber[0]
      ? [quickAvailableServicesForBarber[0]]
      : [];
  }, [quickAvailableServicesForBarber, quickServiceIds]);
  const quickTotalPrice = quickSelectedServices.reduce(
    (sum, s) => sum + getServicePriceForBarber(s, quickSelectedBarber),
    0
  );
  const quickTotalDuration = quickSelectedServices.reduce(
    (sum, s) => sum + (Number(s.duration) || 30),
    0
  );
  const isQuickDayToday =
    Boolean(quickSelectedDay?.isToday) || strictQuickDayId === todayIsoStr;
  const isQuickOtherDaySelected = !isQuickDayToday;
  const isQuickDayClosed = !resolveBarberActiveDays(
    quickSelectedBarber,
    shopSettings
  ).includes(quickSelectedDay.dayOfWeek);

  const quickAvailableSlots = useMemo(() => {
    if (isQuickDayClosed) return [];
    const allDaySlots = getSlotsForDay(
      strictQuickDayId,
      quickSelectedBarber?.id
    );
    const rawSlots = allDaySlots.filter((slot) => slot.state === "available");
    const duration = Number(quickTotalDuration) || 30;
    const resolvedHours = resolveBarberWorkingHours(
      quickSelectedBarber,
      shopSettings
    );
    const step = Math.max(15, resolvedHours.slotInterval || 30);
    const slotCount = Math.ceil(duration / step);
    const closeM = parseCloseTimeToMinutes(
      resolvedHours.closeTime,
      resolvedHours.openTime
    );

    return rawSlots.filter((slot) => {
      const slotMinutes = timeToMinutes(slot.time);
      // 1. Bugün için geçmiş saatleri filtrele (30 dakikalık dilimin bitiş saatini baz al:
      // örn. 14:00 dilimi 14:29'a kadar açık kalır, saat 14:30 olduğunda geçmiş sayılır)
      if (isQuickDayToday && slotMinutes + step <= nowMinutes) {
        return false;
      }
      // 2. Kapanış saatini aşıyor mu?
      if (slotMinutes + duration > closeM) {
        return false;
      }
      // 3. 45 dk / 60 dk / 75 dk vb. işlemlerde Math.ceil ile hesaplanan ardışık tüm slotların boş olduğunu doğrula
      if (slotCount > 1) {
        for (let i = 1; i < slotCount; i++) {
          const nextTime = minutesToTime(slotMinutes + i * step);
          const nextSlot = allDaySlots.find((s) => s.time === nextTime);
          if (!nextSlot || nextSlot.state !== "available") {
            return false;
          }
        }
      }
      return true;
    });
  }, [
    getSlotsForDay,
    strictQuickDayId,
    quickSelectedBarber,
    isQuickDayToday,
    isQuickDayClosed,
    nowMinutes,
    quickTotalDuration,
    shopSettings,
  ]);

  // Hızlı ekle sekmesinde saat varsayılan olarak şu anki saate göre en yakın uygun saat seçili gelsin
  useEffect(() => {
    if (quickAvailableSlots.length > 0) {
      if (!quickTime || !quickAvailableSlots.some((s) => s.time === quickTime)) {
        setQuickTime(quickAvailableSlots[0].time);
      }
    } else {
      setQuickTime("");
    }
  }, [quickAvailableSlots, quickTime]);

  const toggleQuickService = (id: string) => {
    setQuickServiceIds([id]);
  };

  const quickSubmittingLockRef = useRef<boolean>(false);

  const handleSaveQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (quickSubmittingLockRef.current) return;
    setQuickError("");

    if (isQuickDayClosed) {
      setQuickError("Seçilen gün haftalık tatil olarak kapalı. Lütfen başka bir gün seçiniz.");
      return;
    }
    if (!quickTime) {
      setQuickError("Lütfen boş saatlerden birini seçiniz.");
      return;
    }
    if (quickSelectedServices.length === 0) {
      setQuickError("Lütfen en az bir hizmet seçiniz.");
      return;
    }
    if (!quickSelectedBarber) {
      setQuickError("Çalışan bulunamadı.");
      return;
    }

    quickSubmittingLockRef.current = true;
    setTimeout(() => {
      quickSubmittingLockRef.current = false;
    }, 350);

    const finalName = quickName.trim() || "Misafir";
    // KESİN KURAL: Müşteri telefonu boşsa ASLA dükkanın numarasını veya sahte numara atama! iPhone görünmez karakterlerini temizle.
    const cleanedQuickPhone = stripInvisiblePhoneChars(quickPhone);
    const finalPhone = cleanedQuickPhone ? cleanedQuickPhone : "";
    const strictQuickDate = toStrictIsoDate(quickSelectedDay.isoDate || quickSelectedDay.id);
    const safeDuration = Number(quickTotalDuration) || 30;
    const startMinutes = timeToMinutes(quickTime);
    const safeEndTime = minutesToTime(startMinutes + safeDuration);

    const willSendManualWa =
      quickSendWhatsApp && hasValidCustomerPhone(finalPhone);

    const created = addAppointment({
      dayId: strictQuickDate,
      date: strictQuickDate,
      appointment_date: strictQuickDate,
      appointment_time: quickTime,
      dateLabel: quickSelectedDay.chipLabel,
      time: quickTime,
      endTime: safeEndTime,
      customerName: finalName,
      customerPhone: finalPhone,
      barberId: quickSelectedBarber.id,
      barberName: quickSelectedBarber.name,
      chairLabel: quickSelectedBarber.chairName,
      services: quickSelectedServices.map((s) => ({
        name: s.name,
        price: getServicePriceForBarber(s, quickSelectedBarber),
        duration: Number(s.duration) || 30,
      })),
      totalPrice: quickTotalPrice,
      totalDuration: safeDuration,
      trustBadge: "first_time",
      trustDetail: "Berber Tarafından Hızlı Eklendi",
      status: "upcoming",
      reminderSent: false,
      bookingSource: "phone",
      manualConfirmationSent: willSendManualWa,
    });

    if (willSendManualWa && created.cancel_token) {
      const servicesSummary = quickSelectedServices.map((s) => s.name).join(" + ");
      const currentOrigin =
        typeof window !== "undefined" ? window.location.origin : undefined;
      void fetch("/api/manual-booking-whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        keepalive: true,
        body: JSON.stringify({
          shopSlug: currentShop.slug,
          shopName: currentShop.name,
          customerName: finalName,
          customerPhone: finalPhone,
          barberId: quickSelectedBarber.id,
          barberName: quickSelectedBarber.name,
          appointmentDate: strictQuickDate,
          dateLabel: quickSelectedDay.chipLabel,
          time: quickTime,
          servicesSummary,
          cancelToken: created.cancel_token,
          origin: currentOrigin,
          appointment: created,
        }),
      })
        .then((r) => r.json().catch(() => null))
        .then((res) => {
          if (res && !res.sent && !res.skipped && !res.blocked) {
            triggerToast(
              "Randevu Kaydedildi — WhatsApp Uyarısı",
              "Randevu oluşturuldu ancak WhatsApp onay mesajı şu an iletilemedi.",
              "warning"
            );
          }
        })
        .catch((err) => {
          console.warn("[Manual Booking WA Dispatch Warning]:", err);
          triggerToast(
            "Randevu Kaydedildi — WhatsApp Uyarısı",
            "Randevu oluşturuldu ancak WhatsApp servisine ulaşılamadı.",
            "warning"
          );
        });
    }

    setQuickName("");
    setQuickPhone("");
    setQuickCustomerBlockedWarning(false);
    setQuickTime("");
    setAppointmentFilter("active");
    if (strictQuickDate === todayDay.id) {
      setAdminDayMode("today");
    } else if (strictQuickDate === tomorrowDay.id) {
      setAdminDayMode("tomorrow");
    } else {
      setSelectedCalendarDayId(strictQuickDate);
      setAdminDayMode("calendar");
    }
    setBottomTab("appointments");
    triggerToast(
      `Randevu Eklendi: ${created.customerName} (${created.time})`,
      `${quickSelectedDay.chipLabel} saat ${created.time} vitrinde dolu olarak kapatıldı.`,
      "success"
    );
  };

  // Kara Liste İşlemleri
  const handleOpenNoShowModal = (apt: Appointment) => {
    if (!hasValidCustomerPhone(apt.customerPhone)) {
      triggerToast(
        "Kara Listeye Alınamaz ⚠️",
        "Bu randevuda telefon numarası bulunmuyor (Kapı Müşterisi). Kara listeye almak için önce geçerli bir numara girilmelidir.",
        "warning"
      );
      return;
    }
    setNoShowConfirmModal({
      isOpen: true,
      appointment: apt,
      depositAmount: currentShop.depositAmount || 100,
    });
  };

  const handleConfirmNoShow = () => {
    if (!noShowConfirmModal.appointment) return;
    const apt = noShowConfirmModal.appointment;
    const deposit = Number(noShowConfirmModal.depositAmount) || 100;
    void runWithUpdatingLock(apt.id, () => {
      markAppointmentNoShow(apt.id, deposit);
      setNoShowConfirmModal({
        isOpen: false,
        appointment: null,
        depositAmount: 100,
      });
      triggerToast(
        `${apt.customerName} Kara Listeye Alındı`,
        `${apt.customerPhone} numarası ${deposit} TL kapora şartıyla kara listeye eklendi.`,
        "warning"
      );
    });
  };

  const handleConfirmBlockTime = () => {
    const barber =
      barbers.find((b) => b.id === blockModal.barberId) ||
      barbers.find((b) => !b.isAnyOption) ||
      barbers[0];
    const strictBlockDate = toStrictIsoDate(blockModal.dayId || todayDay.id);
    const dayMeta = resolveDayMetadata(strictBlockDate);

    addBlockedTimeRange({
      dayId: strictBlockDate,
      dateLabel: dayMeta.chipLabel,
      startTime: blockModal.startTime,
      endTime: blockModal.endTime,
      barberId: barber?.id || "any",
      barberName: barber?.name || "Tüm Salon",
      chairLabel: barber?.chairName || "Tüm Koltuklar",
      reason: blockModal.reason.trim() || "Mola",
    });

    setBlockModal((prev) => ({ ...prev, isOpen: false }));
    triggerToast(
      "Saat Başarıyla Kapatıldı ⛔",
      `${barber?.name} için ${blockModal.startTime} - ${blockModal.endTime} kapatıldı. Müşterilere dolu gözükür, ciroya eklenmez.`,
      "success"
    );
  };

  const activeDetailApt = useMemo(() => {
    if (!selectedDetailApt) return null;
    return (
      appointments.find((a) => a.id === selectedDetailApt.id) ||
      selectedDetailApt
    );
  }, [appointments, selectedDetailApt]);

  const detailAptWaUrl = useMemo(() => {
    if (!activeDetailApt) return "#";
    const resolvedDay = resolveDayMetadata(getAppointmentIsoDate(activeDetailApt));
    const dateLabel = resolvedDay.chipLabel;
    const srvText = activeDetailApt.services.map((s) => s.name).join(" + ");
    const priceSuffix =
      Number(activeDetailApt.totalPrice) > 0
        ? ` (${activeDetailApt.totalPrice} TL)`
        : "";
    const bookingLink = getShopBookingUrl(currentShop.slug);
    const msg = `Merhaba ${activeDetailApt.customerName}, ${currentShop.name} randevunuz hk:\n📅 Tarih: ${dateLabel}\n⏰ Saat: ${activeDetailApt.time}\n💺 Koltuk: ${activeDetailApt.chairLabel || activeDetailApt.barberName}\n✂️ İşlem: ${srvText}${priceSuffix}\nTakip: ${bookingLink}\nSizi bekliyoruz!`;
    return buildWhatsAppUrl(activeDetailApt.customerPhone, msg);
  }, [activeDetailApt, currentShop.name, currentShop.slug]);

  const currentTimelineDayId = useMemo(() => {
    if (adminDayMode === "today") return toStrictIsoDate(todayDay.id);
    if (adminDayMode === "tomorrow") return toStrictIsoDate(tomorrowDay.id);
    if (adminDayMode === "calendar") return toStrictIsoDate(selectedCalendarDayId);
    return toStrictIsoDate(todayDay.id);
  }, [adminDayMode, todayDay.id, tomorrowDay.id, selectedCalendarDayId]);

  // KESİN ÇÖZÜM: Gün değiştirildiğinde (selectedDate değiştiğinde) önceki günün geçici state'ini temizle
  // ki eski günün açık kartları veya seçimleri yeni günde asla görünmesin!
  useEffect(() => {
    setExpandedAptId(null);
    setSelectedDetailApt(null);
    setDraggedApt(null);
    setDragOverSlotTime(null);
    setMobileRescheduleApt(null);
    setEditingPhoneAptId(null);
    setQuickDayId(currentTimelineDayId);
    setQuickTime("");
    setBlockModal((prev) => ({ ...prev, dayId: currentTimelineDayId }));
  }, [currentTimelineDayId, adminDayMode]);

  const timelineAppointments = useMemo(() => {
    const selectedDate = toStrictIsoDate(currentTimelineDayId);
    return appointments.filter((apt) => {
      if (apt.status === "cancelled" || apt.status === "no_show") return false;
      // SADECE seçili tarihe (appointment_date === selectedDate) ait randevu ve mola bloklarını eşleştir!
      const appointmentDate = getAppointmentIsoDate(apt);
      if (appointmentDate !== selectedDate) return false;
      if (
        adminStaffFilter !== "all" &&
        !apt.isBlockedSlot &&
        apt.barberId !== adminStaffFilter &&
        !(
          apt.barberName &&
          apt.barberName.toLowerCase().includes(adminStaffFilter.toLowerCase())
        )
      ) {
        return false;
      }
      return true;
    });
  }, [appointments, currentTimelineDayId, adminStaffFilter]);

  const isTimelineToday = useMemo(
    () => toStrictIsoDate(currentTimelineDayId) === toStrictIsoDate(todayDay.id),
    [currentTimelineDayId, todayDay.id]
  );

  // Salon çalışma saatlerine (shopSettings) göre dinamik 30 dk aralıklı çizelge dilimleri
  const timelineSlots = useMemo(() => {
    const slots: string[] = [];
    let openM = shopSettings?.openTime ? timeToMinutes(shopSettings.openTime) : 9 * 60;
    let closeM = parseCloseTimeToMinutes(
      shopSettings?.closeTime,
      shopSettings?.openTime
    );

    // Erken veya geç randevu varsa çizelgeyi dışına taşırmadan kapsayacak şekilde genişlet
    timelineAppointments.forEach((apt) => {
      const startM = timeToMinutes(apt.time);
      const duration = Number(apt.totalDuration) || 30;
      const slotCount = Math.ceil(duration / 30);
      const rawEndM =
        apt.endTime && !String(apt.endTime).includes("NaN")
          ? parseCloseTimeToMinutes(apt.endTime, apt.time)
          : startM + duration;
      const endM = Math.max(rawEndM, startM + slotCount * 30);
      if (startM < openM) openM = startM;
      if (endM > closeM) closeM = endM;
    });

    if (closeM <= openM) {
      closeM = openM + 30;
    }

    // Kapanış saatinde ekstra boş slot açılmaması için m < closeM kuralı uygulanır:
    // Örneğin 21:00 kapanış ise son slot 20:30 (20:30-21:00) olur; 21:00'da boş koltuk görünmez.
    for (let m = openM; m < closeM; m += 30) {
      slots.push(minutesToTime(m));
    }
    return slots;
  }, [shopSettings?.openTime, shopSettings?.closeTime, timelineAppointments]);

  // Şu an içinde bulunduğumuz 30 dakikalık aktif saat dilimi (Örn: saat 13:05 ise "13:00")
  const currentActiveSlotTime = useMemo(() => {
    if (!isTimelineToday || timelineSlots.length === 0) return null;
    for (const slot of timelineSlots) {
      const slotM = timeToMinutes(slot);
      if (nowMinutes >= slotM && nowMinutes < slotM + 30) {
        return slot;
      }
    }
    const firstM = timeToMinutes(timelineSlots[0]);
    const lastM = timeToMinutes(timelineSlots[timelineSlots.length - 1]);
    if (nowMinutes < firstM) return timelineSlots[0];
    if (nowMinutes >= lastM && nowMinutes < lastM + 30) {
      return timelineSlots[timelineSlots.length - 1];
    }
    return null;
  }, [isTimelineToday, timelineSlots, nowMinutes]);

  // Takvimdeyken sürekli önceki (sabah geçmiş) saatlerde kalmaması için:
  // Bugün seçiliyse geçmiş saatleri otomatik daraltır (devam eden randevu varsa onu kesmez) ve doğrudan şu anki saatten başlatır.
  const { visibleTimelineSlots, hiddenPastSlots } = useMemo(() => {
    if (!isTimelineToday || !currentActiveSlotTime || timelineSlots.length === 0) {
      return { visibleTimelineSlots: timelineSlots, hiddenPastSlots: [] as string[] };
    }
    const activeM = timeToMinutes(currentActiveSlotTime);
    const lastSlotM = timeToMinutes(timelineSlots[timelineSlots.length - 1]);
    // Mesai tamamen bittiyse tüm saatleri göster
    if (nowMinutes >= lastSlotM + 30) {
      return { visibleTimelineSlots: timelineSlots, hiddenPastSlots: [] as string[] };
    }

    let cutoffM = activeM;
    timelineAppointments.forEach((apt) => {
      const startM = timeToMinutes(apt.time);
      const duration = Number(apt.totalDuration) || 30;
      const slotCount = Math.ceil(duration / 30);
      const rawEndM =
        apt.endTime && !String(apt.endTime).includes("NaN")
          ? timeToMinutes(apt.endTime)
          : startM + duration;
      const endM = Math.max(rawEndM, startM + slotCount * 30);
      if (startM < cutoffM && endM > activeM) {
        const alignedStartM = Math.floor(startM / 30) * 30;
        if (alignedStartM < cutoffM) cutoffM = alignedStartM;
      }
    });

    const past = timelineSlots.filter((s) => timeToMinutes(s) < cutoffM);
    if (showPastTimelineSlots || past.length === 0) {
      return { visibleTimelineSlots: timelineSlots, hiddenPastSlots: past };
    }
    const visible = timelineSlots.filter((s) => timeToMinutes(s) >= cutoffM);
    return { visibleTimelineSlots: visible, hiddenPastSlots: past };
  }, [
    isTimelineToday,
    currentActiveSlotTime,
    timelineSlots,
    nowMinutes,
    timelineAppointments,
    showPastTimelineSlots,
  ]);

  // Takvim sekmesine geçildiğinde veya gün değiştiğinde geçmiş saatleri otomatik daralt ve şu anki saate otomatik kaydır!
  useEffect(() => {
    if (bottomTab === "calendar") {
      setShowPastTimelineSlots(false);
    }
  }, [bottomTab, currentTimelineDayId]);

  useEffect(() => {
    if (bottomTab !== "calendar" || !isTimelineToday || !currentActiveSlotTime) return;
    const timer = setTimeout(() => {
      if (currentSlotRowRef.current) {
        currentSlotRowRef.current.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [bottomTab, isTimelineToday, currentActiveSlotTime, showPastTimelineSlots]);

  // Basit ve Sağlam Timeline Satır Haritası
  const timelineSlotMap = useMemo(() => {
    const parsedApts = timelineAppointments.map((apt) => {
      const startM = timeToMinutes(apt.time);
      const duration = Number(apt.totalDuration) || 30;
      const slotCount = Math.ceil(duration / 30);
      const rawEndM =
        apt.endTime && !String(apt.endTime).includes("NaN")
          ? timeToMinutes(apt.endTime)
          : startM + duration;
      const endM = Math.max(
        Number.isFinite(rawEndM) && rawEndM > startM ? rawEndM : startM + duration,
        startM + slotCount * 30
      );
      return { apt, startM, endM, slotCount };
    });

    const map = new Map<
      string,
      {
        startingApts: Appointment[];
        ongoingApts: Appointment[];
        startingBlocks: Appointment[];
        ongoingBlocks: Appointment[];
        freeBarbers: Barber[];
      }
    >();

    timelineSlots.forEach((slotTime) => {
      const slotM = timeToMinutes(slotTime);
      const slotInterval = 30;

      const startingApts: Appointment[] = [];
      const ongoingApts: Appointment[] = [];
      const startingBlocks: Appointment[] = [];
      const ongoingBlocks: Appointment[] = [];

      parsedApts.forEach(({ apt, startM, endM }) => {
        const isCovered = slotM < endM && slotM + slotInterval > startM;
        if (!isCovered) return;

        // Randevu bu 30 dk'lık dilimin içinde başlıyorsa "başlangıç satırı" burasıdır
        const startsHere = startM >= slotM && startM < slotM + slotInterval;

        if (apt.isBlockedSlot) {
          if (startsHere) {
            startingBlocks.push(apt);
          } else {
            ongoingBlocks.push(apt);
          }
        } else {
          if (startsHere) {
            startingApts.push(apt);
          } else {
            ongoingApts.push(apt);
          }
        }
      });

      const activeBarbers = adminStaffFilter === "all" ? realBarbers : realBarbers.filter((b) => b.id === adminStaffFilter);
      const freeBarbers = activeBarbers.filter((barber) => {
        const isBusy = parsedApts.some(({ apt, startM, endM }) => {
          const isCovered = slotM < endM && slotM + slotInterval > startM;
          if (!isCovered) return false;
          if (apt.barberId === "all") return true;
          if (apt.isBlockedSlot) {
            return !apt.barberId || apt.barberId === barber.id;
          }
          if (apt.barberId === barber.id) return true;
          if (!apt.barberId && apt.barberName && apt.barberName.toLowerCase().includes(barber.name.toLowerCase())) return true;
          return false;
        });
        return !isBusy;
      });

      map.set(slotTime, {
        startingApts,
        ongoingApts,
        startingBlocks,
        ongoingBlocks,
        freeBarbers,
      });
    });

    return map;
  }, [timelineAppointments, timelineSlots, adminStaffFilter, realBarbers]);

  // Kesintisiz tek blok kartlar için yerleşim: her kayıt için başlangıç/bitiş dakikası,
  // çakışan kayıtlar (farklı berberler) yan yana şeritlere (lane) bölünür.
  // 45 dk veya 15 dk katları olan işlemlerde Math.ceil((Number(duration) || 30) / 30) ile tam slot sayısı hesaplanır.
  const timelineBlockLayout = useMemo(() => {
    const items = timelineAppointments
      .map((apt) => {
        const startM = timeToMinutes(apt.time);
        const duration = Number(apt.totalDuration) || 30;
        const slotCount = Math.ceil(duration / 30);
        const visualEndM = startM + slotCount * 30;
        return {
          id: apt.id,
          startM,
          endM: visualEndM,
          slotCount,
          duration,
        };
      })
      .sort((a, b) => a.startM - b.startM || b.endM - a.endM);

    const layout = new Map<
      string,
      {
        startM: number;
        endM: number;
        slotCount: number;
        duration: number;
        lane: number;
        lanes: number;
      }
    >();
    let cluster: {
      id: string;
      startM: number;
      endM: number;
      slotCount: number;
      duration: number;
      lane: number;
    }[] = [];
    let laneEnds: number[] = [];
    let clusterEnd = -1;

    const flush = () => {
      const lanes = Math.max(1, laneEnds.length);
      cluster.forEach((c) =>
        layout.set(c.id, {
          startM: c.startM,
          endM: c.endM,
          slotCount: c.slotCount,
          duration: c.duration,
          lane: c.lane,
          lanes,
        })
      );
      cluster = [];
      laneEnds = [];
    };

    items.forEach((it) => {
      if (cluster.length > 0 && it.startM >= clusterEnd) flush();
      let lane = laneEnds.findIndex((end) => end <= it.startM);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(it.endM);
      } else {
        laneEnds[lane] = it.endM;
      }
      cluster.push({ ...it, lane });
      clusterEnd = Math.max(cluster.length === 1 ? it.endM : clusterEnd, it.endM);
    });
    if (cluster.length > 0) flush();

    return layout;
  }, [timelineAppointments]);

  // 30 dk = 64px (h-16). Kart, başladığı satırdan slotCount * 64px kadar aşağı tek parça uzanır:
  // 15 veya 30 dk = 1 slot (64px), 45 veya 60 dk = 2 slot (128px), 75 veya 90 dk = 3 slot (192px).
  const TIMELINE_SLOT_PX = 64;
  const getTimelineBlockStyle = (id: string, slotTime: string): React.CSSProperties => {
    const info = timelineBlockLayout.get(id);
    const slotM = timeToMinutes(slotTime);
    const startM = info?.startM ?? slotM;
    const duration = info?.duration ?? 30;
    const slotCount = info?.slotCount ?? Math.ceil((Number(duration) || 30) / 30);
    const lane = info?.lane ?? 0;
    const lanes = info?.lanes ?? 1;
    const offsetPx = Math.max(0, Math.floor((startM - slotM) / 30)) * TIMELINE_SLOT_PX;
    const heightPx = slotCount * TIMELINE_SLOT_PX;
    return {
      position: "absolute",
      top: `${2 + offsetPx}px`,
      height: `calc(${heightPx}px - 4px)`,
      left: lanes > 1 ? `calc(${(lane / lanes) * 100}% + ${lane > 0 ? 2 : 0}px)` : 0,
      right: lanes > 1 ? `calc(${((lanes - lane - 1) / lanes) * 100}% + ${lane < lanes - 1 ? 2 : 0}px)` : 0,
      zIndex: 10,
    };
  };

  // Timeline kartı için kapladığı dilim/şerit bilgisi (memo'lu kartlara sadece ilkel değerler geçer)
  const getTimelineCardGeometry = (id: string, slotTime: string) => {
    const info = timelineBlockLayout.get(id);
    const slotM = timeToMinutes(slotTime);
    const startM = info?.startM ?? slotM;
    const duration = info?.duration ?? 30;
    const slotCount = info?.slotCount ?? Math.ceil((Number(duration) || 30) / 30);
    return {
      offsetPx: Math.max(0, Math.floor((startM - slotM) / 30)) * TIMELINE_SLOT_PX,
      heightPx: slotCount * TIMELINE_SLOT_PX,
      slotCount,
      lane: info?.lane ?? 0,
      lanes: info?.lanes ?? 1,
    };
  };

  // Memo'lu timeline kartları için SABİT (referansı değişmeyen) aksiyon fonksiyonları.
  // En güncel bağımlılıklar ref üzerinden okunur; böylece kartlar gereksiz yere yeniden render olmaz.
  const timelineActionsRef = useRef({
    confirmAppointment,
    markAppointmentCompleted,
    handleCancelByAdmin,
    triggerToast,
    runWithUpdatingLock,
  });
  timelineActionsRef.current = {
    confirmAppointment,
    markAppointmentCompleted,
    handleCancelByAdmin,
    triggerToast,
    runWithUpdatingLock,
  };

  const handleTimelineOpen = useCallback((apt: Appointment) => {
    if (dragMovedRef.current) return;
    setSelectedDetailApt(apt);
  }, []);

  const handleTimelineConfirm = useCallback((apt: Appointment, isBlacklistApt: boolean) => {
    const { confirmAppointment: confirm, triggerToast: toast, runWithUpdatingLock: lock } = timelineActionsRef.current;
    void lock(apt.id, () => {
      confirm(apt.id);
      if (isBlacklistApt) {
        toast(
          `${apt.customerName} — Kapora Alındı & Onaylandı ✅`,
          "Kapora ödemesi doğrulandı ve randevu kesinleşti.",
          "success"
        );
      } else {
        toast(`${apt.customerName} — Onaylandı ✅`, "Randevu onaylandı.", "success");
      }
    });
  }, []);

  const handleTimelineComplete = useCallback((apt: Appointment) => {
    const { markAppointmentCompleted: complete, triggerToast: toast, runWithUpdatingLock: lock } = timelineActionsRef.current;
    void lock(apt.id, () => {
      complete(apt.id);
      toast("Randevu Tamamlandı ✅", `${apt.customerName} geldi ve işlem tamamlandı.`, "success");
    });
  }, []);

  const handleTimelineMove = useCallback((apt: Appointment) => {
    setMobileRescheduleApt(apt);
  }, []);

  const handleTimelineCancel = useCallback((apt: Appointment) => {
    timelineActionsRef.current.handleCancelByAdmin(apt);
  }, []);

  // Normal Randevular sekmesinden Takvim sekmesindeki ilgili güne ve saate doğrudan geçiş
  const jumpToAppointmentOnCalendar = useCallback(
    (apt: Appointment) => {
      const aptDate = getAppointmentIsoDate(apt);
      if (aptDate === toStrictIsoDate(todayDay.id)) {
        setAdminDayMode("today");
      } else if (aptDate === toStrictIsoDate(tomorrowDay.id)) {
        setAdminDayMode("tomorrow");
      } else {
        setSelectedCalendarDayId(aptDate);
        setAdminDayMode("calendar");
      }
      setShowPastTimelineSlots(true);
      setBottomTab("calendar");
    },
    [todayDay.id, tomorrowDay.id]
  );

  const handleTimelineDragStart = useCallback((e: React.DragEvent, apt: Appointment) => {
    dragMovedRef.current = true;
    e.dataTransfer.setData("text/plain", apt.id);
    setDraggedApt(apt);
  }, []);

  const handleTimelineDragEnd = useCallback(() => {
    setDraggedApt(null);
    setTimeout(() => {
      dragMovedRef.current = false;
    }, 150);
  }, []);


  // Sürükle-Bırak (Drop) Olayı ve Çakışma Kontrolü
  const handleDropOnSlot = (targetTime: string) => {
    setDragOverSlotTime(null);
    if (!draggedApt) return;
    if (draggedApt.time === targetTime) {
      setDraggedApt(null);
      return;
    }

    const duration = Number(draggedApt.totalDuration) || 30;
    const slotCount = Math.ceil(duration / 30);
    const startM = timeToMinutes(targetTime);
    const endM = startM + duration;
    const blockedEndM = startM + slotCount * 30;
    const closeM = parseCloseTimeToMinutes(
      shopSettings?.closeTime,
      shopSettings?.openTime
    );

    if (endM > closeM) {
      triggerToast(
        "Kapanış Saati Sınırı! ⚠️",
        `Bu randevu süresi (${duration} dk) ile salonun kapanış saatini (${shopSettings.closeTime || "21:00"}) aşacağı için bu saate taşınamaz.`,
        "warning"
      );
      setDraggedApt(null);
      return;
    }

    // Hedef saat diliminde çakışma var mı? (Sadece seçili gündeki timelineAppointments içinde!)
    const hasCollision = timelineAppointments.some((a) => {
      if (a.id === draggedApt.id) return false;
      if (
        draggedApt.barberId !== "any" &&
        a.barberId !== "any" &&
        a.barberId !== draggedApt.barberId
      ) {
        return false;
      }
      const aStartM = timeToMinutes(a.time);
      const aDur = Number(a.totalDuration) || 30;
      const aSlotCount = Math.ceil(aDur / 30);
      const aEndM = Math.max(
        timeToMinutes(a.endTime || minutesToTime(aStartM + aDur)),
        aStartM + aSlotCount * 30
      );
      return startM < aEndM && blockedEndM > aStartM;
    });

    if (hasCollision) {
      triggerToast(
        "Çakışma Uyarısı! ⚠️",
        `${targetTime} saat dilimi ve randevu süresi (${duration} dk) boyunca başka bir randevu veya mola bulunduğu için bu saate taşınamaz.`,
        "warning"
      );
      setDraggedApt(null);
      return;
    }

    setDragConfirmModal({
      isOpen: true,
      appointment: draggedApt,
      targetTime,
    });
    setDraggedApt(null);
  };

  const handleHorizontalMoveRequest = useCallback(
    (apt: Appointment, targetBarberId: string, targetTime: string) => {
      const strictDate = toStrictIsoDate(currentTimelineDayId);
      const todayIso = toStrictIsoDate(todayDay.id);
      if (
        strictDate < todayIso ||
        (strictDate === todayIso && timeToMinutes(targetTime) + 30 <= nowMinutes)
      ) {
        triggerToast(
          "Geçmiş Saate Taşınamaz! ⚠️",
          "Geçmiş bir tarih veya saate randevu taşıyamazsınız.",
          "warning"
        );
        return;
      }

      if (apt.time === targetTime && apt.barberId === targetBarberId) {
        return;
      }

      const duration = Number(apt.totalDuration) || 30;
      const slotCount = Math.ceil(duration / 30);
      const startM = timeToMinutes(targetTime);
      const endM = startM + duration;
      const blockedEndM = startM + slotCount * 30;
      const targetBarber = realBarbers.find((b) => b.id === targetBarberId);
      const resolvedHours = resolveBarberWorkingHours(targetBarber, shopSettings);
      const closeM = parseCloseTimeToMinutes(
        resolvedHours.closeTime,
        resolvedHours.openTime
      );

      if (endM > closeM) {
        triggerToast(
          "Kapanış Saati Sınırı! ⚠️",
          `Bu randevu (${duration} dk) kapanış saatini (${resolvedHours.closeTime}) aştığı için ${targetTime} saatine taşınamaz.`,
          "warning"
        );
        return;
      }

      const hasCollision = appointments.some((a) => {
        if (a.id === apt.id) return false;
        if (a.status === "cancelled" || a.status === "no_show") return false;
        if (getAppointmentIsoDate(a) !== strictDate) return false;
        if (
          targetBarberId !== "any" &&
          a.barberId !== "any" &&
          a.barberId !== targetBarberId
        ) {
          return false;
        }
        const aStartM = timeToMinutes(a.time);
        const aDur = Number(a.totalDuration) || 30;
        const aSlotCount = Math.ceil(aDur / 30);
        const aEndM = Math.max(
          timeToMinutes(a.endTime || minutesToTime(aStartM + aDur)),
          aStartM + aSlotCount * 30
        );
        return startM < aEndM && blockedEndM > aStartM;
      });

      if (hasCollision) {
        triggerToast(
          "Çakışma Uyarısı! ⚠️",
          `${targetTime} saat diliminde başka bir randevu veya mola bulunduğu için bu saate taşınamaz.`,
          "warning"
        );
        return;
      }

      setDragConfirmModal({
        isOpen: true,
        appointment: apt,
        targetTime,
        targetBarberId,
      });
    },
    [currentTimelineDayId, todayDay.id, nowMinutes, realBarbers, shopSettings, appointments]
  );

  const handleConfirmDragReschedule = () => {
    if (!dragConfirmModal.appointment || !dragConfirmModal.targetTime) return;
    const apt = dragConfirmModal.appointment;
    const newTime = dragConfirmModal.targetTime;
    const targetBarberId = dragConfirmModal.targetBarberId;
    const targetBarber = targetBarberId
      ? realBarbers.find((b) => b.id === targetBarberId)
      : undefined;
    const isBarberChanged = Boolean(targetBarber && targetBarber.id !== apt.barberId);
    const isTimeChanged = apt.time !== newTime;
    const strictDate = toStrictIsoDate(currentTimelineDayId);
    const dayMeta = resolveDayMetadata(strictDate);

    void runWithUpdatingLock(apt.id, () => {
      if (isBarberChanged && targetBarber) {
        updateAppointmentBarber(
          apt.id,
          targetBarber.id,
          targetBarber.name,
          targetBarber.chairName
        );
      }
      if (isTimeChanged) {
        shiftAppointmentToEarlySlot(apt.id, newTime, strictDate, dayMeta.chipLabel);
      }
      setDragConfirmModal({ isOpen: false, appointment: null, targetTime: "" });

      if (isBarberChanged && isTimeChanged && targetBarber) {
        triggerToast(
          "Usta & Saat Güncellendi! 💈⏰",
          `${apt.customerName} randevusu ${targetBarber.name} ustaya ve saat ${newTime} dilimine taşındı.`,
          "success"
        );
      } else if (isBarberChanged && targetBarber) {
        triggerToast(
          "Usta Değiştirildi! 💈",
          `${apt.customerName} (${apt.time}) randevusu ${apt.barberName} ➔ ${targetBarber.name} olarak aktarıldı.`,
          "success"
        );
      } else {
        triggerToast(
          "Randevu Saati Güncellendi! ⏰",
          `${apt.customerName} adlı müşterinin randevusu saat ${newTime} olarak taşındı. Eski saat (${apt.time}) anında boşa çıkarıldı.`,
          "success"
        );
      }
    });
  };

  // Mola durumunu SADECE seçili günkü (appointment_date === selectedDate) randevular/kayıtlar dizisinden türet (Derived State)
  const isBreakActiveToday = useMemo(() => {
    const selectedDate = toStrictIsoDate(currentTimelineDayId);
    return appointments.some(
      (a) =>
        a.isBlockedSlot &&
        getAppointmentIsoDate(a) === selectedDate &&
        (a.blockReason?.toLowerCase().includes("mola") ||
          a.blockReason?.toLowerCase().includes("öğle") ||
          a.blockReason?.toLowerCase().includes("yemek") ||
          a.customerName?.toLowerCase().includes("mola"))
    );
  }, [appointments, currentTimelineDayId]);

  // Öğle Molası Korumalı Aç-Kapa (Çift Tıklama / Bug Engelli)
  const handleToggleBreakSecure = () => {
    if (isTogglingBreak || updatingId === "break-toggle") return;
    setIsTogglingBreak(true);

    void runWithUpdatingLock("break-toggle", () => {
      const willEnable = !isBreakActiveToday;
      toggleShopBreak(toStrictIsoDate(currentTimelineDayId));

      triggerToast(
        willEnable ? "Öğle Molası Başlatıldı 🍽️" : "Öğle Molası Kaldırıldı ✅",
        willEnable
          ? `Saat ${shopSettings.breakStart || "13:00"} - ${shopSettings.breakEnd || "14:00"} arası seçili gün için randevulara kapatıldı.`
          : "Mola kaldırıldı. İlgili saatler takvimde anında tekrar randevuya açıldı.",
        "success"
      );
    }).finally(() => {
      setTimeout(() => {
        setIsTogglingBreak(false);
      }, 300);
    });
  };

  const handleOpenRemoveBlacklistModal = (
    phone: string,
    customerName: string
  ) => {
    setRemoveBlacklistModal({
      isOpen: true,
      phone,
      customerName,
    });
  };

  const handleConfirmRemoveBlacklist = () => {
    if (!removeBlacklistModal.phone) return;
    removeFromBlacklist(removeBlacklistModal.phone);
    const targetName =
      removeBlacklistModal.customerName || removeBlacklistModal.phone;
    setRemoveBlacklistModal({ isOpen: false, phone: "", customerName: "" });
    triggerToast(
      "Kara Listeden Çıkarıldı",
      `${targetName} başarıyla kara listeden kaldırıldı.`,
      "success"
    );
  };

  // Usta & Hizmet Yönetimi Yardımcıları
  const startEditBarber = (b: Barber) => {
    setEditingBarberId(b.id);
    setEditBarberName(b.name);
    setEditBarberRole(b.role);
    setEditBarberChair(b.chairName);
    setEditBarberPhone(b.phone || "");
    setEditBarberWhatsappInstance(b.whatsappInstance || "");
    setEditBarberExp(b.experience);
    setEditBarberBadge(b.badge || "");
    const priceMap: Record<string, string> = {};
    services.forEach((srv) => {
      const customVal = b.customPrices?.[srv.id];
      priceMap[srv.id] =
        customVal !== undefined && Number(customVal) > 0
          ? String(customVal)
          : Number(srv.price) > 0
          ? String(srv.price)
          : "";
    });
    setEditBarberPrices(priceMap);
  };

  const handleSaveBarber = (b: Barber) => {
    if (!editBarberName.trim()) return;
    const cleanedCustomPrices: Record<string, number> = {};
    services.forEach((srv) => {
      const raw = editBarberPrices[srv.id];
      if (raw !== undefined && raw.trim() !== "") {
        const num = Number(raw);
        if (!Number.isNaN(num) && num > 0 && num !== srv.price) {
          cleanedCustomPrices[srv.id] = num;
        }
      }
    });

    const words = editBarberName.trim().split(" ");
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
        : editBarberName.trim().slice(0, 2).toUpperCase();

    updateBarber(b.id, {
      name: editBarberName.trim(),
      role: editBarberRole.trim(),
      chairName: editBarberChair.trim(),
      phone: editBarberPhone.trim() || undefined,
      whatsappInstance: b.isAnyOption
        ? undefined
        : editBarberWhatsappInstance.trim() || undefined,
      experience: editBarberExp.trim(),
      badge: editBarberBadge.trim() || undefined,
      initials: b.isAnyOption ? "VIP" : initials,
      customPrices: cleanedCustomPrices,
    });

    setEditingBarberId(null);
    triggerToast("Usta Bilgileri Güncellendi", `${editBarberName} kaydedildi.`, "success");
  };

  const handleCreateBarber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBarberName.trim() || !newBarberChair.trim()) return;
    const words = newBarberName.trim().split(" ");
    const initials =
      words.length >= 2
        ? `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase()
        : newBarberName.trim().slice(0, 2).toUpperCase();

    addBarber({
      name: newBarberName.trim(),
      role: newBarberRole.trim() || "Usta Berber",
      chairName: newBarberChair.trim(),
      phone: newBarberPhone.trim() || undefined,
      rating: 4.95,
      reviewCount: 50,
      experience: "10 Yıl Deneyim",
      earliestSlot: newBarberChair.trim(),
      specialties: ["Saç Kesimi", "Sakal Tıraşı"],
      badge: "VIP Uzman",
      avatarGradient: "from-[#3b281c] via-[#261a12] to-[#131316]",
      initials,
      commissionRate: 50,
      customPrices: {},
      workingHours: resolveBarberWorkingHours(null, shopSettings),
      activeDays: resolveBarberActiveDays(null, shopSettings),
      serviceIds: services.map((s) => s.id),
    });

    setNewBarberName("");
    setNewBarberChair(`VIP Koltuk #${barbers.length + 1}`);
    setNewBarberPhone("");
    triggerToast("Yeni Usta Eklendi", `${newBarberName} kadroya eklendi.`, "success");
  };

  const startEditService = (srv: Service) => {
    setEditingServiceId(srv.id);
    setEditName(srv.name);
    setEditDesc(srv.description);
    setEditPrice(
      typeof srv.price === "number" && !Number.isNaN(srv.price) && srv.price > 0
        ? String(srv.price)
        : ""
    );
    setEditDuration(srv.duration);
  };

  const handleSaveService = (id: string) => {
    if (!editName.trim()) return;
    const trimmedPrice = editPrice.trim();
    const parsedPrice = trimmedPrice === "" ? null : Number(trimmedPrice);
    const finalPrice =
      parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0
        ? parsedPrice
        : null;

    updateService(id, {
      name: editName.trim(),
      description: editDesc.trim(),
      price: finalPrice,
      duration: Math.max(5, Number(editDuration) || 15),
    });
    setEditingServiceId(null);
    triggerToast("Hizmet Güncellendi", `${editName} kaydedildi.`, "success");
  };

  const handleCreateService = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newServiceName.trim()) return;
    const trimmedPrice = newServicePrice.trim();
    const parsedPrice = trimmedPrice === "" ? null : Number(trimmedPrice);
    const finalPrice =
      parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0
        ? parsedPrice
        : null;
    const durNum = Math.max(5, Number(newServiceDuration) || 30);

    addService({
      name: newServiceName.trim(),
      description: "Profesyonel saç ve bakım işlemi.",
      price: finalPrice,
      duration: durNum,
      category: "hair",
      popular: true,
    });

    setNewServiceName("");
    setNewServicePrice("");
    setNewServiceDuration("30");
    triggerToast("Yeni Hizmet Eklendi", `${newServiceName} eklendi.`, "success");
  };

  // Randevu Listesi ve Gün Gün Ayrım Hesaplamaları (09:00 -> 21:00 Kronolojik Sıralama)
  const sortChronologically = useCallback((list: Appointment[]) => {
    return [...list].sort((a, b) => {
      const dayA = getAppointmentIsoDate(a);
      const dayB = getAppointmentIsoDate(b);
      if (dayA !== dayB) {
        return dayA.localeCompare(dayB);
      }
      return timeToMinutes(a.time) - timeToMinutes(b.time);
    });
  }, []);

  // Saati veya günü geçmiş randevu kontrolü:
  // Randevunun bitiş zamanını (başlangıç + süre veya başlangıç + 30 dk) şu anki gerçek zaman ile karşılaştırır.
  const isAppointmentPast = useCallback(
    (appointment: Appointment): boolean => {
      const todayIso = toStrictIsoDate(todayDay.id);
      const aptDate = getAppointmentIsoDate(appointment);
      if (!aptDate) return false;
      if (aptDate < todayIso) return true;
      if (aptDate > todayIso) return false;

      const startM = timeToMinutes(appointment.appointment_time || appointment.time);
      const dur = Number(appointment.totalDuration) || 30;
      const computedEndM = startM + dur;
      const rawEndM =
        appointment.endTime && !String(appointment.endTime).includes("NaN")
          ? timeToMinutes(appointment.endTime)
          : computedEndM;
      const endM =
        Number.isFinite(rawEndM) && rawEndM > startM ? rawEndM : startM + 30;
      return endM <= nowMinutes;
    },
    [todayDay.id, nowMinutes]
  );

  // Ciroya dahil edilecek randevu kontrolü:
  // Durumu completed olanlar VEYA durumu confirmed/upcoming kalmış olsa bile saati geçtiği için Geçmiş'e düşenler (cancelled/no_show hariç).
  const isCountedInRevenue = useCallback(
    (apt: Appointment): boolean => {
      if (apt.isBlockedSlot) return false;
      if (
        apt.status === "cancelled" ||
        apt.status === "no_show" ||
        apt.status === "pending"
      ) {
        return false;
      }
      return apt.status === "completed" || isAppointmentPast(apt);
    },
    [isAppointmentPast]
  );

  const activeAppointments = useMemo(
    () =>
      sortChronologically(
        appointments.filter(
          (apt) =>
            (apt.status === "pending" ||
              apt.status === "confirmed" ||
              apt.status === "upcoming") &&
            !isAppointmentPast(apt)
        )
      ),
    [appointments, sortChronologically, isAppointmentPast]
  );

  const historyAppointments = useMemo(
    () =>
      sortChronologically(
        appointments.filter(
          (apt) =>
            !apt.isBlockedSlot &&
            (apt.status === "completed" ||
              apt.status === "no_show" ||
              apt.status === "cancelled" ||
              isAppointmentPast(apt))
        )
      ),
    [appointments, sortChronologically, isAppointmentPast]
  );

  const completedRevenue = useMemo(
    () =>
      appointments
        .filter((apt) => isCountedInRevenue(apt))
        .reduce((sum, apt) => sum + (Number(apt.totalPrice) || 0), 0),
    [appointments, isCountedInRevenue]
  );

  // 👥 PERSONEL / KOLTUK BAZLI CİRO HESAPLAMA (GÜNLÜK & AYLIK)
  const staffRevenueStats = useMemo(() => {
    const todayIso = toStrictIsoDate(todayDay.id);
    const currentMonthPrefix = todayIso.substring(0, 7); // "YYYY-MM"

    // Tamamlanan veya saati geçtiği için otomatik Geçmiş'e düşen onaylı randevuların cirosunu hesapla (cancelled/no_show hariç)
    const completedApts = appointments.filter((a) => isCountedInRevenue(a));

    return realBarbers.map((b) => {
      const barberCompleted = completedApts.filter(
        (a) =>
          a.barberId === b.id ||
          a.barberName.toLowerCase().includes(b.name.toLowerCase())
      );

      const todayApts = barberCompleted.filter(
        (a) => getAppointmentIsoDate(a) === todayIso
      );
      const todayRevenue = todayApts.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );

      const monthApts = barberCompleted.filter((a) => {
        const resolved = getAppointmentIsoDate(a);
        return resolved.startsWith(currentMonthPrefix);
      });
      const monthRevenue = monthApts.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );

      const totalRevenue = barberCompleted.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );

      return {
        barber: b,
        todayRevenue,
        todayCount: todayApts.length,
        monthRevenue,
        monthCount: monthApts.length,
        totalRevenue,
        totalCount: barberCompleted.length,
      };
    });
  }, [realBarbers, appointments, todayDay.id, isCountedInRevenue]);

  // 📊 KAPSAMLI CİRO & RANDEVU ANALİTİĞİ (Sadece mevcut randevu verilerinden salt-okunur hesaplanır)
  const revenueAnalytics = useMemo(() => {
    const todayIso = toStrictIsoDate(todayDay.id);
    const currentMonthPrefix = todayIso.substring(0, 7); // "YYYY-MM"

    // Türkiye haftası: Pazartesi - Pazar
    const [y, m, d] = todayIso.split("-").map(Number);
    const refDate = new Date(y, (m || 1) - 1, d || 1);
    const dow = refDate.getDay(); // 0=Pazar ... 6=Cmt
    const diffToMonday = dow === 0 ? 6 : dow - 1;
    const mondayDate = new Date(y, (m || 1) - 1, (d || 1) - diffToMonday);
    const sundayDate = new Date(y, (m || 1) - 1, (d || 1) - diffToMonday + 6);
    const fmtIso = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
        dt.getDate()
      ).padStart(2, "0")}`;
    const weekStartIso = fmtIso(mondayDate);
    const weekEndIso = fmtIso(sundayDate);

    const realAppointments = appointments.filter((a) => !a.isBlockedSlot);

    const isInPeriod = (apt: Appointment, period: RevenuePeriodFilter): boolean => {
      if (period === "all") return true;
      const iso = getAppointmentIsoDate(apt);
      if (!iso) return false;
      if (period === "today") return iso === todayIso;
      if (period === "week") return iso >= weekStartIso && iso <= weekEndIso;
      if (period === "month") return iso.startsWith(currentMonthPrefix);
      return true;
    };

    const isActiveUpcoming = (apt: Appointment): boolean =>
      (apt.status === "pending" ||
        apt.status === "confirmed" ||
        apt.status === "upcoming") &&
      !isAppointmentPast(apt);

    const summarizePeriod = (period: RevenuePeriodFilter) => {
      const scoped = realAppointments.filter((a) => isInPeriod(a, period));
      const completed = scoped.filter((a) => isCountedInRevenue(a));
      const active = scoped.filter((a) => isActiveUpcoming(a));
      const cancelled = scoped.filter((a) => a.status === "cancelled");
      const noShow = scoped.filter((a) => a.status === "no_show");

      const revenue = completed.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );
      const expectedRevenue = active.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );

      return {
        totalBooked: scoped.length,
        completedCount: completed.length,
        activeCount: active.length,
        cancelledCount: cancelled.length,
        noShowCount: noShow.length,
        revenue,
        expectedRevenue,
        scoped,
        completed,
        active,
      };
    };

    const periods = {
      today: summarizePeriod("today"),
      week: summarizePeriod("week"),
      month: summarizePeriod("month"),
      all: summarizePeriod("all"),
    };

    const selected = periods[revenuePeriod];
    const avgTicket =
      selected.completedCount > 0
        ? Math.round(selected.revenue / selected.completedCount)
        : 0;
    const completionRate =
      selected.totalBooked > 0
        ? Math.round((selected.completedCount / selected.totalBooked) * 100)
        : 0;
    const onlineCount = selected.scoped.filter(
      (a) => a.bookingSource !== "phone"
    ).length;
    const phoneCount = selected.scoped.filter(
      (a) => a.bookingSource === "phone"
    ).length;

    // En çok tercih edilen hizmetler (iptal ve gelmeyenler hariç)
    const serviceMap = new Map<string, { name: string; count: number; revenue: number }>();
    selected.scoped
      .filter((a) => a.status !== "cancelled" && a.status !== "no_show")
      .forEach((apt) => {
        const list = Array.isArray(apt.services) ? apt.services : [];
        list.forEach((svc) => {
          const svcName = (svc?.name || "").trim();
          if (!svcName) return;
          const prev = serviceMap.get(svcName) || {
            name: svcName,
            count: 0,
            revenue: 0,
          };
          prev.count += 1;
          prev.revenue += Number(svc?.price) || 0;
          serviceMap.set(svcName, prev);
        });
      });

    const topServices = Array.from(serviceMap.values())
      .sort((a, b) => b.count - a.count || b.revenue - a.revenue)
      .slice(0, 5);

    // Personel bazlı seçili dönem + hakediş hesaplama
    const totalPeriodRevenue = selected.revenue;
    const staffBreakdown = realBarbers.map((b) => {
      const matchesBarber = (a: Appointment) =>
        a.barberId === b.id ||
        a.barberName.toLowerCase().includes(b.name.toLowerCase());

      const periodScoped = selected.scoped.filter(matchesBarber);
      const periodCompleted = selected.completed.filter(matchesBarber);
      const periodActive = selected.active.filter(matchesBarber);
      const periodRevenue = periodCompleted.reduce(
        (sum, a) => sum + (Number(a.totalPrice) || 0),
        0
      );

      const staffAll = staffRevenueStats.find((s) => s.barber.id === b.id);
      const commissionRate =
        typeof b.commissionRate === "number" && Number.isFinite(b.commissionRate)
          ? Math.max(0, Math.min(100, b.commissionRate))
          : 100;
      const periodCommission = Math.round(
        periodRevenue * (commissionRate / 100)
      );
      const periodShopShare = Math.max(0, periodRevenue - periodCommission);
      const sharePercent =
        totalPeriodRevenue > 0
          ? Math.round((periodRevenue / totalPeriodRevenue) * 100)
          : 0;

      return {
        barber: b,
        commissionRate,
        periodRevenue,
        periodCommission,
        periodShopShare,
        periodCompletedCount: periodCompleted.length,
        periodActiveCount: periodActive.length,
        periodTotalBooked: periodScoped.length,
        sharePercent,
        todayRevenue: staffAll?.todayRevenue ?? 0,
        todayCount: staffAll?.todayCount ?? 0,
        monthRevenue: staffAll?.monthRevenue ?? 0,
        monthCount: staffAll?.monthCount ?? 0,
        totalRevenue: staffAll?.totalRevenue ?? 0,
        totalCount: staffAll?.totalCount ?? 0,
      };
    });

    return {
      periods,
      selected,
      avgTicket,
      completionRate,
      onlineCount,
      phoneCount,
      topServices,
      staffBreakdown,
    };
  }, [
    appointments,
    realBarbers,
    todayDay.id,
    revenuePeriod,
    isCountedInRevenue,
    isAppointmentPast,
    staffRevenueStats,
  ]);

  // Canlı Günlük Özet Şeridi (Mini Dashboard) Metrikleri
  const todaySummaryMetrics = useMemo(() => {
    const todayIso = toStrictIsoDate(todayDay.id);
    const todayAllApts = appointments.filter(
      (a) =>
        !a.isBlockedSlot &&
        getAppointmentIsoDate(a) === todayIso &&
        a.status !== "cancelled" &&
        a.status !== "no_show"
    );
    const revenue = todayAllApts.reduce(
      (sum, a) => sum + (Number(a.totalPrice) || 0),
      0
    );
    return {
      revenue,
      appointmentCount: todayAllApts.length,
      activeBarbersCount: realBarbers.length,
    };
  }, [appointments, todayDay.id, realBarbers.length]);

  // Her Gün İçin Bekleyen Randevu Sayısı Rozeti (Badge) Hesaplayıcı
  const getPendingCountForDay = useCallback(
    (targetDayId: string) => {
      const normalizedTarget = toStrictIsoDate(targetDayId);
      return activeAppointments.filter(
        (apt) =>
          !apt.isBlockedSlot &&
          getAppointmentIsoDate(apt) === normalizedTarget
      ).length;
    },
    [activeAppointments]
  );

  const todayPendingCount = useMemo(
    () => getPendingCountForDay(todayDay.id),
    [getPendingCountForDay, todayDay.id]
  );

  const tomorrowPendingCount = useMemo(
    () => getPendingCountForDay(tomorrowDay.id),
    [getPendingCountForDay, tomorrowDay.id]
  );

  const otherDaysPendingCount = useMemo(
    () =>
      activeAppointments.filter((apt) => {
        if (apt.isBlockedSlot) return false;
        const dId = getAppointmentIsoDate(apt);
        return (
          dId !== toStrictIsoDate(todayDay.id) &&
          dId !== toStrictIsoDate(tomorrowDay.id)
        );
      }).length,
    [activeAppointments, todayDay.id, tomorrowDay.id]
  );

  const allPendingCount = useMemo(
    () => activeAppointments.filter((apt) => !apt.isBlockedSlot).length,
    [activeAppointments]
  );

  // Seçili Gün Filtresi (Varsayılan: Bugün — YYYY-MM-DD birebir eşleşme)
  const activeTargetDayId: string | null = useMemo(() => {
    if (adminDayMode === "today") return toStrictIsoDate(todayDay.id);
    if (adminDayMode === "tomorrow") return toStrictIsoDate(tomorrowDay.id);
    if (adminDayMode === "calendar") return toStrictIsoDate(selectedCalendarDayId);
    return null; // "all" (Tümü)
  }, [adminDayMode, todayDay.id, tomorrowDay.id, selectedCalendarDayId]);

  const activeTargetDayMeta = useMemo(
    () => (activeTargetDayId ? resolveDayMetadata(activeTargetDayId) : null),
    [activeTargetDayId]
  );

  const dayFilteredActiveAppointments = useMemo(() => {
    if (!activeTargetDayId) return activeAppointments;
    const selectedDate = toStrictIsoDate(activeTargetDayId);
    return activeAppointments.filter(
      (apt) => getAppointmentIsoDate(apt) === selectedDate
    );
  }, [activeAppointments, activeTargetDayId]);

  const dayFilteredHistoryAppointments = useMemo(() => {
    if (!activeTargetDayId) return historyAppointments;
    const selectedDate = toStrictIsoDate(activeTargetDayId);
    return historyAppointments.filter(
      (apt) => getAppointmentIsoDate(apt) === selectedDate
    );
  }, [historyAppointments, activeTargetDayId]);

  const dayEarlyBackupAppointments = useMemo(() => {
    return dayFilteredActiveAppointments.filter(
      (apt) =>
        apt.canComeEarly &&
        !isAppointmentPast(apt) &&
        (apt.status === "upcoming" ||
          apt.status === "confirmed" ||
          apt.status === "pending")
    );
  }, [dayFilteredActiveAppointments, isAppointmentPast]);

  const displayedAppointments = useMemo(() => {
    let baseList = dayFilteredActiveAppointments;
    if (appointmentFilter === "early_backup") baseList = dayEarlyBackupAppointments;
    if (appointmentFilter === "history") baseList = dayFilteredHistoryAppointments;

    if (adminStaffFilter === "all") return baseList;

    return baseList.filter((apt) => {
      if (apt.isBlockedSlot) return true;
      return (
        apt.barberId === adminStaffFilter ||
        (apt.barberName &&
          apt.barberName.toLowerCase().includes(adminStaffFilter.toLowerCase()))
      );
    });
  }, [
    appointmentFilter,
    adminStaffFilter,
    dayFilteredActiveAppointments,
    dayEarlyBackupAppointments,
    dayFilteredHistoryAppointments,
  ]);

  // =====================================================================
  // YENİ LIGHT MODE RANDEVU TAKVİMİ HESAPLAMALARI VE AKSİYONLARI
  // =====================================================================
  const selectCalendarIsoDate = useCallback(
    (rawIso: string) => {
      const cleanIso = toStrictIsoDate(rawIso);
      if (!cleanIso) return;
      const tIso = toStrictIsoDate(todayDay.id);
      const tmIso = toStrictIsoDate(tomorrowDay.id);
      setSelectedCalendarDayId(cleanIso);
      if (cleanIso === tIso) {
        setAdminDayMode("today");
      } else if (cleanIso === tmIso) {
        setAdminDayMode("tomorrow");
      } else {
        setAdminDayMode("calendar");
      }
    },
    [todayDay.id, tomorrowDay.id]
  );

  const stepCalendarDate = useCallback(
    (deltaDays: number) => {
      const baseIso = toStrictIsoDate(currentTimelineDayId);
      const nextIso = addDaysToIsoDate(baseIso, deltaDays);
      selectCalendarIsoDate(nextIso);
    },
    [currentTimelineDayId, selectCalendarIsoDate]
  );

  // BUGÜN ve BU HAFTA Özet Kartı Sayıları (Onaylanan vs Bekleyen)
  const calendarSummaryCounts = useMemo(() => {
    const todayIso = toStrictIsoDate(todayDay.id);
    const [y, m, d] = todayIso.split("-").map(Number);
    const refDate = new Date(y, (m || 1) - 1, d || 1);
    const dow = refDate.getDay();
    const diffToMonday = dow === 0 ? 6 : dow - 1;
    const mondayDate = new Date(y, (m || 1) - 1, (d || 1) - diffToMonday);
    const sundayDate = new Date(y, (m || 1) - 1, (d || 1) - diffToMonday + 6);
    const fmt = (dt: Date) =>
      `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(dt.getDate()).padStart(2, "0")}`;
    const weekStartIso = fmt(mondayDate);
    const weekEndIso = fmt(sundayDate);

    let todayApproved = 0;
    let todayPending = 0;
    let weekApproved = 0;
    let weekPending = 0;

    appointments.forEach((apt) => {
      if (apt.isBlockedSlot) return;
      if (apt.status === "cancelled" || apt.status === "no_show") return;
      const iso = getAppointmentIsoDate(apt);
      if (!iso) return;

      const isPending = apt.status === "pending";
      const isApproved =
        apt.status === "confirmed" ||
        apt.status === "upcoming" ||
        apt.status === "completed";

      if (iso === todayIso) {
        if (isPending) todayPending += 1;
        else if (isApproved) todayApproved += 1;
      }

      if (iso >= weekStartIso && iso <= weekEndIso) {
        if (isPending) weekPending += 1;
        else if (isApproved) weekApproved += 1;
      }
    });

    return {
      todayApproved,
      todayPending,
      weekApproved,
      weekPending,
      weekTotal: weekApproved + weekPending,
    };
  }, [appointments, todayDay.id]);

  // Takvimde gösterilecek ustalar (Tüm Personel veya seçili tek usta)
  const visibleCalendarBarbers = useMemo(() => {
    const base = realBarbers.length > 0 ? realBarbers : barbers;
    if (adminStaffFilter === "all") return base;
    const filtered = base.filter((b) => b.id === adminStaffFilter);
    return filtered.length > 0 ? filtered : base;
  }, [realBarbers, barbers, adminStaffFilter]);

  // Seçili güne ait tüm randevu ve mola kayıtları
  const selectedDayCalendarAppointments = useMemo(() => {
    const targetIso = toStrictIsoDate(currentTimelineDayId);
    return appointments.filter((a) => getAppointmentIsoDate(a) === targetIso);
  }, [appointments, currentTimelineDayId]);

  // Liste görünümü seçildiğinde personel + müşteri araması uygulanmış kronolojik liste
  const filteredCalendarListAppointments = useMemo(() => {
    const q = calendarCustomerQuery.trim().toLocaleLowerCase("tr-TR");
    const qDigits = calendarCustomerQuery.replace(/\D/g, "");
    return sortChronologically(
      selectedDayCalendarAppointments.filter((a) => {
        if (a.status === "cancelled" || a.status === "no_show") return false;
        if (
          adminStaffFilter !== "all" &&
          !a.isBlockedSlot &&
          a.barberId !== adminStaffFilter
        ) {
          return false;
        }
        if (!q && !qDigits) return true;
        if (a.isBlockedSlot) return false;
        const nameMatch =
          q.length > 0 &&
          (a.customerName || "").toLocaleLowerCase("tr-TR").includes(q);
        const phoneMatch =
          qDigits.length >= 2 &&
          (a.customerPhone || "").replace(/\D/g, "").includes(qDigits);
        return nameMatch || phoneMatch;
      })
    );
  }, [
    selectedDayCalendarAppointments,
    adminStaffFilter,
    calendarCustomerQuery,
    sortChronologically,
  ]);

  const handleCopyOrShareShopLink = useCallback(async () => {
    const url = getShopBookingUrl(currentShop.slug);
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
      setCopiedTopWaLink(true);
      triggerToast(
        "WhatsApp Randevu Linki Kopyalandı!",
        url,
        "whatsapp"
      );
      setTimeout(() => setCopiedTopWaLink(false), 2200);
    } catch {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({
            title: `${currentShop.name} Randevu Linki`,
            url,
          });
        } catch {
          // share cancelled
        }
      }
    }
  }, [currentShop.slug, currentShop.name]);

  const openQuickCreateModal = useCallback(
    (opts: {
      mode: QuickCreateMode;
      dateIso?: string;
      time?: string;
      barberId?: string;
      allowBlockTab?: boolean;
    }) => {
      const targetDate =
        opts.dateIso || toStrictIsoDate(currentTimelineDayId) || todayIsoStr;
      const defaultBarber =
        opts.barberId ||
        (adminStaffFilter !== "all" ? adminStaffFilter : realBarbers[0]?.id);
      setQuickCreateModal({
        open: true,
        mode: opts.mode,
        dateIso: targetDate,
        time: opts.time,
        barberId: defaultBarber,
        allowBlockTab: Boolean(opts.allowBlockTab),
      });
    },
    [currentTimelineDayId, todayIsoStr, adminStaffFilter, realBarbers]
  );

  const handleQuickCreateModalAppointment = useCallback(
    (
      payload: Omit<
        Appointment,
        "id" | "appointmentCode" | "verificationCode"
      >,
      options: { sendWhatsApp: boolean; servicesSummary: string }
    ) => {
      const created = addAppointment(payload);

      if (options.sendWhatsApp && created.cancel_token) {
        const currentOrigin =
          typeof window !== "undefined" ? window.location.origin : undefined;
        void fetch("/api/manual-booking-whatsapp", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            shopSlug: currentShop.slug,
            shopName: currentShop.name,
            customerName: created.customerName,
            customerPhone: created.customerPhone,
            barberId: created.barberId,
            barberName: created.barberName,
            appointmentDate: created.date || created.dayId,
            dateLabel: created.dateLabel,
            time: created.time,
            servicesSummary: options.servicesSummary,
            cancelToken: created.cancel_token,
            origin: currentOrigin,
            appointment: created,
          }),
        })
          .then((r) => r.json().catch(() => null))
          .then((res) => {
            if (res && !res.sent && !res.skipped && !res.blocked) {
              triggerToast(
                "Randevu Kaydedildi — WhatsApp Uyarısı",
                "Randevu oluşturuldu ancak WhatsApp onay mesajı şu an iletilemedi.",
                "warning"
              );
            }
          })
          .catch(() => {});
      }

      triggerToast(
        "Randevu Oluşturuldu ✅",
        `${created.customerName} • ${created.time} (${created.barberName})`,
        "success"
      );
    },
    [addAppointment, currentShop.slug, currentShop.name]
  );

  const handleCloseQuickCreateModal = useCallback(() => {
    setQuickCreateModal((prev) => ({ ...prev, open: false }));
  }, []);

  const quickCreateBarbers = useMemo(
    () => (realBarbers.length > 0 ? realBarbers : barbers),
    [realBarbers, barbers]
  );

  const handleQuickCreateModalBlock = useCallback(
    (params: {
      barberId: string;
      dayId: string;
      startTime: string;
      endTime: string;
      reason: string;
    }) => {
      const barber = realBarbers.find((b) => b.id === params.barberId);
      const strictDate = toStrictIsoDate(params.dayId);
      const dayMeta = resolveDayMetadata(strictDate);
      addBlockedTimeRange({
        dayId: strictDate,
        dateLabel: dayMeta.chipLabel,
        startTime: params.startTime,
        endTime: params.endTime,
        barberId: barber?.id || "any",
        barberName: barber?.name || "Tüm Salon",
        chairLabel: barber?.chairName || "Tüm Koltuklar",
        reason: params.reason,
      });
      triggerToast(
        "Saat Kapatıldı ⛔",
        `${barber?.name || "Personel"} için ${params.startTime} - ${params.endTime} kapatıldı.`,
        "success"
      );
    },
    [realBarbers, addBlockedTimeRange]
  );

  const handleNotificationSelectAppointment = useCallback(
    (apt: Appointment) => {
      const aptIso = getAppointmentIsoDate(apt);
      if (aptIso) {
        selectCalendarIsoDate(aptIso);
      }
      setBottomTab("calendar");
      if (apt.status !== "cancelled" && apt.status !== "no_show") {
        setTimeout(() => {
          setSelectedDetailApt(apt);
        }, 40);
      }
    },
    [selectCalendarIsoDate]
  );

  return (
    <AdminPinGate>
      <div className="admin-page-theme relative mx-auto max-w-5xl px-3 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-[calc(4rem+env(safe-area-inset-top))] sm:px-6 sm:pt-[calc(4.5rem+env(safe-area-inset-top))] touch-manipulation select-none">
        {/* SABİT TEK SATIR ÜST BAR (STICKY TOP HEADER — LIGHT & VIP DARK MODE) */}
        <header
          style={
            isDark
              ? {
                  backgroundColor: "rgba(17,16,19,0.95)",
                  borderColor: "rgba(223,195,158,0.18)",
                }
              : {
                  backgroundColor: "rgba(255,255,255,0.96)",
                  borderColor: "#E2E8F0",
                }
          }
          className="admin-light-keep fixed inset-x-0 top-0 z-[45] border-b pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] backdrop-blur-md"
        >
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
            {/* Sol: Menü / Geri İkonu (+ Dükkan Adı) */}
            <div className="flex items-center gap-2.5 min-w-0">
              {bottomTab !== "calendar" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (bottomTab === "other" && otherSubTab !== "hub") {
                      setOtherSubTab("hub");
                    } else {
                      setBottomTab("calendar");
                    }
                  }}
                  aria-label="Geri Dön"
                  title="Geri Dön"
                  style={
                    isDark
                      ? {
                          backgroundColor: "#1a1816",
                          borderColor: "rgba(255,255,255,0.12)",
                          color: "#fdf8f5",
                        }
                      : {
                          backgroundColor: "#FFFFFF",
                          borderColor: "#E2E8F0",
                          color: "#0F172A",
                        }
                  }
                  className="admin-light-keep flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:scale-95 cursor-pointer touch-manipulation"
                >
                  <ArrowLeft className="pointer-events-none h-4 w-4 stroke-[2.3]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setOtherSubTab("hub");
                    setBottomTab("other");
                  }}
                  aria-label="Yönetim Menüsü"
                  title="Salon Ayarları ve Menü"
                  style={
                    isDark
                      ? {
                          backgroundColor: "#1a1816",
                          borderColor: "rgba(255,255,255,0.12)",
                          color: "#fdf8f5",
                        }
                      : {
                          backgroundColor: "#FFFFFF",
                          borderColor: "#E2E8F0",
                          color: "#0F172A",
                        }
                  }
                  className="admin-light-keep flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition active:scale-95 cursor-pointer touch-manipulation"
                >
                  <Menu className="pointer-events-none h-4 w-4 stroke-[2.3]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setBottomTab("calendar")}
                className="min-w-0 overflow-hidden text-left cursor-pointer"
              >
                <span
                  className={`block truncate text-xs sm:text-sm font-extrabold tracking-tight ${
                    isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                  }`}
                >
                  {currentShop.name}
                </span>
              </button>
            </div>

            {/* Sağ: Güneş / Ay Tema Değiştirici + Bildirim Zili + Dükkan Profil İkonu */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                role="switch"
                aria-checked={isDark}
                aria-label={isDark ? "Aydınlık Moda Geç" : "Karanlık Moda Geç"}
                title={isDark ? "Aydınlık Moda Geç" : "Karanlık Moda Geç"}
                onClick={toggleTheme}
                style={
                  isDark
                    ? {
                        backgroundColor: "#1b1714",
                        borderColor: "rgba(223,195,158,0.38)",
                      }
                    : {
                        backgroundColor: "#F1F5F9",
                        borderColor: "#E2E8F0",
                      }
                }
                className="admin-light-keep relative inline-flex h-9 w-[66px] shrink-0 items-center justify-between rounded-full border px-1.5 shadow-inner transition-colors duration-200 active:scale-95 cursor-pointer"
              >
                {/* Kayan Aktif Daire */}
                <span
                  style={
                    isDark
                      ? {
                          backgroundColor: "#dfc39e",
                          transform: "translateX(28px)",
                        }
                      : {
                          backgroundColor: "#FFFFFF",
                          transform: "translateX(0px)",
                        }
                  }
                  className="admin-light-keep pointer-events-none absolute left-1 top-1 h-[26px] w-[26px] rounded-full shadow-sm transition-transform duration-200 ease-out"
                />

                {/* Sol: Güneş İkonu */}
                <span className="relative z-10 flex h-6 w-6 items-center justify-center">
                  <Sun
                    className={`h-3.5 w-3.5 transition-colors duration-200 ${
                      !isDark
                        ? "text-amber-500 stroke-[2.5]"
                        : "text-stone-500 stroke-[2]"
                    }`}
                  />
                </span>

                {/* Sağ: Ay İkonu */}
                <span className="relative z-10 flex h-6 w-6 items-center justify-center">
                  <Moon
                    className={`h-3.5 w-3.5 transition-colors duration-200 ${
                      isDark
                        ? "text-[#1a110b] stroke-[2.5]"
                        : "text-slate-400 stroke-[2]"
                    }`}
                  />
                </span>
              </button>

              {/* Bildirim Zili ve "Son Bildirimler" Açılır Paneli */}
              <AdminNotificationsPopover
                shopSlug={currentShop.slug}
                adminAlerts={adminAlerts}
                appointments={appointments}
                barbers={realBarbers}
                onSelectAppointment={handleNotificationSelectAppointment}
                onClearAllAlerts={clearAllAdminAlerts}
              />

              {/* Dükkan Profil İkonu ve Hızlı Menü */}
              <div ref={shopMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsShopMenuOpen((prev) => !prev)}
                  aria-label="Dükkan Profili"
                  title="Dükkan Profili ve Hızlı İşlemler"
                  style={
                    isDark
                      ? {
                          backgroundColor: "#1a1816",
                          borderColor: "rgba(223,195,158,0.3)",
                        }
                      : {
                          backgroundColor: "#FFFFFF",
                          borderColor: "#E2E8F0",
                        }
                  }
                  className="admin-light-keep flex h-10 w-10 items-center justify-center rounded-full border p-0.5 transition active:scale-95 cursor-pointer touch-manipulation"
                >
                  <ShopLogo
                    shopName={currentShop.name}
                    logoUrl={currentShop.logo_url}
                    isLoading={!hydrated}
                    sizeClass="h-7 w-7"
                    textClass="text-[10px]"
                    ringClass="ring-0"
                  />
                </button>

                {isShopMenuOpen && (
                  <div
                    style={
                      isDark
                        ? {
                            backgroundColor: "#161519",
                            borderColor: "rgba(223,195,158,0.22)",
                          }
                        : {
                            backgroundColor: "#FFFFFF",
                            borderColor: "#E2E8F0",
                          }
                    }
                    className="admin-light-keep absolute right-0 top-full mt-2 w-56 overflow-hidden rounded-2xl border shadow-2xl z-[120]"
                  >
                    <div
                      style={
                        isDark
                          ? {
                              backgroundColor: "#101012",
                              borderColor: "rgba(255,255,255,0.08)",
                            }
                          : {
                              backgroundColor: "#F8FAFC",
                              borderColor: "#E2E8F0",
                            }
                      }
                      className="admin-light-keep border-b px-3.5 py-2.5"
                    >
                      <p
                        className={`truncate text-xs font-extrabold ${
                          isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                        }`}
                      >
                        {currentShop.name}
                      </p>
                      <p
                        className={`truncate text-[10px] font-medium ${
                          isDark ? "text-stone-400" : "text-[#64748B]"
                        }`}
                      >
                        {lastSyncedTimeLabel
                          ? `Canlı Senkron: ${lastSyncedTimeLabel}`
                          : "Yönetici Paneli"}
                      </p>
                    </div>

                    <div
                      style={{ backgroundColor: isDark ? "#161519" : "#FFFFFF" }}
                      className="p-1.5 space-y-0.5"
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          setIsShopMenuOpen(false);
                          if (isManualRefreshing) return;
                          setIsManualRefreshing(true);
                          try {
                            const res = await refreshFromCloud({ force: true });
                            setLastSyncedTimeLabel(formatTrClockLabel());
                            if (res.ok) {
                              triggerToast(
                                res.updated
                                  ? "Randevular Güncellendi"
                                  : "Takvim Güncel",
                                `Son kontrol: ${formatTrClockLabel()}`,
                                "success"
                              );
                            }
                          } finally {
                            setIsManualRefreshing(false);
                          }
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                          isDark
                            ? "text-[#fdf8f5] hover:bg-white/5"
                            : "text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 text-[#10B981] ${
                            isManualRefreshing ? "animate-spin" : ""
                          }`}
                        />
                        <span>Takvimi Şimdi Yenile</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsShopMenuOpen(false);
                          setIsQuickQrModalOpen(true);
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                          isDark
                            ? "text-[#fdf8f5] hover:bg-white/5"
                            : "text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <QrCode className="h-3.5 w-3.5 text-[#10B981]" />
                        <span>QR Kod & Randevu Linki</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsShopMenuOpen(false);
                          setOtherSubTab("hub");
                          setBottomTab("other");
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                          isDark
                            ? "text-[#fdf8f5] hover:bg-white/5"
                            : "text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <Settings className="h-3.5 w-3.5 text-[#dfc39e] dark:text-[#dfc39e]" />
                        <span>Salon Ayarları & Ciro</span>
                      </button>

                      <Link
                        href={`/?shop=${currentShop.slug}&preview=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setIsShopMenuOpen(false)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold ${
                          isDark
                            ? "text-[#fdf8f5] hover:bg-white/5"
                            : "text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-[#64748B] dark:text-stone-400" />
                        <span>Müşteri Vitrinini Aç</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => {
                          setIsShopMenuOpen(false);
                          toggleTheme();
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer ${
                          isDark
                            ? "text-[#fdf8f5] hover:bg-white/5"
                            : "text-[#334155] hover:bg-[#F8FAFC]"
                        }`}
                      >
                        {theme === "dark" ? (
                          <Sun className="h-3.5 w-3.5 text-[#dfc39e]" />
                        ) : (
                          <Moon className="h-3.5 w-3.5 text-[#64748B]" />
                        )}
                        <span>
                          {theme === "dark"
                            ? "Aydınlık Moda Geç"
                            : "Gece Moduna Geç"}
                        </span>
                      </button>

                      <div
                        className={`my-1 border-t ${
                          isDark ? "border-white/10" : "border-[#F1F5F9]"
                        }`}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          setIsShopMenuOpen(false);
                          const targetShopSlug = currentShop?.slug;
                          lockAdminSession(targetShopSlug);
                          if (typeof window !== "undefined") {
                            window.location.href = targetShopSlug
                              ? `/s/${encodeURIComponent(targetShopSlug)}`
                              : "/admin";
                          }
                        }}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Güvenli Çıkış Yap</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>
        {/* QR AFİŞ MODALI */}
        <QrPosterModal
          open={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
        />

        {/* ⚡ BOŞALAN SAAT & ERKEN GELEBİLİR AKILLI ÖNERİ KUTUSU */}
        <AnimatePresence>
          {earlyFillAlert && (
            <motion.div
              initial={{ opacity: 0, y: -20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20, scale: 0.97 }}
              className="mb-4 overflow-hidden rounded-3xl border-2 border-amber-500 bg-gradient-to-r from-amber-950 via-[#1f1710] to-[#16120e] p-4 shadow-2xl shadow-amber-500/20"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-[#1a110b] shadow-lg">
                    <Zap className="h-6 w-6 fill-[#1a110b]" />
                  </div>
                  <div>
                    <span className="inline-block rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-amber-300">
                      ⚡ ERKEN SAAT YEDEK LİSTESİ ÖNERİSİ
                    </span>
                    <h3 className="mt-1 text-base font-black text-[#fdf8f5] sm:text-lg">
                      Bu saat boşaldı! ({earlyFillAlert.vacatedTime})
                    </h3>
                    <p className="mt-0.5 text-xs font-bold text-amber-200/90">
                      İleriki saatlerden erken gelebileceğini belirten müşterileriniz var, hemen arayıp saati doldurabilirsiniz:
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEarlyFillAlert(null)}
                  className="rounded-xl border border-amber-500/40 bg-black/40 p-2 text-stone-300 hover:bg-black/60 hover:text-white"
                  title="Kapat"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-3.5 space-y-2">
                {earlyFillAlert.candidates.map((cand) => {
                  const candWaText = `Merhaba ${cand.customerName}, ${currentShop.name} salonumuzda saat ${earlyFillAlert.vacatedTime} için erken randevu boşluğu oluştu. Normalde saat ${cand.time} olan randevunuzu bu saate çekmek ister misiniz? Detaylar: ${getShopBookingUrl(currentShop.slug)}`;
                  const candWaUrl = buildWhatsAppUrl(cand.customerPhone, candWaText);

                  return (
                    <div
                      key={cand.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/35 bg-black/50 p-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-[#fdf8f5]">
                            {cand.customerName}
                          </span>
                          <span className="rounded-lg bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-xs font-black text-amber-300">
                            Şu anki Saati: {cand.time}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-stone-400">
                          ✂️ {cand.services.map((s) => s.name).join(" + ")} • 👤 {cand.barberName}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const oldTime = cand.time;
                            shiftAppointmentToEarlySlot(
                              cand.id,
                              earlyFillAlert.vacatedTime,
                              resolveDayMetadata(cand.dayId).id,
                              resolveDayMetadata(cand.dayId).chipLabel
                            );
                            triggerToast(
                              `${cand.customerName} — Saat ${earlyFillAlert.vacatedTime}'e Taşındı! ⚡`,
                              `Eski saati (${oldTime}) anında boşa çıkarıldı ve diğer müşterilere açıldı.`,
                              "success"
                            );
                            setEarlyFillAlert(null);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-black text-[#1a110b] shadow-md shadow-amber-400/25 transition hover:brightness-110 active:scale-95"
                          title="Müşteriyi bu erken saate kaydırır ve eski saatini anında serbest bırakır"
                        >
                          <Zap className="h-3.5 w-3.5 fill-[#1a110b]" />
                          <span>⚡ Bu Saate Taşı ({earlyFillAlert.vacatedTime})</span>
                        </button>

                        <a
                          href={`tel:${cand.customerPhone}`}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-[#06150f] shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          <span>📞 Hemen Ara</span>
                        </a>

                        <a
                          href={candWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/20"
                        >
                          <span>💬 WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Abonelik Süresi Doldu Uyarı Bandı */}
        {currentShop.subscriptionStatus !== "active" && !bannerDismissed && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-2xl border border-amber-500/60 bg-[#2a1510] px-4 py-3 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
              <span className="font-bold">
                Abonelik süreniz dolmuştur ({currentShop.subscriptionEndDate}). Paneliniz açıktır.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="font-bold underline"
            >
              Gizle
            </button>
          </div>
        )}

        {/* Anlık Aksiyon Bildirimi (Toast) */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }}
              className={`mb-4 flex items-center justify-between gap-3 rounded-2xl border p-3.5 text-xs shadow-xl ${
                toastMessage.type === "error"
                  ? "border-rose-500/70 bg-[#221114]"
                  : "border-emerald-500/50 bg-[#161c18]"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    toastMessage.type === "error"
                      ? "bg-rose-500 text-white"
                      : "bg-emerald-500 text-[#081510]"
                  }`}
                >
                  {toastMessage.type === "error" ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : toastMessage.type === "whatsapp" ? (
                    <MessageSquare className="h-4 w-4" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                </div>
                <div>
                  <p className="font-black text-[#fdf8f5]">
                    {toastMessage.title}
                  </p>
                  <p className="text-[11px] text-stone-300">
                    {toastMessage.subtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setToastMessage(null)}
                className="font-bold text-stone-400 hover:text-white"
              >
                Kapat
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ===================================================================== */}
        {/* SEKME 1: 📅 RANDEVULAR                                                */}
        {/* ===================================================================== */}
        {bottomTab === "appointments" && (
          <div className="space-y-2">
            {/* 1. GÜN SEÇİMİ (4'LÜ EŞİT DAĞILIM - ASLA TAŞMAZ VE KAYDIRMA GEREKTİRMEZ) */}
            <div className="grid grid-cols-4 gap-1 sm:gap-1.5">
              {/* [📅 Bugün] */}
              <button
                type="button"
                onClick={() => setAdminDayMode("today")}
                className={`h-9 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border px-1 sm:px-2.5 py-1 text-xs font-black transition active:scale-95 cursor-pointer ${
                  adminDayMode === "today"
                    ? "border-amber-400/80 bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] text-[#1a110b] shadow-sm"
                    : "border-stone-300 dark:border-white/10 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-amber-400/50"
                }`}
              >
                <span>📅 Bugün</span>
                <span className="hidden md:inline font-semibold text-[11px] opacity-80">
                  ({todayDay.chipLabel.replace("Bugün (", "").replace(")", "")})
                </span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black ${
                    adminDayMode === "today"
                      ? "bg-[#1a110b] text-[#f3e8dc]"
                      : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {todayPendingCount}
                </span>
              </button>

              {/* [Yarın] */}
              <button
                type="button"
                onClick={() => setAdminDayMode("tomorrow")}
                className={`h-9 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border px-1 sm:px-2.5 py-1 text-xs font-black transition active:scale-95 cursor-pointer ${
                  adminDayMode === "tomorrow"
                    ? "border-amber-400/80 bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] text-[#1a110b] shadow-sm"
                    : "border-stone-300 dark:border-white/10 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-amber-400/50"
                }`}
              >
                <span>Yarın</span>
                <span className="hidden md:inline font-semibold text-[11px] opacity-80">
                  ({tomorrowDay.chipLabel.replace("Yarın (", "").replace(")", "")})
                </span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black ${
                    adminDayMode === "tomorrow"
                      ? "bg-[#1a110b] text-[#f3e8dc]"
                      : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {tomorrowPendingCount}
                </span>
              </button>

              {/* [📆 Gün Seç] */}
              <button
                type="button"
                onClick={() => setAdminDayMode("calendar")}
                className={`h-9 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border px-1 sm:px-2.5 py-1 text-xs font-black transition active:scale-95 cursor-pointer ${
                  adminDayMode === "calendar"
                    ? "border-amber-400/80 bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] text-[#1a110b] shadow-sm"
                    : "border-stone-300 dark:border-white/10 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-amber-400/50"
                }`}
              >
                <span>📆 <span className="hidden sm:inline">Gün </span>Seç</span>
                <span
                  className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-black ${
                    adminDayMode === "calendar"
                      ? "bg-[#1a110b] text-[#f3e8dc]"
                      : "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                  }`}
                >
                  {otherDaysPendingCount}
                </span>
              </button>

              {/* [🔴 Şu Ana Git] */}
              <button
                type="button"
                onClick={() => {
                  setAdminDayMode("today");
                  setShowPastTimelineSlots(false);
                  setTimeout(() => {
                    currentSlotRowRef.current?.scrollIntoView({
                      behavior: "smooth",
                      block: "center",
                    });
                  }, 60);
                }}
                className="h-9 inline-flex items-center justify-center gap-1 sm:gap-1.5 rounded-xl border border-emerald-400/70 bg-emerald-500/15 hover:bg-emerald-500/25 px-1 sm:px-2.5 py-1 text-xs font-black text-emerald-700 dark:text-emerald-300 transition active:scale-95 cursor-pointer shadow-sm"
                title="Bugünün şu anki aktif saatine odaklan"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping shrink-0" />
                <span>Şu An ({nowTimeLabel})</span>
              </button>
            </div>

            {/* İleri Tarih Seçim Şeridi (Sadece "Gün Seç" modunda kompakt ince satır) */}
            {adminDayMode === "calendar" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-100/80 dark:bg-[#101012] px-3 py-2 text-xs">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {liveDays.slice(2).map((d) => {
                    const isChosen = selectedCalendarDayId === d.id;
                    const count = getPendingCountForDay(d.id);
                    return (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setSelectedCalendarDayId(d.id)}
                        className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-black transition cursor-pointer ${
                          isChosen
                            ? "border-emerald-400 bg-emerald-500 text-[#06150f]"
                            : "border-stone-300 dark:border-white/15 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-emerald-400"
                        }`}
                      >
                        <span>{d.chipLabel}</span>
                        <span className="text-[10px] opacity-80">({count})</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-stone-500 dark:text-stone-400">Takvim:</span>
                  <input
                    type="date"
                    min={todayDay.isoDate}
                    value={selectedCalendarDayId}
                    onChange={(e) => {
                      if (e.target.value) {
                        setSelectedCalendarDayId(e.target.value);
                      }
                    }}
                    className="rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-[#181411] px-2.5 py-1 text-xs font-black text-stone-800 dark:text-[#fdf8f5] outline-none"
                  />
                </div>
              </div>
            )}

            {/* 2. KOLTUK / PERSONEL FİLTRE ŞERİDİ (AYRI SATIR - ANINDA ERİŞİLEBİLİR VE GÖRÜNÜR) */}
            {realBarbers.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-100/70 dark:bg-[#141416]/70 p-1.5">
                <div className="flex items-center gap-1 px-1.5 py-1 text-[11px] font-black uppercase tracking-wider text-amber-800 dark:text-[#dfc39e] shrink-0">
                  <Armchair className="h-3.5 w-3.5 text-amber-600 dark:text-[#dfc39e]" />
                  <span>Koltuk:</span>
                </div>

                {/* Koltuk: Tümü */}
                <button
                  type="button"
                  onClick={() => setAdminStaffFilter("all")}
                  className={`h-8 shrink-0 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black transition cursor-pointer active:scale-95 ${
                    adminStaffFilter === "all"
                      ? "border-amber-600 dark:border-[#dfc39e] bg-amber-500/20 dark:bg-[#dfc39e] text-amber-950 dark:text-[#1a110b] shadow-sm"
                      : "border-stone-300 dark:border-white/10 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-stone-400"
                  }`}
                >
                  <User className="h-3 w-3" />
                  <span>Tümü</span>
                  <span className="text-[10px] opacity-80">({dayFilteredActiveAppointments.length})</span>
                </button>

                {realBarbers.map((b) => {
                  const staffCount = dayFilteredActiveAppointments.filter(
                    (a) =>
                      !a.isBlockedSlot &&
                      (a.barberId === b.id ||
                        (a.barberName &&
                          a.barberName.toLowerCase().includes(b.name.toLowerCase())))
                  ).length;
                  const isSelected = adminStaffFilter === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setAdminStaffFilter(b.id)}
                      className={`h-8 shrink-0 inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black transition cursor-pointer active:scale-95 ${
                        isSelected
                          ? "border-amber-600 dark:border-[#dfc39e] bg-amber-500/20 dark:bg-[#dfc39e] text-amber-950 dark:text-[#1a110b] shadow-sm"
                          : "border-stone-300 dark:border-white/10 bg-white dark:bg-[#141416] text-stone-700 dark:text-stone-300 hover:border-stone-400"
                      }`}
                    >
                      <span>💈 {b.name}</span>
                      {b.chairName && b.chairName !== b.name && (
                        <span className="text-[10px] opacity-75 font-normal hidden sm:inline">({b.chairName})</span>
                      )}
                      <span className="text-[10px] opacity-80">({staffCount})</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 2. SIKILAŞTIRILMIŞ DURUM FİLTRESİ (BEKLEYEN / YEDEK / GEÇMİŞ) */}
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-[#141416] p-1">
              <button
                type="button"
                onClick={() => setAppointmentFilter("active")}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-black transition cursor-pointer ${
                  appointmentFilter === "active"
                    ? "bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] text-[#1a110b] shadow-sm"
                    : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-[#fdf8f5]"
                }`}
              >
                <span>⏳ Bekleyen ({dayFilteredActiveAppointments.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setAppointmentFilter("early_backup")}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-black transition cursor-pointer ${
                  appointmentFilter === "early_backup"
                    ? "bg-amber-500/25 text-amber-800 dark:text-amber-200 border border-amber-500/50 shadow-sm"
                    : "text-amber-700 dark:text-amber-400/90 hover:text-amber-900 dark:hover:text-amber-300"
                }`}
              >
                <Zap className="h-3 w-3 fill-current" />
                <span>⚡ Yedek ({dayEarlyBackupAppointments.length})</span>
              </button>

              <button
                type="button"
                onClick={() => setAppointmentFilter("history")}
                className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs font-black transition cursor-pointer ${
                  appointmentFilter === "history"
                    ? "bg-emerald-500/25 text-emerald-800 dark:text-emerald-200 border border-emerald-500/40"
                    : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-[#fdf8f5]"
                }`}
              >
                <span>✅ Geçmiş ({dayFilteredHistoryAppointments.length})</span>
              </button>
            </div>

            {/* ===================================================================== */}
            {/* KLASİK LİSTE GÖRÜNÜMÜ                                                 */}
            {/* ===================================================================== */}
            <div className="space-y-3">
                {displayedAppointments.length === 0 ? (
                  <div className="rounded-3xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-8 text-center shadow-md">
                <CalendarIcon className="mx-auto h-10 w-10 text-amber-600 dark:text-[#dfc39e]" />
                <h3 className="mt-3 text-lg font-extrabold text-stone-900 dark:text-[#fdf8f5]">
                  {appointmentFilter === "active"
                    ? `${
                        activeTargetDayMeta
                          ? activeTargetDayMeta.chipLabel
                          : "Seçili Gün"
                      } İçin Bekleyen Randevu Yok`
                    : appointmentFilter === "early_backup"
                    ? `${
                        activeTargetDayMeta
                          ? activeTargetDayMeta.chipLabel
                          : "Seçili Gün"
                      } İçin Erken Gelebilecek Müşteri Yok`
                    : `${
                        activeTargetDayMeta
                          ? activeTargetDayMeta.chipLabel
                          : "Seçili Gün"
                      } İçin Geçmiş Randevu Yok`}
                </h3>
                <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">
                  {appointmentFilter === "early_backup"
                    ? "Müşteriler randevu alırken 'Daha erken bir saat boşalırsa haber ver' seçeneğini işaretlediğinde burada listelenir."
                    : appointmentFilter === "active"
                    ? "Alttaki '➕ Hızlı Ekle' menüsünden 3 saniyede yeni randevu ekleyebilirsiniz."
                    : "Tamamlanan veya iptal edilen randevular burada listelenir."}
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {displayedAppointments.map((apt) => {
                  const resolvedAptDay = resolveDayMetadata(getAppointmentIsoDate(apt));
                  const cleanDateLabel = resolvedAptDay.chipLabel;

                  // Kilitli Saat Kartı
                  if (apt.isBlockedSlot) {
                    return (
                      <div
                        key={apt.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-[#171310] p-4"
                      >
                        <div>
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-2.5 py-1 text-sm font-black text-amber-300">
                            <Lock className="h-4 w-4" />
                            {apt.time} - {apt.endTime} ({cleanDateLabel})
                          </span>
                          <p className="mt-1.5 text-base font-extrabold text-stone-900 dark:text-[#fdf8f5]">
                            Saat Kapatıldı: {apt.blockReason} ({apt.barberName})
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={updatingId === apt.id}
                          onClick={() => {
                            void runWithUpdatingLock(apt.id, async () => {
                              const res = await removeAppointmentOrBlock(apt.id);
                              if (!res.ok) {
                                triggerToast(
                                  "Saat Kilidi Açılamadı! ⚠️",
                                  res.error || "Veritabanı işlemi başarısız oldu.",
                                  "error"
                                );
                                return;
                              }
                              triggerToast(
                                "Saat Kilidi Açıldı",
                                `${apt.time} saati tekrar randevuya açıldı.`,
                                "success"
                              );
                            });
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-black text-emerald-300 disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                        >
                          <Unlock className="h-4 w-4" />
                          <span>{updatingId === apt.id ? "Açılıyor..." : "Kilidi Aç"}</span>
                        </button>
                      </div>
                    );
                  }

                  const isPastApt = isAppointmentPast(apt);
                  const isCompleted =
                    apt.status === "completed" ||
                    (!apt.isBlockedSlot &&
                      apt.status !== "cancelled" &&
                      apt.status !== "no_show" &&
                      apt.status !== "pending" &&
                      isPastApt);
                  const isPending = apt.status === "pending" && !isPastApt;
                  const isCancelled =
                    apt.status === "cancelled" ||
                    (apt.status === "pending" && isPastApt);
                  const isNoShow = apt.status === "no_show";
                  const aptDuration = Number(apt.totalDuration) || 30;
                  const aptEndTime =
                    apt.endTime && !String(apt.endTime).includes("NaN")
                      ? apt.endTime
                      : minutesToTime(timeToMinutes(apt.time) + aptDuration);
                  const isBlacklistApt =
                    Boolean(apt.requiresDeposit) ||
                    Boolean(apt.isBlacklisted) ||
                    (hasValidCustomerPhone(apt.customerPhone) &&
                      Boolean(isPhoneBlacklisted(apt.customerPhone)));
                  const isExpanded = expandedAptId === apt.id;
                  const servicesSummary = apt.services
                    .map((s) => s.name)
                    .join(" + ");

                  const bookingLink = getShopBookingUrl(currentShop.slug);
                  const reminderText = `Merhaba ${apt.customerName}, ${currentShop.name} randevunuzu hatırlatmak isteriz. 📅 Tarih: ${cleanDateLabel} ⏰ Saat: ${apt.time} ✂️ İşlem: ${servicesSummary}. Randevu detayları: ${bookingLink} — Sizi bekliyoruz!`;
                  const approvalText = `Merhaba ${apt.customerName}, ${cleanDateLabel} saat ${apt.time} için ${currentShop.name} randevunuz onaylanmıştır. Randevu takip ve işlemleriniz: ${bookingLink} — Görüşmek üzere!`;
                  const reminderWhatsAppUrl = buildWhatsAppUrl(
                    apt.customerPhone,
                    reminderText
                  );
                  const approvalWhatsAppUrl = buildWhatsAppUrl(
                    apt.customerPhone,
                    approvalText
                  );

                  return (
                    <div
                      key={apt.id}
                      className={`overflow-hidden rounded-xl border transition-all pointer-events-auto ${
                        isExpanded
                          ? "border-amber-500 dark:border-[#dfc39e] bg-stone-50 dark:bg-[#161519] shadow-lg shadow-amber-500/10"
                          : isBlacklistApt && isPending
                          ? "border-rose-300 dark:border-rose-500/50 bg-rose-50 dark:bg-[#1c0d11] border-l-4 border-l-rose-500 shadow-sm"
                          : isPending
                          ? "border-amber-300 dark:border-amber-500/50 bg-amber-50 dark:bg-[#1b140f] border-l-4 border-l-amber-500 shadow-sm"
                          : isCompleted
                          ? "border-stone-200 dark:border-emerald-500/30 bg-stone-50 dark:bg-[#121614] border-l-4 border-l-emerald-600 shadow-sm"
                          : isCancelled || isNoShow
                          ? "border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-[#181212] border-l-4 border-l-rose-400 shadow-sm"
                          : "border-stone-200 dark:border-emerald-500/40 bg-white dark:bg-[#121914] border-l-4 border-l-emerald-500 shadow-sm hover:border-emerald-400"
                      }`}
                    >
                      {/* 1. KAPALI (VARSAYILAN) TEK SATIR: SAAT | MÜŞTERİ | HİZMET | DURUM */}
                      <div
                        onClick={() => toggleAptAccordion(apt.id)}
                        className="flex cursor-pointer items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3 select-none pointer-events-auto"
                      >
                        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                          {/* Saat Rozeti */}
                          <div className="shrink-0 rounded-lg border border-amber-300 dark:border-[#dfc39e]/40 bg-amber-100 dark:bg-[#dfc39e]/15 px-2 py-1 text-center font-mono text-xs font-black text-amber-950 dark:text-[#fdf8f5] sm:text-sm">
                            {apt.time}
                          </div>

                          {/* İsim ve Hizmet */}
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-xs font-black text-stone-900 dark:text-[#fdf8f5] sm:text-sm">
                                {apt.customerName}
                              </span>
                              {/* Koltuk / Personel Rozeti */}
                              {apt.barberName && !apt.isBlockedSlot && (
                                <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/50 dark:border-sky-500/40 bg-sky-100/90 dark:bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-black text-sky-900 dark:text-sky-200">
                                  <span>💈</span>
                                  <span>{apt.barberName.replace(/\s*\(.*?\)/, "")}</span>
                                </span>
                              )}
                              {apt.status === "pending" && (
                                isPhoneBlacklisted(apt.customerPhone) || apt.requiresDeposit || apt.isBlacklisted ? (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-500 bg-rose-500/30 px-2.5 py-0.5 text-[10px] font-black text-rose-200 shadow-md shadow-rose-500/20 animate-pulse">
                                    🚨 KARA LİSTE - KAPORA BEKLİYOR
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/80 bg-amber-500/25 px-2 py-0.5 text-[10px] font-black text-amber-300 shadow-sm animate-pulse">
                                    <span>
                                      ⏳ Onay Bekliyor (
                                      {apt.verificationCode ||
                                        `#${apt.appointmentCode
                                          .replace(/\D/g, "")
                                          .slice(-4)}`}
                                      )
                                    </span>
                                  </span>
                                )
                              )}
                              {apt.status === "confirmed" && !isPastApt && (
                                <span className="rounded bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.5 text-[10px] font-black text-emerald-300">
                                  Onaylandı ✅
                                </span>
                              )}
                              {apt.canComeEarly &&
                                !isPastApt &&
                                (apt.status === "upcoming" ||
                                  apt.status === "confirmed" ||
                                  apt.status === "pending") && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-amber-400/60 bg-amber-400/20 px-2 py-0.5 text-[10px] font-black text-amber-300 shadow-sm shadow-amber-400/20">
                                    <Zap className="h-2.5 w-2.5 fill-amber-300" />
                                    <span>Erken Gelebilir</span>
                                  </span>
                                )}
                              {isCompleted && (
                                <span className="rounded bg-emerald-500/20 px-1.5 py-0.2 text-[10px] font-black text-emerald-300">
                                  Tamamlandı ✅
                                </span>
                              )}
                              {isCancelled && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.2 text-[10px] font-black text-rose-300">
                                  İptal
                                </span>
                              )}
                              {isNoShow && (
                                <span className="rounded bg-rose-500/20 px-1.5 py-0.2 text-[10px] font-black text-rose-300">
                                  Gelmedi
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] font-medium text-stone-400">
                              ✂️ {servicesSummary} • ⏱️ {aptDuration} Dk (Bitiş: {aptEndTime})
                            </p>
                          </div>
                        </div>

                        {/* Tutar, Hızlı Sil & Accordion Oku */}
                        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                          {Number(apt.totalPrice) > 0 ? (
                            <span className="text-xs font-black text-amber-700 dark:text-[#dfc39e] sm:text-sm">
                              {apt.totalPrice} TL
                            </span>
                          ) : null}
                          <button
                            type="button"
                            disabled={updatingId === apt.id}
                            onClick={async (e) => {
                              e.stopPropagation();
                              const ok = await handleCancelByAdmin(apt);
                              if (ok) setExpandedAptId(null);
                            }}
                            title="Randevuyu Sil (Takvimden de anında kaldırır)"
                            className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 hover:bg-rose-500/30 px-2 text-[10px] font-black text-rose-600 dark:text-rose-300 transition active:scale-95 cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                          >
                            <Trash2 className="h-3 w-3" />
                            <span>{updatingId === apt.id ? "..." : "Sil"}</span>
                          </button>
                          <div
                            className={`flex h-6 w-6 items-center justify-center rounded-lg bg-stone-100 dark:bg-white/5 text-stone-600 dark:text-stone-400 transition-transform ${
                              isExpanded ? "rotate-180 text-[#dfc39e]" : ""
                            }`}
                          >
                            <ChevronDown className="h-3.5 w-3.5" />
                          </div>
                        </div>
                      </div>

                      {/* 2. AÇIK (TIKLANINCA AÇILAN) DETAY & AKSİYON ALANI */}
                      {isExpanded && (
                        <div className="border-t border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#111113] p-3.5 sm:p-4 space-y-3 pointer-events-auto">
                          {/* Müşteri Bilgileri, Hizmet ve Tutar Özeti */}
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#161519] p-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-stone-400 font-semibold">Müşteri:</span>
                                <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">{apt.customerName}</span>
                              </div>
                              <div className="flex items-center gap-2 text-xs">
                                <span className="text-stone-400 font-semibold">İşlem:</span>
                                <span className="font-bold text-stone-800 dark:text-[#f3e8dc]">
                                  {servicesSummary} ({apt.totalDuration || 30} dk)
                                </span>
                              </div>
                              <div className="flex items-center gap-2 text-xs text-stone-400">
                                <span>📅 {cleanDateLabel} • Saat {apt.time}</span>
                                {apt.barberName && <span>• 💺 {apt.chairLabel || apt.barberName}</span>}
                              </div>
                            </div>

                            {Number(apt.totalPrice) > 0 ? (
                              <div className="flex flex-col items-end gap-1">
                                <span className="text-xs font-semibold text-stone-400">Toplam Tutar</span>
                                <span className="text-lg font-black text-amber-700 dark:text-[#dfc39e]">{apt.totalPrice} TL</span>
                              </div>
                            ) : null}
                          </div>

                          {/* Hızlı Usta Paslaşma / Değiştirme (Ortak Takvim) */}
                          {realBarbers.length > 1 && !apt.isBlockedSlot && (
                            <div
                              className="flex flex-wrap items-center gap-1.5 rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#161519] px-3 py-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span className="text-[11px] font-extrabold text-stone-600 dark:text-stone-400 mr-1">
                                💈 Usta Pasla:
                              </span>
                              {realBarbers.map((b) => {
                                const isCurrent = apt.barberId === b.id;
                                return (
                                  <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => {
                                      if (isCurrent) return;
                                      updateAppointmentBarber(
                                        apt.id,
                                        b.id,
                                        b.name,
                                        b.chairName
                                      );
                                      triggerToast(
                                        "Usta Güncellendi 💈",
                                        `${apt.customerName} randevusu ${b.name} ustaya aktarıldı.`,
                                        "success"
                                      );
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                                      isCurrent
                                        ? "border-amber-500 bg-amber-500/20 text-amber-900 dark:text-amber-200"
                                        : "border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:border-amber-400"
                                    }`}
                                  >
                                    <span>{b.name.replace(/\s*\(.*?\)/, "")}</span>
                                    {b.whatsappInstance?.trim() ? (
                                      <span
                                        className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                                        title={`Özel WhatsApp: ${b.whatsappInstance}`}
                                      />
                                    ) : null}
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Telefon Numarası & Düzenleme */}
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-stone-400">Telefon:</span>
                              {editingPhoneAptId === apt.id ? (
                                <div
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400 bg-[#0d0c0b] p-1 shadow-md"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <Phone className="ml-1 h-3.5 w-3.5 text-amber-300 shrink-0" />
                                  <input
                                    type="tel"
                                    autoFocus
                                    value={editingPhoneValue}
                                    onChange={(e) => setEditingPhoneValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.preventDefault();
                                        handleSaveCustomerPhone(apt.id, apt.customerName);
                                      } else if (e.key === "Escape") {
                                        setEditingPhoneAptId(null);
                                      }
                                    }}
                                    placeholder="05XX XXX XX XX"
                                    className="w-32 sm:w-36 bg-transparent px-1 py-0.5 font-mono text-xs font-bold text-[#fdf8f5] outline-none"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveCustomerPhone(apt.id, apt.customerName)}
                                    className="inline-flex items-center justify-center rounded bg-emerald-500 px-2 py-1 text-[11px] font-black text-[#06150f] hover:bg-emerald-400 transition cursor-pointer"
                                    title="Numarayı Kaydet"
                                  >
                                    <Check className="h-3 w-3 stroke-[3]" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingPhoneAptId(null)}
                                    className="inline-flex items-center justify-center rounded border border-white/20 bg-white/10 px-1.5 py-1 text-[11px] font-bold text-stone-300 hover:bg-white/20 transition cursor-pointer"
                                    title="İptal"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-2">
                                  {hasValidCustomerPhone(apt.customerPhone) ? (
                                    <span className="font-mono text-sm font-black text-stone-900 dark:text-[#dfc39e]">
                                      {formatPhoneDisplay(apt.customerPhone)}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-semibold text-stone-400 dark:text-stone-500">
                                      📵 Numara Girilmedi (Kapı Müşterisi)
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditingPhoneAptId(apt.id);
                                      setEditingPhoneValue(hasValidCustomerPhone(apt.customerPhone) ? apt.customerPhone : "");
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-1.5 py-0.5 text-[10px] font-bold text-stone-300 hover:bg-white/10 transition cursor-pointer"
                                    title={hasValidCustomerPhone(apt.customerPhone) ? "Numarayı Düzenle" : "Numara Ekle"}
                                  >
                                    <Edit3 className="h-2.5 w-2.5" />
                                    <span>{hasValidCustomerPhone(apt.customerPhone) ? "Düzenle" : "+ Numara Ekle"}</span>
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Doğrudan İletişim Butonları */}
                            {hasValidCustomerPhone(apt.customerPhone) ? (
                              <div className="flex items-center gap-2">
                                <a
                                  href={`tel:${apt.customerPhone}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
                                >
                                  <Phone className="h-3.5 w-3.5" />
                                  <span>📞 Müşteriyi Ara</span>
                                </a>
                                <a
                                  href={buildWhatsAppUrl(
                                    apt.customerPhone,
                                    `Merhaba ${apt.customerName}, ${currentShop.name} randevunuz hk: Tarih: ${cleanDateLabel}, Saat: ${apt.time}.`
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#25D366]/40 bg-[#25D366]/15 px-3 py-1.5 text-xs font-bold text-[#25D366] hover:bg-[#25D366]/25 transition cursor-pointer"
                                >
                                  <MessageCircle className="h-3.5 w-3.5" />
                                  <span>💬 WhatsApp</span>
                                </a>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1 text-[11px] font-medium text-stone-400 dark:text-stone-500 italic">
                                <span>📵 İletişim butonları kapalı (Kapı Müşterisi)</span>
                              </div>
                            )}
                          </div>

                          {/* 🚨 Kara Liste / Kapora Bekliyor Uyarısı */}
                          {((apt.status === "pending" && (apt.requiresDeposit || apt.isBlacklisted)) ||
                            (hasValidCustomerPhone(apt.customerPhone) && isPhoneBlacklisted(apt.customerPhone))) && (
                            <div className="rounded-xl border border-rose-500/50 bg-rose-950/30 p-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold flex items-center gap-1.5">
                                <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                                <span>
                                  🚨 Kara Liste / Kapora Bekliyor: {apt.depositAmount || currentShop.depositAmount || 200} TL kapora dekontu bekleniyor.
                                </span>
                              </span>
                              {apt.verificationCode && (
                                <span className="font-mono font-black text-amber-300">
                                  Onay Kodu: {apt.verificationCode}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Aksiyon Butonları Izgarası */}
                          {apt.status === "pending" ? (
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                              <button
                                type="button"
                                disabled={updatingId === apt.id}
                                onClick={() => {
                                  void runWithUpdatingLock(apt.id, () => {
                                    confirmAppointment(apt.id);
                                    triggerToast(
                                      `${apt.customerName} — Kapora Alındı & Onaylandı ✅`,
                                      "Kapora ödemesi doğrulandı ve randevu kesinleşti.",
                                      "success"
                                    );
                                  });
                                }}
                                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2.5 px-4 text-xs font-black text-[#06150f] shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                              >
                                <CheckCircle2 className="h-4 w-4 stroke-[2.5]" />
                                <span>{updatingId === apt.id ? "Onaylanıyor..." : "✅ Kaporayı Aldım, Onayla"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => jumpToAppointmentOnCalendar(apt)}
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 py-2.5 px-3 text-xs font-black text-amber-300 transition active:scale-[0.98] cursor-pointer touch-manipulation"
                              >
                                <CalendarIcon className="h-4 w-4" />
                                <span>📅 Takvimde Gör</span>
                              </button>

                              <button
                                type="button"
                                disabled={updatingId === apt.id}
                                onClick={async () => {
                                  const ok = await handleCancelByAdmin(apt);
                                  if (ok) setExpandedAptId(null);
                                }}
                                className="flex items-center justify-center gap-2 rounded-xl border border-rose-500/60 bg-rose-600/20 hover:bg-rose-600/30 py-2.5 px-4 text-xs font-black text-rose-200 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>{updatingId === apt.id ? "Siliniyor..." : "🗑️ Reddet / Sil"}</span>
                              </button>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                              {!isCompleted && !isCancelled && (
                                <button
                                  type="button"
                                  disabled={updatingId === apt.id}
                                  onClick={() => {
                                    handleComplete(apt);
                                    setExpandedAptId(null);
                                  }}
                                  className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 py-2 px-3 text-xs font-black text-[#06150f] transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                                >
                                  <Check className="h-4 w-4 stroke-[3]" />
                                  <span>{updatingId === apt.id ? "İşleniyor..." : "Geldi ✅"}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => jumpToAppointmentOnCalendar(apt)}
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 py-2 px-3 text-xs font-black text-amber-300 transition active:scale-[0.98] cursor-pointer touch-manipulation"
                              >
                                <CalendarIcon className="h-4 w-4" />
                                <span>📅 Takvimde Gör</span>
                              </button>

                              <button
                                type="button"
                                disabled={updatingId === apt.id}
                                onClick={async () => {
                                  const ok = await handleCancelByAdmin(apt);
                                  if (ok) setExpandedAptId(null);
                                }}
                                className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/15 hover:bg-rose-500/25 py-2 px-3 text-xs font-black text-rose-200 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                              >
                                <Trash2 className="h-4 w-4" />
                                <span>{updatingId === apt.id ? "Siliniyor..." : "🗑️ Sil / İptal Et"}</span>
                              </button>

                              {hasValidCustomerPhone(apt.customerPhone) && isPhoneBlacklisted(apt.customerPhone) ? (
                                <button
                                  type="button"
                                  disabled={updatingId === apt.id}
                                  onClick={() => handleOpenRemoveBlacklistModal(apt.customerPhone, apt.customerName)}
                                  className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 py-2 px-3 text-xs font-black text-amber-300 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                                >
                                  <span>Kara Listeden Çıkar</span>
                                </button>
                              ) : hasValidCustomerPhone(apt.customerPhone) ? (
                                <button
                                  type="button"
                                  disabled={updatingId === apt.id}
                                  onClick={() => {
                                    handleOpenNoShowModal(apt);
                                    setExpandedAptId(null);
                                  }}
                                  className="flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-500/20 hover:bg-rose-500/35 py-2 px-3 text-xs font-black text-rose-200 transition active:scale-[0.98] cursor-pointer disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
                                >
                                  <AlertTriangle className="h-4 w-4" />
                                  <span>Kara Listeye Al</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  title="Telefon numarası bulunmadığı için kara listeye alınamaz"
                                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-100/50 dark:bg-white/5 py-2 px-3 text-xs font-semibold text-stone-400 dark:text-stone-500 opacity-50 cursor-not-allowed select-none"
                                >
                                  <span>📵 Numara Yok</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        )}

        {/* ===================================================================== */}
        {/* ANA EKRAN: 📅 RANDEVU TAKVİMİ (LIGHT & VIP DARK MODE — PERSONEL YATAY)*/}
        {/* ===================================================================== */}
        {bottomTab === "calendar" && (
          <div className="space-y-3">
            {/* Sayfa Başlığı + Canlı Senkron / Yenile */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <h1
                className={`text-base sm:text-lg font-extrabold tracking-tight ${
                  isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                }`}
              >
                RANDEVU TAKVİMİ
              </h1>
              <button
                type="button"
                disabled={isManualRefreshing}
                onClick={async () => {
                  if (isManualRefreshing) return;
                  setIsManualRefreshing(true);
                  try {
                    const res = await refreshFromCloud({ force: true });
                    setLastSyncedTimeLabel(formatTrClockLabel());
                    if (res.ok) {
                      triggerToast(
                        res.updated ? "Takvim Güncellendi" : "Takvim Güncel",
                        `Son kontrol: ${formatTrClockLabel()}`,
                        "success"
                      );
                    }
                  } finally {
                    setIsManualRefreshing(false);
                  }
                }}
                style={
                  isDark
                    ? {
                        backgroundColor: "#141416",
                        borderColor: "rgba(255,255,255,0.12)",
                        color: "#e7e5e4",
                      }
                    : {
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#475569",
                      }
                }
                className="admin-light-keep inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition active:scale-95 cursor-pointer disabled:opacity-60"
                title="Takvimi Yenile"
              >
                <span
                  style={{ backgroundColor: "#10B981" }}
                  className="inline-block h-1.5 w-1.5 rounded-full"
                />
                <span>
                  {lastSyncedTimeLabel ? `Canlı ${lastSyncedTimeLabel}` : "Canlı"}
                </span>
                <RefreshCw
                  className={`h-3 w-3 ${
                    isManualRefreshing
                      ? "animate-spin text-[#10B981]"
                      : isDark
                      ? "text-stone-400"
                      : "text-[#64748B]"
                  }`}
                />
              </button>
            </div>

            {/* Üst Özet Kartları: BUGÜN & BU HAFTA (Yan Yana 2 Sade Kart) */}
            <div className="grid grid-cols-2 gap-2.5">
              {/* BUGÜN Kartı */}
              <div
                style={
                  isDark
                    ? {
                        backgroundColor: "#141416",
                        borderColor: "rgba(223,195,158,0.2)",
                      }
                    : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
                }
                className="admin-light-keep rounded-2xl border p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${
                      isDark ? "text-[#dfc39e]" : "text-[#64748B]"
                    }`}
                  >
                    BUGÜN
                  </span>
                  <span
                    className={`text-[10px] font-semibold ${
                      isDark ? "text-stone-400" : "text-[#94A3B8]"
                    }`}
                  >
                    {todayDay.dateStr}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3 sm:gap-4">
                  <div>
                    <div
                      style={{ color: isDark ? "#34d399" : "#16A34A" }}
                      className="text-lg sm:text-xl font-black leading-none"
                    >
                      {calendarSummaryCounts.todayApproved}
                    </div>
                    <div
                      style={{ color: isDark ? "#6ee7b7" : "#16A34A" }}
                      className="mt-1 text-[10px] sm:text-[11px] font-bold"
                    >
                      Onaylanan
                    </div>
                  </div>
                  <div
                    className={`h-7 w-px ${
                      isDark ? "bg-white/10" : "bg-[#E2E8F0]"
                    }`}
                  />
                  <div>
                    <div
                      style={{ color: isDark ? "#fbbf24" : "#EA580C" }}
                      className="text-lg sm:text-xl font-black leading-none"
                    >
                      {calendarSummaryCounts.todayPending}
                    </div>
                    <div
                      style={{ color: isDark ? "#fcd34d" : "#EA580C" }}
                      className="mt-1 text-[10px] sm:text-[11px] font-bold"
                    >
                      Bekleyen
                    </div>
                  </div>
                </div>
              </div>

              {/* BU HAFTA Kartı */}
              <div
                style={
                  isDark
                    ? {
                        backgroundColor: "#141416",
                        borderColor: "rgba(223,195,158,0.2)",
                      }
                    : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
                }
                className="admin-light-keep rounded-2xl border p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-extrabold uppercase tracking-wider ${
                      isDark ? "text-[#dfc39e]" : "text-[#64748B]"
                    }`}
                  >
                    BU HAFTA
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      isDark ? "text-stone-300" : "text-[#475569]"
                    }`}
                  >
                    Toplam {calendarSummaryCounts.weekTotal}
                  </span>
                </div>
                <div className="mt-2 flex items-center gap-3 sm:gap-4">
                  <div>
                    <div
                      style={{ color: isDark ? "#34d399" : "#16A34A" }}
                      className="text-lg sm:text-xl font-black leading-none"
                    >
                      {calendarSummaryCounts.weekApproved}
                    </div>
                    <div
                      style={{ color: isDark ? "#6ee7b7" : "#16A34A" }}
                      className="mt-1 text-[10px] sm:text-[11px] font-bold"
                    >
                      Onaylanan
                    </div>
                  </div>
                  <div
                    className={`h-7 w-px ${
                      isDark ? "bg-white/10" : "bg-[#E2E8F0]"
                    }`}
                  />
                  <div>
                    <div
                      style={{ color: isDark ? "#fbbf24" : "#EA580C" }}
                      className="text-lg sm:text-xl font-black leading-none"
                    >
                      {calendarSummaryCounts.weekPending}
                    </div>
                    <div
                      style={{ color: isDark ? "#fcd34d" : "#EA580C" }}
                      className="mt-1 text-[10px] sm:text-[11px] font-bold"
                    >
                      Bekleyen
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Tam Genişlikte, Temiz Çerçeveli 2 Hızlı Aksiyon Butonu */}
            <div className="flex flex-col sm:grid sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => openQuickCreateModal({ mode: "registered" })}
                style={
                  isDark
                    ? {
                        backgroundColor: "#1b1612",
                        borderColor: "rgba(223,195,158,0.45)",
                        color: "#dfc39e",
                      }
                    : {
                        backgroundColor: "#FFFFFF",
                        borderColor: "#10B981",
                        color: "#059669",
                      }
                }
                className="admin-light-keep flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-xs sm:text-[13px] font-extrabold shadow-sm transition active:scale-[0.99] cursor-pointer"
              >
                <UserCheck
                  className={`h-4 w-4 shrink-0 ${
                    isDark ? "text-[#dfc39e]" : "text-[#10B981]"
                  }`}
                />
                <span>Kayıtlı Müşteri Randevusu Oluştur</span>
              </button>

              <button
                type="button"
                onClick={() => openQuickCreateModal({ mode: "new" })}
                style={
                  isDark
                    ? {
                        backgroundColor: "#141416",
                        borderColor: "rgba(255,255,255,0.12)",
                        color: "#fdf8f5",
                      }
                    : {
                        backgroundColor: "#FFFFFF",
                        borderColor: "#E2E8F0",
                        color: "#0F172A",
                      }
                }
                className="admin-light-keep flex h-11 w-full items-center justify-center gap-2 rounded-xl border px-4 text-xs sm:text-[13px] font-extrabold shadow-sm transition active:scale-[0.99] cursor-pointer"
              >
                <UserPlus className="h-4 w-4 shrink-0 text-[#10B981]" />
                <span>Yeni Müşteri Randevusu Oluştur</span>
              </button>
            </div>

            {/* Sade Filtre ve Tarih Çubuğu */}
            <div
              style={
                isDark
                  ? {
                      backgroundColor: "#141416",
                      borderColor: "rgba(255,255,255,0.1)",
                    }
                  : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
              }
              className="admin-light-keep rounded-2xl border p-3 space-y-2.5 shadow-sm"
            >
              {/* Filtre Satırı: Personel + Müşteri Arama + Görünüm Türü */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {/* 1. Personel Filtresi */}
                <div>
                  <label
                    className={`block text-[10px] font-bold uppercase tracking-wide mb-1 ${
                      isDark ? "text-stone-400" : "text-[#64748B]"
                    }`}
                  >
                    Personel
                  </label>
                  <select
                    value={adminStaffFilter}
                    onChange={(e) => setAdminStaffFilter(e.target.value)}
                    className="h-9 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#101012] px-2.5 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                  >
                    <option value="all">Tüm Personel</option>
                    {realBarbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name.replace(/\s*\(.*?\)/, "")}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Görünüm Türü */}
                <div>
                  <label
                    className={`block text-[10px] font-bold uppercase tracking-wide mb-1 ${
                      isDark ? "text-stone-400" : "text-[#64748B]"
                    }`}
                  >
                    Görünüm Türü
                  </label>
                  <select
                    value={calendarViewType}
                    onChange={(e) =>
                      setCalendarViewType(
                        e.target.value === "list" ? "list" : "horizontal"
                      )
                    }
                    className="h-9 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#101012] px-2.5 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                  >
                    <option value="horizontal">Personel Yatay</option>
                    <option value="list">Liste Görünümü</option>
                  </select>
                </div>

                {/* 3. Müşteri Filtresi */}
                <div className="col-span-2 sm:col-span-1">
                  <label
                    className={`block text-[10px] font-bold uppercase tracking-wide mb-1 ${
                      isDark ? "text-stone-400" : "text-[#64748B]"
                    }`}
                  >
                    Müşteri Filtresi
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="text"
                      value={calendarCustomerQuery}
                      onChange={(e) => setCalendarCustomerQuery(e.target.value)}
                      placeholder="Müşteri adı veya telefon..."
                      className="h-9 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#101012] pl-8 pr-7 text-xs font-semibold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    />
                    {calendarCustomerQuery && (
                      <button
                        type="button"
                        onClick={() => setCalendarCustomerQuery("")}
                        aria-label="Aramayı Temizle"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#94A3B8] hover:text-[#334155] dark:hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Tarih Seçici Satırı: < | 19 Aralık 2026 Cumartesi | > | Bugün */}
              <div
                className={`flex items-center justify-between gap-1.5 border-t pt-2.5 ${
                  isDark ? "border-white/10" : "border-[#F1F5F9]"
                }`}
              >
                <div
                  style={
                    isDark
                      ? {
                          backgroundColor: "#101012",
                          borderColor: "rgba(255,255,255,0.1)",
                        }
                      : { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }
                  }
                  className="admin-light-keep flex flex-1 items-center justify-between gap-1 rounded-xl border px-1.5 py-1"
                >
                  <button
                    type="button"
                    onClick={() => stepCalendarDate(-1)}
                    aria-label="Önceki Gün"
                    style={
                      isDark
                        ? {
                            backgroundColor: "#1c1a1d",
                            borderColor: "rgba(255,255,255,0.1)",
                            color: "#fdf8f5",
                          }
                        : {
                            backgroundColor: "#FFFFFF",
                            borderColor: "#E2E8F0",
                            color: "#334155",
                          }
                    }
                    className="admin-light-keep flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border active:scale-95 transition cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4 stroke-[2.4]" />
                  </button>

                  {/* Ortada Tarih (Tıklayınca yerel takvim açar) */}
                  <div className="relative flex-1 text-center px-1 cursor-pointer">
                    <span
                      className={`block truncate text-xs sm:text-[13px] font-extrabold ${
                        isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                      }`}
                    >
                      {formatFullTurkishCalendarDate(currentTimelineDayId)}
                    </span>
                    <input
                      type="date"
                      aria-label="Tarih Seçin"
                      value={toStrictIsoDate(currentTimelineDayId)}
                      onClick={(e) => {
                        try {
                          e.currentTarget.showPicker?.();
                        } catch {
                          // fallback native date input
                        }
                      }}
                      onChange={(e) => {
                        if (e.target.value) {
                          selectCalendarIsoDate(e.target.value);
                        }
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => stepCalendarDate(1)}
                    aria-label="Sonraki Gün"
                    style={
                      isDark
                        ? {
                            backgroundColor: "#1c1a1d",
                            borderColor: "rgba(255,255,255,0.1)",
                            color: "#fdf8f5",
                          }
                        : {
                            backgroundColor: "#FFFFFF",
                            borderColor: "#E2E8F0",
                            color: "#334155",
                          }
                    }
                    className="admin-light-keep flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border active:scale-95 transition cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4 stroke-[2.4]" />
                  </button>
                </div>

                {/* En Sağda Yeşil / Altın "Bugün" Butonu */}
                <button
                  type="button"
                  onClick={() => selectCalendarIsoDate(todayDay.id)}
                  style={
                    isDark
                      ? {
                          backgroundColor: isTimelineToday
                            ? "#dfc39e"
                            : "#10B981",
                          color: isTimelineToday ? "#1a110b" : "#FFFFFF",
                        }
                      : {
                          backgroundColor: isTimelineToday
                            ? "#059669"
                            : "#10B981",
                          color: "#FFFFFF",
                        }
                  }
                  className="admin-light-keep h-10 shrink-0 rounded-xl px-3.5 text-xs font-extrabold shadow-sm transition hover:opacity-95 active:scale-95 cursor-pointer"
                >
                  Bugün
                </button>
              </div>
            </div>

            {/* Ana Takvim İçeriği: Personel Yatay Grid VEYA Sade Liste Görünümü */}
            {calendarViewType === "horizontal" ? (
              <AdminHorizontalCalendar
                allBarbers={realBarbers.length > 0 ? realBarbers : barbers}
                visibleBarbers={visibleCalendarBarbers}
                shopSettings={shopSettings}
                dayAppointments={selectedDayCalendarAppointments}
                customerSearchQuery={calendarCustomerQuery}
                selectedDateIso={toStrictIsoDate(currentTimelineDayId)}
                todayIso={todayIsoStr}
                isSelectedDateToday={isTimelineToday}
                nowMinutes={nowMinutes}
                onSelectAppointment={(apt) => setSelectedDetailApt(apt)}
                onSelectEmptySlot={(clickedBarberId, clickedTime) =>
                  openQuickCreateModal({
                    mode: "registered",
                    dateIso: toStrictIsoDate(currentTimelineDayId),
                    time: clickedTime,
                    barberId: clickedBarberId,
                    allowBlockTab: true,
                  })
                }
                onRequestMoveAppointment={handleHorizontalMoveRequest}
                onOpenReschedulePicker={(apt) => setMobileRescheduleApt(apt)}
              />
            ) : (
              <div className="space-y-2">
                {filteredCalendarListAppointments.length === 0 ? (
                  <div
                    style={
                      isDark
                        ? {
                            backgroundColor: "#141416",
                            borderColor: "rgba(255,255,255,0.1)",
                          }
                        : {
                            backgroundColor: "#FFFFFF",
                            borderColor: "#E2E8F0",
                          }
                    }
                    className="admin-light-keep rounded-2xl border p-8 text-center"
                  >
                    <CalendarIcon className="mx-auto h-8 w-8 text-[#94A3B8] dark:text-[#dfc39e]" />
                    <p
                      className={`mt-2 text-sm font-extrabold ${
                        isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                      }`}
                    >
                      Bu tarihte kayıtlı randevu bulunmuyor
                    </p>
                    <p
                      className={`mt-0.5 text-xs ${
                        isDark ? "text-stone-400" : "text-[#64748B]"
                      }`}
                    >
                      Yukarıdaki butonlardan hızlıca yeni randevu ekleyebilirsiniz.
                    </p>
                  </div>
                ) : (
                  filteredCalendarListAppointments.map((apt) => {
                    const bIdx = Math.max(
                      0,
                      realBarbers.findIndex((b) => b.id === apt.barberId)
                    );
                    const palette =
                      BARBER_PASTEL_THEMES[bIdx % BARBER_PASTEL_THEMES.length];
                    const srvLabel = apt.isBlockedSlot
                      ? apt.blockReason || "Kapalı / Mola"
                      : apt.services.map((s) => s.name).join(" + ");
                    return (
                      <button
                        key={apt.id}
                        type="button"
                        onClick={() => setSelectedDetailApt(apt)}
                        style={
                          isDark
                            ? {
                                backgroundColor: "#141416",
                                borderColor: "rgba(255,255,255,0.1)",
                              }
                            : {
                                backgroundColor: "#FFFFFF",
                                borderColor: "#E2E8F0",
                              }
                        }
                        className="admin-light-keep flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-left shadow-sm transition cursor-pointer"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            style={
                              isDark
                                ? {
                                    backgroundColor: "rgba(223,195,158,0.14)",
                                    borderColor: "rgba(223,195,158,0.35)",
                                    color: "#dfc39e",
                                  }
                                : {
                                    backgroundColor: apt.isBlockedSlot
                                      ? "#F1F5F9"
                                      : palette.blockBg,
                                    borderColor: apt.isBlockedSlot
                                      ? "#CBD5E1"
                                      : palette.blockBorder,
                                    color: apt.isBlockedSlot
                                      ? "#475569"
                                      : palette.blockTitle,
                                  }
                            }
                            className="admin-light-keep shrink-0 rounded-xl border px-2.5 py-1.5 text-center font-mono text-xs font-extrabold"
                          >
                            {apt.time}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`truncate text-xs sm:text-sm font-extrabold ${
                                  isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                                }`}
                              >
                                {apt.isBlockedSlot
                                  ? "Kapalı / Mola"
                                  : apt.customerName}
                              </span>
                              {apt.canComeEarly && !apt.isBlockedSlot && (
                                <span
                                  style={
                                    isDark
                                      ? {
                                          backgroundColor: "rgba(245,158,11,0.22)",
                                          color: "#fcd34d",
                                        }
                                      : {
                                          backgroundColor: "#FEF3C7",
                                          color: "#B45309",
                                        }
                                  }
                                  title="Erken saat boşalırsa gelebilir"
                                  className="admin-light-keep inline-flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                                >
                                  <Zap className="h-2.5 w-2.5 fill-current" />
                                  <span>Erken</span>
                                </span>
                              )}
                              {apt.status === "pending" && !apt.isBlockedSlot && (
                                <span
                                  style={
                                    isDark
                                      ? {
                                          backgroundColor:
                                            "rgba(245,158,11,0.2)",
                                          color: "#fcd34d",
                                        }
                                      : {
                                          backgroundColor: "#FEF3C7",
                                          color: "#B45309",
                                        }
                                  }
                                  className="admin-light-keep shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
                                >
                                  Bekleyen
                                </span>
                              )}
                            </div>
                            <div
                              className={`mt-0.5 truncate text-[11px] font-medium ${
                                isDark ? "text-stone-400" : "text-[#64748B]"
                              }`}
                            >
                              {srvLabel} • {apt.barberName?.replace(/\s*\(.*?\)/, "")}
                            </div>
                          </div>
                        </div>

                        <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8] dark:text-stone-500" />
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================== */}
        {/* SEKME 2: ➕ HIZLI EKLE (PREMIUM EXECUTIVE POS EKRANI)                 */}
        {/* ===================================================================== */}
        {bottomTab === "quick_add" && (
          <form
            onSubmit={handleSaveQuickAdd}
            className="relative rounded-2xl sm:rounded-3xl border border-stone-200 dark:border-[#dfc39e]/25 bg-white dark:bg-[#141416] p-3.5 sm:p-5 shadow-xl dark:shadow-2xl dark:shadow-black/60 flex flex-col gap-3.5 transition-all"
          >
            {/* Üst Zarif Altın Vurgu Çizgisi */}
            <div className="pointer-events-none absolute top-0 left-4 right-4 h-1 rounded-full bg-gradient-to-r from-transparent via-[#dfc39e] to-transparent opacity-80" />

            {/* Kaydırılabilir İçerik Alanı (Sabit alt butonun inputları kapatmaması için alt boşluklu) */}
            <div className="flex flex-col gap-3.5 pb-6 sm:pb-4">
              {/* Başlık & Canlı Durum Özeti */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-stone-100 dark:border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#dfc39e] to-[#b38e5d] text-[#1a110b] shadow-md shadow-[#dfc39e]/20">
                    <Zap className="h-4 w-4 stroke-[2.5]" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-black tracking-tight text-stone-900 dark:text-[#fdf8f5]">
                      Hızlı Randevu Girişi
                    </h2>
                    <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                      Seçimleri yapın, tek dokunuşla anında randevu oluşturun.
                    </p>
                  </div>
                </div>

                {/* Canlı Seçim Özeti Rozeti */}
                <div className="hidden sm:flex items-center gap-2 rounded-full bg-stone-100 dark:bg-white/[0.05] border border-stone-200 dark:border-white/10 px-3 py-1 text-xs">
                  <span className="font-extrabold text-[#dfc39e]">
                    {quickSelectedDay?.isToday ? "Bugün" : quickSelectedDay?.isTomorrow ? "Yarın" : quickSelectedDay?.chipLabel}
                  </span>
                  <span className="text-stone-300 dark:text-stone-600">•</span>
                  <span className="font-bold text-stone-700 dark:text-stone-300">{quickSelectedBarber?.name}</span>
                  {quickTime && (
                    <>
                      <span className="text-stone-300 dark:text-stone-600">•</span>
                      <span className="font-black text-emerald-600 dark:text-emerald-400">{quickTime}</span>
                    </>
                  )}
                  {Number(quickTotalPrice) > 0 ? (
                    <>
                      <span className="text-stone-300 dark:text-stone-600">•</span>
                      <span className="font-black text-[#dfc39e]">{quickTotalPrice}₺</span>
                    </>
                  ) : null}
                </div>
              </div>

              {/* Satır 1 — EN ÜSTTE: Müşteri Adı / İsim ve Telefon (Adım 1) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    <User className="h-3.5 w-3.5 text-[#dfc39e]" />
                    <span>1. Müşteri Adı & Telefon</span>
                  </span>
                  <span className="text-[10px] font-bold text-stone-400">
                    İsim boşsa otomatik &quot;Misafir&quot; yazılır
                  </span>
                </div>

                <CustomerAutocompleteFields
                  shopId={currentShop.slug}
                  fallbackAppointments={appointments}
                  nameValue={quickName}
                  phoneValue={quickPhone}
                  onNameChange={setQuickName}
                  onPhoneChange={setQuickPhone}
                  onSelectCustomer={(c) =>
                    setQuickCustomerBlockedWarning(Boolean(c.is_blocked))
                  }
                  variant="admin"
                />

                {quickCustomerBlockedWarning && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                    <span>
                      Uyarı: Bu müşteri &quot;Engelli&quot; olarak işaretli (online randevu alamaz). Panelden manuel randevu eklemeye devam edebilirsiniz.
                    </span>
                  </div>
                )}
              </div>

              {/* Satır 2 — Gün ve Koltuk/Usta Seçimi (Adım 2) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {/* Gün Seçimi */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      <CalendarDays className="h-3.5 w-3.5 text-[#dfc39e]" />
                      <span>2. Tarih</span>
                    </span>
                    <span className="text-[10px] font-bold text-stone-400">
                      {quickSelectedDay?.dateStr || ""}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {/* Bugün */}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickDayId(todayIsoStr);
                        setQuickTime("");
                      }}
                      className={`cursor-pointer relative flex min-h-[42px] items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                        isQuickDayToday
                          ? "bg-gradient-to-r from-[#dfc39e] to-[#cba37b] text-[#1a110b] font-black shadow-md shadow-[#dfc39e]/20 ring-1 ring-[#dfc39e]"
                          : "border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-white/25 hover:bg-stone-100 dark:hover:bg-[#1f1a16]"
                      }`}
                    >
                      <CalendarDays className={`h-3.5 w-3.5 shrink-0 ${isQuickDayToday ? "text-[#1a110b]" : "text-[#dfc39e]"}`} />
                      <span>Bugün</span>
                      <span
                        className={`text-[9px] px-1 rounded font-black uppercase ${
                          isQuickDayToday
                            ? "bg-[#1a110b]/15 text-[#1a110b]"
                            : "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                        }`}
                      >
                        Canlı
                      </span>
                    </button>

                    {/* Diğer Günler (Tüm cihazlarda sorunsuz native takvim overlay) */}
                    <div
                      className={`relative overflow-hidden cursor-pointer flex min-h-[42px] items-center justify-center gap-2 rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                        isQuickOtherDaySelected
                          ? "bg-gradient-to-r from-[#dfc39e] to-[#cba37b] text-[#1a110b] font-black shadow-md shadow-[#dfc39e]/20 ring-1 ring-[#dfc39e]"
                          : "border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-white/25 hover:bg-stone-100 dark:hover:bg-[#1f1a16]"
                      }`}
                    >
                      <CalendarDays className={`h-3.5 w-3.5 shrink-0 ${isQuickOtherDaySelected ? "text-[#1a110b]" : "text-[#dfc39e]"}`} />
                      <span className="truncate">
                        {isQuickOtherDaySelected
                          ? formatQuickShortDateWithDay(strictQuickDayId)
                          : "Diğer Günler"}
                      </span>
                      <input
                        type="date"
                        aria-label="Diğer Günler Takvim Seçimi"
                        min={todayIsoStr}
                        value={isQuickOtherDaySelected ? strictQuickDayId : ""}
                        onClick={(e) => {
                          try {
                            e.currentTarget.showPicker?.();
                          } catch {
                            // iOS Safari / desteklemeyen tarayıcılar kendi yerel takvimini açar
                          }
                        }}
                        onChange={(e) => {
                          const val = (e.target.value || "").trim();
                          if (!val || val < todayIsoStr) {
                            setQuickDayId(todayIsoStr);
                          } else {
                            setQuickDayId(val);
                          }
                          setQuickTime("");
                        }}
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      />
                    </div>
                  </div>
                </div>

                {/* Usta / Koltuk Seçimi */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                      <Scissors className="h-3.5 w-3.5 text-[#dfc39e]" />
                      <span>Usta / Koltuk</span>
                    </span>
                    <span className="text-[10px] font-bold text-stone-400 truncate max-w-[120px]">
                      {quickSelectedBarber?.chairName || ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 custom-scrollbar">
                    {(realBarbers.length > 0 ? realBarbers : barbers).map((b) => {
                      const isSelected =
                        (quickBarberId || (realBarbers[0]?.id ?? barbers[0]?.id)) === b.id;
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => setQuickBarberId(b.id)}
                          className={`cursor-pointer shrink-0 flex items-center gap-1.5 rounded-xl py-2 px-3 text-xs font-bold transition-all ${
                            isSelected
                              ? "bg-gradient-to-r from-[#dfc39e] to-[#cba37b] text-[#1a110b] font-black shadow-md shadow-[#dfc39e]/20 ring-1 ring-[#dfc39e]"
                              : "border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] text-stone-700 dark:text-stone-300 hover:border-stone-300 dark:hover:border-white/25 hover:bg-stone-100 dark:hover:bg-[#1f1a16]"
                          }`}
                        >
                          <Scissors className={`h-3.5 w-3.5 ${isSelected ? "text-[#1a110b]" : "text-[#dfc39e]"}`} />
                          <span>{b.name}</span>
                          {b.whatsappInstance?.trim() ? (
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isSelected ? "bg-emerald-800" : "bg-emerald-400"
                              }`}
                              title={`Özel WhatsApp Hattı: ${b.whatsappInstance}`}
                            />
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Satır 3 — Hizmet Seçimi (Adım 3) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    <Scissors className="h-3.5 w-3.5 text-[#dfc39e]" />
                    <span>3. Hizmet Seçimi</span>
                  </span>
                  {quickSelectedServices.length > 0 && (
                    <span className="text-[11px] font-black text-[#dfc39e]">
                      {Number(quickTotalPrice) > 0
                        ? `Toplam: ${quickTotalPrice}₺ • ${quickTotalDuration} dk`
                        : `${quickTotalDuration} dk`}
                    </span>
                  )}
                </div>

                <div
                  className={`grid gap-2 ${
                    services.length >= 4
                      ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4"
                      : services.length === 3
                      ? "grid-cols-3"
                      : "grid-cols-2"
                  }`}
                >
                  {services.map((srv) => {
                    const isSelected = quickServiceIds.includes(srv.id);
                    const price = getServicePriceForBarber(srv, quickSelectedBarber);
                    const duration = Number(srv.duration) || 30;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleQuickService(srv.id)}
                        className={`cursor-pointer group relative flex flex-col justify-between rounded-xl border p-2.5 text-left transition-all ${
                          isSelected
                            ? "border-[#dfc39e] bg-[#dfc39e]/15 dark:bg-[#dfc39e]/15 shadow-sm ring-1 ring-[#dfc39e]"
                            : "border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] hover:border-stone-300 dark:hover:border-white/25 hover:bg-stone-100 dark:hover:bg-[#1f1a16]"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-1 mb-1.5">
                          <span
                            className={`text-xs font-black line-clamp-1 ${
                              isSelected
                                ? "text-stone-900 dark:text-[#fdf8f5]"
                                : "text-stone-800 dark:text-stone-200"
                            }`}
                          >
                            {srv.name}
                          </span>
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full transition-all ${
                              isSelected
                                ? "bg-[#dfc39e] text-[#1a110b]"
                                : "border border-stone-300 dark:border-white/20 bg-transparent text-transparent"
                            }`}
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-[10px] font-bold text-stone-500 dark:text-stone-400">
                            ⏱️ {duration} dk
                          </span>
                          {Number(price) > 0 ? (
                            <span
                              className={`font-black ${
                                isSelected
                                  ? "text-[#1a110b] dark:text-[#dfc39e]"
                                  : "text-stone-700 dark:text-stone-300"
                              }`}
                            >
                              {price}₺
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Satır 4 — Boş Saatler (Adım 4) */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between px-0.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                    <Clock className="h-3.5 w-3.5 text-emerald-500" />
                    <span>4. Uygun Saatler</span>
                  </span>
                  <span className="rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                    {quickAvailableSlots.length > 0
                      ? `${quickAvailableSlots.length} saat müsait`
                      : "Müsait saat yok"}
                  </span>
                </div>

                {quickAvailableSlots.length === 0 ? (
                  <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-center text-xs font-bold text-amber-700 dark:text-amber-400 flex items-center justify-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                    <span>
                      {isQuickDayClosed
                        ? "Seçilen gün haftalık tatil günü olarak kapalı. Lütfen başka bir gün seçiniz."
                        : isQuickDayToday
                        ? "Bugün için seçilen personelde uygun boş saat kalmadı."
                        : "Bu gün için seçilen personelde uygun boş saat kalmadı."}
                    </span>
                  </div>
                ) : (
                  <div className="max-h-[140px] overflow-y-auto pr-1 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-1.5 custom-scrollbar">
                    {quickAvailableSlots.map((slot) => {
                      const isSelected = quickTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          onClick={() => setQuickTime(slot.time)}
                          className={`cursor-pointer py-2 px-1 text-xs font-black rounded-xl transition-all text-center ${
                            isSelected
                              ? "bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 text-stone-950 font-black shadow-md shadow-emerald-500/30 ring-2 ring-emerald-300 scale-[1.02]"
                              : "border border-emerald-500/20 bg-emerald-500/5 dark:bg-[#131d17] text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/15 hover:border-emerald-500/40"
                          }`}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Otomatik WhatsApp Onayı Anahtarı */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/25 bg-emerald-50/70 dark:bg-emerald-500/10 px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageCircle className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-stone-900 dark:text-[#fdf8f5]">
                      Müşteriye WhatsApp onayı gönder
                    </div>
                    <p className="text-[10px] font-medium text-stone-500 dark:text-stone-400 truncate">
                      {hasValidCustomerPhone(quickPhone)
                        ? "Onay mesajı ve tek tıkla iptal linki otomatik iletilir."
                        : "Telefon numarası girildiğinde otomatik onay mesajı gönderilir."}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={quickSendWhatsApp}
                  onClick={() => setQuickSendWhatsApp((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    quickSendWhatsApp
                      ? "bg-emerald-500"
                      : "bg-stone-300 dark:bg-stone-700"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      quickSendWhatsApp ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {quickError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                  <span>{quickError}</span>
                </div>
              )}
            </div>

            {/* SABİT ALT ÇUBUK: Hemen Randevu Ekle (Alt menü barının hemen üstünde her zaman görünür ve tıklanabilir) */}
            <div className="sticky bottom-[60px] sm:bottom-[64px] z-40 -mx-3.5 -mb-3.5 sm:-mx-5 sm:-mb-5 rounded-b-2xl sm:rounded-b-3xl border-t border-stone-200 dark:border-[#dfc39e]/25 bg-white/95 dark:bg-[#141416]/95 px-3.5 py-3 sm:px-5 backdrop-blur-xl shadow-[0_-8px_24px_-8px_rgba(0,0,0,0.3)]">
              <button
                type="submit"
                disabled={!quickTime || quickAvailableSlots.length === 0}
                className="cursor-pointer group relative flex h-12 w-full items-center justify-between rounded-xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 px-4 text-stone-950 font-black shadow-lg shadow-emerald-500/25 transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed disabled:filter-none"
              >
                <div className="flex items-center gap-2 text-sm sm:text-base">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-stone-950/20 text-stone-950">
                    <Zap className="h-4 w-4 fill-stone-950" />
                  </span>
                  <span>Hemen Randevu Ekle</span>
                </div>

                <div className="flex items-center gap-2">
                  {quickTime && (
                    <span className="rounded-lg bg-stone-950/20 px-2.5 py-1 text-xs font-extrabold tracking-wide">
                      ⏰ {quickTime}
                    </span>
                  )}
                  {Number(quickTotalPrice) > 0 ? (
                    <span className="rounded-lg bg-stone-950 text-white dark:text-[#dfc39e] px-2.5 py-1 text-xs font-black shadow-sm">
                      {quickTotalPrice}₺
                    </span>
                  ) : null}
                </div>
              </button>
            </div>
          </form>
        )}

        {/* ===================================================================== */}
        {/* SEKME 4: ⚙️ DİĞER (TEK SÜTUN YATAY MENÜ & TÜM SALON AYARLARI)         */}
        {/* ===================================================================== */}
        {bottomTab === "other" && (
          <div className="space-y-4">
            {otherSubTab === "hub" ? (
              <div className="flex flex-col gap-2.5">
                {/* 1. Ciro, Randevu Özeti & Hakediş */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("stats_blacklist")}
                  className="group flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border border-emerald-500/45 dark:border-emerald-400/35 bg-gradient-to-r from-emerald-50/90 via-white to-amber-50/60 dark:from-[#122019] dark:via-[#151716] dark:to-[#1a1612] px-4 py-3 text-left shadow-sm transition-all hover:border-emerald-500 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 via-emerald-600 to-teal-700 text-white shadow-sm shadow-emerald-600/25">
                      <TrendingUp className="h-5 w-5 stroke-[2.3]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span className="text-sm sm:text-[15px] font-black text-stone-900 dark:text-[#fdf8f5]">
                          Ciro & Randevu Özeti
                        </span>
                        <span className="inline-flex items-center rounded-full bg-emerald-600 dark:bg-emerald-500/25 px-2.5 py-0.5 text-[11px] font-black text-white dark:text-emerald-300">
                          Bu Ay {revenueAnalytics.periods.month.revenue.toLocaleString("tr-TR")} ₺
                        </span>
                        <span className="inline-flex items-center rounded-full bg-stone-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-stone-700 dark:text-stone-200">
                          {revenueAnalytics.periods.all.totalBooked} Randevu
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-stone-600 dark:text-stone-400">
                        Günlük/haftalık/aylık ciro, randevu sayıları ve usta hakedişi
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-600 dark:group-hover:text-emerald-400" />
                </button>

                {/* 1B. Kara Liste (Ayrı Sekme) */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("blacklist")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-gradient-to-r from-rose-50/75 via-white to-rose-50/40 dark:from-[#211316] dark:via-[#171214] dark:to-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-rose-500 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400">
                      <ShieldAlert className="h-5 w-5 stroke-[2.2]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Kara Liste
                        </span>
                        <span className="inline-flex items-center rounded-full bg-rose-500/15 dark:bg-rose-500/25 px-2.5 py-0.5 text-[11px] font-black text-rose-700 dark:text-rose-300">
                          {globalBlacklist.length} Kayıt
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-stone-600 dark:text-stone-400">
                        Randevusuna gelmeyenler, kapora şartı ve kara liste yönetimi
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-rose-500" />
                </button>

                {/* 2. Müşteriler */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("customers")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-[#c88a53]/40 bg-gradient-to-r from-amber-50/75 via-white to-amber-50/40 dark:from-[#211914] dark:via-[#171310] dark:to-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53] active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#d4af7a] via-[#e5cbb0] to-[#b47b48] text-[#1a110b] shadow-sm shadow-[#c88a53]/25">
                      <Users className="h-5 w-5 stroke-[2.2]" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Müşteriler
                        </span>
                        <span className="inline-flex items-center rounded-full bg-[#dfc39e] px-2.5 py-0.5 text-[11px] font-black text-[#1a110b]">
                          {customerCount} Kayıtlı
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs font-medium text-stone-600 dark:text-stone-400">
                        Müşteri rehberi, berber notları, engelli takibi ve ziyaret geçmişi
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 2. Hizmetler & Fiyatlar */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("services")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 dark:bg-[#dfc39e]/15 text-amber-800 dark:text-[#dfc39e]">
                      <Scissors className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Hizmetler & Fiyatlar
                        </span>
                        <span className="rounded-full bg-stone-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-stone-600 dark:text-stone-300">
                          {services.length}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        İşlem süreleri, salon ücretleri ve yeni hizmet ekleme
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 3. Çalışma Saatleri & Tatil Günleri */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("schedule")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      <Clock className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        Çalışma Saatleri & Tatil Günleri
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        {shopSettings.openTime} - {shopSettings.closeTime} • Öğle molası, tatil günleri ve kapora
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 4. WhatsApp & Oto-Cevap Ayarları */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("whatsapp")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-emerald-500/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      <MessageCircle className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          WhatsApp & Oto-Cevap Ayarları
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
                            Boolean(
                              currentShop.whatsapp_enabled ||
                                currentShop.whatsappEnabled ||
                                autoReplyEnabledDraft
                            )
                              ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                              : "bg-stone-200 dark:bg-white/10 text-stone-600 dark:text-stone-400"
                          }`}
                        >
                          {Boolean(
                            currentShop.whatsapp_enabled ||
                              currentShop.whatsappEnabled ||
                              autoReplyEnabledDraft
                          )
                            ? "Aktif"
                            : "Pasif"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        Hatırlatma & onay mesaj şablonları ve anahtar kelime oto-cevap botu
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-emerald-500" />
                </button>

                {/* 5. Randevu Linki & QR Kod */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("qr_link")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 dark:bg-teal-500/15 text-teal-700 dark:text-teal-300">
                      <QrCode className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Randevu Linki & QR Kod
                        </span>
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 px-2 py-0.5 text-[10px] font-black text-emerald-800 dark:text-emerald-300">
                          Canlı
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        Müşteri randevu karekodu, hızlı link kopyalama ve kapı afişi
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 6. Ustalar & Koltuklar */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("barbers")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300">
                      <Armchair className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Ustalar & Koltuklar
                        </span>
                        <span className="rounded-full bg-stone-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-stone-600 dark:text-stone-300">
                          {barbers.length}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        Personel yönetimi, prim oranları ve ustaya özel fiyatlar
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 8. Salon Bilgileri */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("shop_info")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300">
                      <Settings className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        Salon Bilgileri
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        Salon adı, telefon, adres, logo, kapora IBAN ve yönetici PIN
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>

                {/* 9. Görünüm / Tema & Hesap Ayarları */}
                <button
                  type="button"
                  onClick={() => setOtherSubTab("appearance_account")}
                  className="group flex min-h-[60px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-4 py-3 text-left shadow-sm transition-all hover:border-[#c88a53]/60 active:scale-[0.99] cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-stone-100 dark:bg-white/10 text-amber-600 dark:text-amber-300">
                      {theme === "dark" ? (
                        <Moon className="h-5 w-5" />
                      ) : (
                        <Sun className="h-5 w-5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                          Görünüm / Tema & Hesap Ayarları
                        </span>
                        <span className="rounded-full bg-stone-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-stone-600 dark:text-stone-300">
                          {theme === "dark" ? "Koyu" : "Açık"}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-stone-500 dark:text-stone-400">
                        Tema modu, sesli bildirimler, vitrin önizleme ve güvenli çıkış
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-stone-400 dark:text-stone-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#c88a53]" />
                </button>
              </div>
            ) : (
              /* ALT BÖLÜM ÜST BARI: ← DİĞER GERİ DÖN BUTONU + AKTİF BÖLÜM BAŞLIĞI */
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] px-3 py-2.5 shadow-sm">
                <button
                  type="button"
                  onClick={() => setOtherSubTab("hub")}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-white/15 bg-stone-50 dark:bg-white/5 px-3 py-2 text-xs font-black text-stone-800 dark:text-[#fdf8f5] hover:border-[#c88a53]/70 hover:text-amber-900 dark:hover:text-[#dfc39e] transition active:scale-95 cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>Diğer</span>
                </button>
                <span className="truncate text-xs sm:text-sm font-black text-stone-800 dark:text-[#e6ccb2]">
                  {otherSubTab === "customers" && `Müşteriler (${customerCount})`}
                  {otherSubTab === "services" && "Hizmetler & Fiyatlar"}
                  {otherSubTab === "schedule" && "Çalışma Saatleri & Tatil Günleri"}
                  {otherSubTab === "whatsapp" && "WhatsApp & Oto-Cevap Ayarları"}
                  {otherSubTab === "qr_link" && "Randevu Linki & QR Kod"}
                  {otherSubTab === "barbers" && `Ustalar & Koltuklar (${barbers.length})`}
                  {otherSubTab === "stats_blacklist" && "Ciro & Randevu Özeti"}
                  {otherSubTab === "shop_info" && "Salon Bilgileri"}
                  {otherSubTab === "appearance_account" && "Görünüm / Tema & Hesap Ayarları"}
                </span>
              </div>
            )}

            {/* DİĞER ALT BÖLÜM: 👥 MÜŞTERİLER (CRM REHBERİ, BERBER NOTLARI & GEÇMİŞ) */}
            {otherSubTab === "customers" && (
              <CustomersCrmPanel
                shopId={currentShop.slug}
                shopName={currentShop.name}
                appointments={appointments}
                onCountChange={setCustomerCount}
                onNotify={(title, msg, type) =>
                  triggerToast(
                    title,
                    msg,
                    type === "warning" ? "warning" : "success"
                  )
                }
                onBookCustomer={(c) => {
                  setQuickName(c.name);
                  setQuickPhone(c.phone);
                  setQuickCustomerBlockedWarning(Boolean(c.isBlocked));
                  if (!strictQuickDayId || strictQuickDayId < todayIsoStr) {
                    setQuickDayId(todayIsoStr);
                    setQuickTime("");
                  }
                  setBottomTab("quick_add");
                  triggerToast(
                    `${c.name} Seçildi`,
                    c.isBlocked
                      ? "Uyarı: Bu müşteri engelli olarak işaretli. Yine de manuel randevu ekleyebilirsiniz."
                      : "Ad ve telefon otomatik dolduruldu, sadece saat ve hizmeti seçip kaydedin.",
                    c.isBlocked ? "warning" : "success"
                  );
                }}
              />
            )}

            {/* DİĞER ALT BÖLÜM: 📱 RANDEVU LİNKİ & QR KOD */}
            {otherSubTab === "qr_link" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-emerald-500/40 dark:border-emerald-400/50 bg-white dark:bg-gradient-to-r dark:from-[#141b16] dark:via-[#121614] dark:to-[#141416] p-4 sm:p-5 shadow-md dark:shadow-xl dark:shadow-emerald-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => setIsQuickQrModalOpen(true)}
                      className="group relative flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border-2 border-emerald-500 dark:border-emerald-400 bg-white p-2 shadow-lg shadow-emerald-500/20 dark:shadow-emerald-500/30 transition-all hover:scale-105 active:scale-95 cursor-pointer"
                      title="Karekodu tam ekran büyütmek için dokunun"
                    >
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=0&ecc=H&color=000000&bgcolor=ffffff&data=${encodeURIComponent(
                          getShopBookingUrl(currentShop.slug)
                        )}`}
                        alt="Randevu QR Kodu"
                        className="h-full w-full object-contain select-none"
                      />
                      <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity">
                        <QrCode className="h-5 w-5 text-emerald-300" />
                        <span className="text-[10px] font-black text-white mt-0.5">Büyüt 🔍</span>
                      </div>
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm sm:text-base font-black text-stone-900 dark:text-[#fdf8f5] truncate">
                          Müşteri Randevu QR Kodu & Link
                        </h4>
                        <span className="rounded-full bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-500/40 px-2 py-0.5 text-[10px] font-black text-emerald-800 dark:text-emerald-300 shrink-0">
                          Canlı
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-stone-600 dark:text-stone-300">
                        Karekoda dokunarak büyütebilir, randevu linkinizi kopyalayabilir veya kapı afişinizi yazdırabilirsiniz.
                      </p>
                      <p className="mt-1.5 truncate rounded-lg bg-stone-100 dark:bg-white/5 px-2.5 py-1 font-mono text-[11px] font-bold text-stone-700 dark:text-[#dfc39e]">
                        {getShopBookingUrl(currentShop.slug)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsQuickQrModalOpen(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-400 dark:border-emerald-400/50 px-4 py-3 text-xs font-black text-emerald-900 dark:text-emerald-200 hover:bg-emerald-200 dark:hover:bg-emerald-500/30 transition active:scale-95 cursor-pointer shadow-sm"
                  >
                    <QrCode className="h-4 w-4 text-emerald-700 dark:text-emerald-300 stroke-[2.5]" />
                    <span>📱 Hızlı QR Kod Büyüt</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyBookingLink}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-sky-400 dark:border-sky-500/40 bg-sky-100 dark:bg-sky-500/15 px-4 py-3 text-xs font-black text-sky-900 dark:text-sky-300 transition hover:bg-sky-200 dark:hover:bg-sky-500/25 active:scale-95 cursor-pointer shadow-sm"
                  >
                    <Share2 className="h-4 w-4 text-sky-700 dark:text-sky-400" />
                    <span>{copiedShareLink ? "Link Kopyalandı ✓" : "📋 Randevu Linkini Kopyala"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-400 dark:border-[#dfc39e]/40 bg-amber-100 dark:bg-[#dfc39e]/15 px-4 py-3 text-xs font-black text-amber-900 dark:text-[#dfc39e] hover:bg-amber-200 dark:hover:bg-[#dfc39e]/25 transition active:scale-95 cursor-pointer shadow-sm"
                  >
                    <span>🖨️ Kapı Afiş Şablonu</span>
                  </button>
                </div>
              </div>
            )}

            {/* DİĞER ALT BÖLÜM: 🎨 GÖRÜNÜM / TEMA & HESAP AYARLARI */}
            {otherSubTab === "appearance_account" && (
              <div className="space-y-3">
                {/* Tema Değiştirici */}
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 text-left transition hover:border-[#c88a53]/50 active:scale-[0.99] cursor-pointer shadow-sm"
                >
                  <div className="flex items-center gap-3.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 dark:bg-white/10 text-amber-600 dark:text-amber-300">
                      {theme === "dark" ? (
                        <Sun className="h-5 w-5" />
                      ) : (
                        <Moon className="h-5 w-5" />
                      )}
                    </span>
                    <div>
                      <div className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        Görünüm Teması
                      </div>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {theme === "dark"
                          ? "Koyu Mod aktif — Açık moda geçmek için dokunun"
                          : "Açık Mod aktif — Koyu moda geçmek için dokunun"}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-xl bg-stone-100 dark:bg-white/10 px-3 py-1.5 text-xs font-black text-stone-700 dark:text-stone-200">
                    {theme === "dark" ? "Koyu" : "Açık"}
                  </span>
                </button>

                {/* Sesli Zil & Tarayıcı Bildirimleri */}
                <button
                  type="button"
                  onClick={handleEnableNotificationsAndSound}
                  className="flex min-h-[64px] w-full items-center justify-between gap-3 rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 text-left transition hover:border-emerald-500/50 active:scale-[0.99] cursor-pointer shadow-sm"
                >
                  <div className="flex items-center gap-3.5">
                    <span
                      className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                        notifPermission === "granted"
                          ? "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-100 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      <Volume2 className="h-5 w-5" />
                    </span>
                    <div>
                      <div className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        Sesli Zil & Telefon Bildirimi
                      </div>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        Yeni randevu geldiğinde anlık ses ve bildirim uyarısı al
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-xl px-3 py-1.5 text-xs font-black ${
                      notifPermission === "granted"
                        ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                        : "bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-200"
                    }`}
                  >
                    {notifPermission === "granted" ? "Açık ✓" : "Aktif Et"}
                  </span>
                </button>

                {/* Vitrini Gör & Güvenli Çıkış */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <Link
                    href={`/?shop=${currentShop.slug}&preview=1`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 px-4 py-3 text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition shadow-sm"
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>Müşteri Vitrinini Gör</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      const targetShopSlug = currentShop?.slug;
                      lockAdminSession(targetShopSlug);
                      if (typeof window !== "undefined") {
                        window.location.href = targetShopSlug
                          ? `/s/${encodeURIComponent(targetShopSlug)}`
                          : "/admin";
                      }
                    }}
                    className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-rose-300 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 px-4 py-3 text-xs sm:text-sm font-black text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/25 transition cursor-pointer shadow-sm"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Güvenli Çıkış</span>
                  </button>
                </div>
              </div>
            )}

            {/* 3.0: SALON PROFİLİ & İLETİŞİM BİLGİLERİ (BERBER PANELİNDE DÜZENLENEBİLİR) */}
            {otherSubTab === "shop_info" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-stone-200 dark:border-[#dfc39e]/35 bg-white dark:bg-gradient-to-br dark:from-[#1a191d] dark:via-[#161519] dark:to-[#111113] p-4 sm:p-6 shadow-md dark:shadow-xl dark:shadow-[#dfc39e]/15">
                  <div className="flex flex-col justify-between gap-3 border-b border-stone-200 dark:border-white/10 pb-4 sm:flex-row sm:items-center">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-[#dfc39e]/20 text-amber-800 dark:text-[#dfc39e]">
                          <Scissors className="h-4 w-4" />
                        </span>
                        <h3 className="text-base font-extrabold text-stone-900 dark:text-[#fdf8f5] sm:text-lg">
                          Salon Profil & İletişim Bilgileri
                        </h3>
                      </div>
                      <p className="mt-1 text-xs font-medium text-stone-600 dark:text-stone-400">
                        Müşterilerinizin randevu sayfasında ve WhatsApp bildirimlerinde gördüğü iletişim ve adres bilgilerinizi buradan güncelleyin.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={handleCopyShopPageUrl}
                      className="inline-flex items-center gap-1.5 self-start rounded-xl border border-sky-400 dark:border-sky-500/40 bg-sky-100 dark:bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-900 dark:text-sky-300 transition hover:bg-sky-200 dark:hover:bg-sky-500/20 sm:self-auto"
                    >
                      <Share2 className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
                      <span>{isCopiedShopUrl ? "Link Kopyalandı!" : "Randevu Linkimi Kopyala"}</span>
                    </button>
                  </div>

                  <form onSubmit={handleSaveShopInfo} className="mt-5 space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          Salon / Berber Adı
                        </label>
                        <input
                          type="text"
                          required
                          value={shopNameInput}
                          onChange={(e) => setShopNameInput(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                          placeholder="Örn: Atelier Noir Beşiktaş"
                        />
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Müşteri sayfasında başlık olarak görünür.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          WhatsApp & Randevu Telefon Numarası
                        </label>
                        <div className="relative mt-1.5">
                          <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-500 dark:text-stone-400" />
                          <input
                            type="tel"
                            required
                            value={shopPhoneInput}
                            onChange={(e) => setShopPhoneInput(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] py-2.5 pl-9 pr-3 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                            placeholder="0532 800 50 60"
                          />
                        </div>
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Müşterilere gidecek otomatik WhatsApp onay linkleri bu numara ile ilişkilendirilir.
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          İlçe / Konum / Adres
                        </label>
                        <div className="relative mt-1.5">
                          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-500 dark:text-stone-400" />
                          <input
                            type="text"
                            value={shopDistrictInput}
                            onChange={(e) => setShopDistrictInput(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] py-2.5 pl-9 pr-3 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                            placeholder="Beşiktaş, İstanbul"
                          />
                        </div>
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Müşteriler randevu alırken salonunuzun konumunu bu metin ile görür.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          Slogan / Alt Başlık
                        </label>
                        <input
                          type="text"
                          value={shopSubtitleInput}
                          onChange={(e) => setShopSubtitleInput(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                          placeholder="VIP Grooming & Gentlemen's Club"
                        />
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Salonunuzun tarzını yansıtan kısa tanıtım cümlesi.
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          🏦 Berber IBAN Hesabı (Kapora İçin)
                        </label>
                        <input
                          type="text"
                          value={shopIbanInput}
                          onChange={(e) => setShopIbanInput(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] px-3.5 py-2.5 font-mono text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                          placeholder="TR00 0000 0000 0000 0000 0000 00"
                        />
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Kara listedeki müşterilerin randevularını kesinleştirmek için göndereceği banka IBAN bilgisi.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          💰 Kara Liste Kapora Tutarı (TL)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="25"
                          value={shopDepositInput}
                          onChange={(e) => setShopDepositInput(Math.max(0, Number(e.target.value) || 0))}
                          className="mt-1.5 w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                          placeholder="100"
                        />
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Daha önce randevusuna gelmeyen müşterilerden talep edilecek güvence kapora bedeli.
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          Dükkan Yönetim PIN Şifresi
                        </label>
                        <div className="relative mt-1.5">
                          <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-500 dark:text-stone-400" />
                          <input
                            type="text"
                            maxLength={16}
                            value={shopPinInput}
                            onChange={(e) => setShopPinInput(e.target.value)}
                            className="w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] py-2.5 pl-9 pr-3 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                            placeholder="1234"
                          />
                        </div>
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Yönetim paneline giriş yaparken kullandığınız gizli PIN kodunuz.
                        </span>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                          Özel Müşteri Randevu Linkiniz
                        </label>
                        <div className="mt-1.5 flex items-center gap-2">
                          <input
                            type="text"
                            readOnly
                            value={getShopBookingUrl(currentShop.slug)}
                            className="w-full rounded-xl border border-sky-400 dark:border-sky-500/30 bg-sky-50 dark:bg-[#111113] px-3.5 py-2.5 font-mono text-xs font-bold text-sky-900 dark:text-sky-300 focus:outline-none cursor-default"
                          />
                          <button
                            type="button"
                            onClick={handleCopyShopPageUrl}
                            className="shrink-0 rounded-xl border border-sky-400 dark:border-sky-500/40 bg-sky-100 dark:bg-sky-500/15 p-2.5 text-sky-900 dark:text-sky-300 hover:bg-sky-200 dark:hover:bg-sky-500/25"
                            title="Linki Kopyala"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        </div>
                        <span className="mt-1 block text-[11px] font-medium text-stone-600 dark:text-stone-400">
                          Instagram biyografinize veya WhatsApp durumunuza ekleyeceğiniz link.
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                        🖼️ Dükkan Logosu (Görsel Linki / URL — Opsiyonel)
                      </label>
                      <div className="mt-1.5 flex items-center gap-3">
                        <ShopLogo
                          shopName={shopNameInput || currentShop.name}
                          logoUrl={shopLogoUrlInput}
                          isLoading={!hydrated}
                          sizeClass="h-10 w-10"
                          textClass="text-xs"
                        />
                        <input
                          type="url"
                          value={shopLogoUrlInput}
                          onChange={(e) => setShopLogoUrlInput(e.target.value)}
                          className="w-full rounded-xl border border-stone-300 dark:border-white/10 bg-white dark:bg-[#111113] px-3.5 py-2.5 text-xs font-bold text-stone-900 dark:text-[#fdf8f5] focus:border-[#dfc39e] focus:outline-none"
                          placeholder="https://.../logo.png (Boş bırakılırsa baş harf rozeti gösterilir)"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
                      <div className="text-[11px] font-semibold text-amber-900 dark:text-[#f3e8dc]/80">
                        ✨ Kaydettiğiniz tüm bilgiler tüm cihazlarda ve müşteri randevu sayfasında anında güncellenir.
                      </div>
                      <button
                        type="submit"
                        className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-5 py-2.5 text-xs font-extrabold text-[#1a110b] shadow-lg shadow-[#dfc39e]/25 transition hover:brightness-110"
                      >
                        <Save className="h-4 w-4" />
                        <span>Salon Bilgilerini Kaydet</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* 3A: CİRO, RANDEVU İSTATİSTİKLERİ, HAKEDİŞ VE KARA LİSTE */}
            {otherSubTab === "stats_blacklist" && (() => {
              const periodLabels: Record<RevenuePeriodFilter, string> = {
                today: "Bugün",
                week: "Bu Hafta",
                month: "Bu Ay",
                all: "Tüm Zamanlar",
              };
              const sel = revenueAnalytics.selected;
              const totalForBar = Math.max(1, sel.totalBooked);
              const completedPct = (sel.completedCount / totalForBar) * 100;
              const activePct = (sel.activeCount / totalForBar) * 100;
              const cancelledPct = (sel.cancelledCount / totalForBar) * 100;
              const noShowPct = (sel.noShowCount / totalForBar) * 100;
              const topServiceMaxCount = Math.max(
                1,
                revenueAnalytics.topServices[0]?.count || 1
              );

              return (
              <div className="space-y-4">
                {/* 1. Dönem Seçici (Bugün / Bu Hafta / Bu Ay / Tüm Zamanlar) */}
                <div className="grid grid-cols-4 gap-1.5 rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-100/80 dark:bg-[#101012] p-1.5">
                  {(["today", "week", "month", "all"] as RevenuePeriodFilter[]).map(
                    (p) => {
                      const active = revenuePeriod === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setRevenuePeriod(p)}
                          className={`rounded-xl px-2 py-2 text-xs font-black transition cursor-pointer ${
                            active
                              ? "bg-white dark:bg-[#231c16] text-stone-900 dark:text-[#f3e8dc] shadow-sm ring-1 ring-emerald-500/40 dark:ring-[#dfc39e]/40"
                              : "text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200"
                          }`}
                        >
                          {p === "all" ? "Tümü" : periodLabels[p]}
                        </button>
                      );
                    }
                  )}
                </div>

                {/* 2. Ana Ciro Özet Kartı + 4 Dönem Hızlı Karşılaştırma */}
                <div className="rounded-2xl border border-emerald-500/30 bg-emerald-50/60 dark:bg-[#141416] p-4 sm:p-5 shadow-sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>{periodLabels[revenuePeriod]} Net Ciro</span>
                      </span>
                      <p className="mt-1 text-3xl sm:text-4xl font-black tracking-tight text-stone-900 dark:text-[#fdf8f5]">
                        {sel.revenue.toLocaleString("tr-TR")} ₺
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-bold text-stone-600 dark:text-stone-400">
                        <span>{sel.completedCount} tamamlanan randevu</span>
                        <span className="opacity-40">•</span>
                        <span>
                          Ort. {revenueAnalytics.avgTicket.toLocaleString("tr-TR")} ₺ / randevu
                        </span>
                      </div>
                    </div>

                    {sel.expectedRevenue > 0 && (
                      <div className="inline-flex items-center gap-2 self-start sm:self-end rounded-xl border border-sky-500/30 bg-sky-50 dark:bg-sky-500/10 px-3 py-2">
                        <Clock className="h-4 w-4 text-sky-700 dark:text-sky-300 shrink-0" />
                        <div className="text-left">
                          <span className="block text-[10px] font-bold text-sky-800 dark:text-sky-300">
                            Beklenen Ek Ciro ({sel.activeCount} aktif)
                          </span>
                          <span className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                            +{sel.expectedRevenue.toLocaleString("tr-TR")} ₺
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 4 Dönem Karşılaştırma Kutuları (Tıklanabilir) */}
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        { key: "today", label: "Bugün" },
                        { key: "week", label: "Bu Hafta" },
                        { key: "month", label: "Bu Ay" },
                        { key: "all", label: "Toplam" },
                      ] as { key: RevenuePeriodFilter; label: string }[]
                    ).map(({ key, label }) => {
                      const item = revenueAnalytics.periods[key];
                      const isSelected = revenuePeriod === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setRevenuePeriod(key)}
                          className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                            isSelected
                              ? "border-emerald-500/60 bg-white dark:bg-[#1c231e] shadow-sm"
                              : "border-stone-200/80 dark:border-white/10 bg-white/75 dark:bg-[#101012] hover:border-emerald-500/40"
                          }`}
                        >
                          <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400">
                            {label}
                          </span>
                          <p className="mt-0.5 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                            {item.revenue.toLocaleString("tr-TR")} ₺
                          </p>
                          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            {item.totalBooked} randevu
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Randevu Sayıları & Durum Dağılımı ("Ne Kadar Randevu Aldık?") */}
                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 sm:p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        <CalendarDays className="h-4 w-4 text-amber-700 dark:text-[#dfc39e]" />
                        <span>
                          Randevu İstatistikleri ({periodLabels[revenuePeriod]})
                        </span>
                      </h3>
                      <p className="mt-0.5 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                        Toplam {sel.totalBooked} müşteri randevusu alındı (molalar hariç)
                      </p>
                    </div>
                    <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-black text-emerald-800 dark:text-emerald-300">
                      %{revenueAnalytics.completionRate} Tamamlanma
                    </span>
                  </div>

                  {/* Durum Oran Çubuğu */}
                  {sel.totalBooked > 0 && (
                    <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-white/5">
                      {completedPct > 0 && (
                        <div
                          style={{ width: `${completedPct}%` }}
                          className="bg-emerald-500 transition-all"
                          title={`Tamamlanan: ${sel.completedCount}`}
                        />
                      )}
                      {activePct > 0 && (
                        <div
                          style={{ width: `${activePct}%` }}
                          className="bg-sky-500 transition-all"
                          title={`Aktif: ${sel.activeCount}`}
                        />
                      )}
                      {cancelledPct > 0 && (
                        <div
                          style={{ width: `${cancelledPct}%` }}
                          className="bg-amber-400 transition-all"
                          title={`İptal: ${sel.cancelledCount}`}
                        />
                      )}
                      {noShowPct > 0 && (
                        <div
                          style={{ width: `${noShowPct}%` }}
                          className="bg-rose-500 transition-all"
                          title={`Gelmedi: ${sel.noShowCount}`}
                        />
                      )}
                    </div>
                  )}

                  {/* 4 Durum Kutusu */}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/10 p-3">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Tamamlanan
                      </span>
                      <p className="mt-1 text-xl font-black text-stone-900 dark:text-[#fdf8f5]">
                        {sel.completedCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-sky-500/25 bg-sky-50/60 dark:bg-sky-500/10 p-3">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-sky-800 dark:text-sky-300">
                        <Clock className="h-3.5 w-3.5" />
                        Aktif / Yaklaşan
                      </span>
                      <p className="mt-1 text-xl font-black text-stone-900 dark:text-[#fdf8f5]">
                        {sel.activeCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-amber-500/25 bg-amber-50/60 dark:bg-amber-500/10 p-3">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                        <XCircle className="h-3.5 w-3.5" />
                        İptal Edilen
                      </span>
                      <p className="mt-1 text-xl font-black text-stone-900 dark:text-[#fdf8f5]">
                        {sel.cancelledCount}
                      </p>
                    </div>
                    <div className="rounded-xl border border-rose-500/25 bg-rose-50/60 dark:bg-rose-500/10 p-3">
                      <span className="flex items-center gap-1 text-[11px] font-bold text-rose-800 dark:text-rose-300">
                        <Ban className="h-3.5 w-3.5" />
                        Gelmedi
                      </span>
                      <p className="mt-1 text-xl font-black text-stone-900 dark:text-[#fdf8f5]">
                        {sel.noShowCount}
                      </p>
                    </div>
                  </div>

                  {/* Kanal & Ortalama Özet Şeridi */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200/80 dark:border-white/10 bg-stone-50 dark:bg-[#101012] px-3 py-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-bold text-stone-700 dark:text-stone-300">
                        Online:{" "}
                        <strong className="font-black text-emerald-700 dark:text-emerald-400">
                          {revenueAnalytics.onlineCount}
                        </strong>
                      </span>
                      <span className="font-bold text-stone-700 dark:text-stone-300">
                        Manuel / Telefon:{" "}
                        <strong className="font-black text-amber-800 dark:text-[#dfc39e]">
                          {revenueAnalytics.phoneCount}
                        </strong>
                      </span>
                    </div>
                    <span className="font-bold text-stone-600 dark:text-stone-400">
                      Kayıtlı Müşteri:{" "}
                      <strong className="font-black text-stone-900 dark:text-[#fdf8f5]">
                        {customerCount}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* 4. Personel & Koltuk Bazlı Ciro ve Hakediş Takibi */}
                <div className="rounded-2xl border border-stone-200 dark:border-[#dfc39e]/35 bg-white dark:bg-[#141416] p-4 sm:p-5 shadow-sm">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-stone-200 dark:border-white/10 pb-3">
                    <div>
                      <h3 className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        <Users className="h-4 w-4 text-amber-700 dark:text-[#dfc39e]" />
                        <span>
                          Personel Ciro & Hakediş ({periodLabels[revenuePeriod]})
                        </span>
                      </h3>
                      <p className="mt-0.5 text-[11px] font-medium text-stone-600 dark:text-stone-400">
                        Ustaların seçili dönemdeki cirosu, randevu sayısı ve prim hakediş dağılımı
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOtherSubTab("barbers")}
                      className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-xl border border-amber-400 dark:border-[#dfc39e]/40 bg-amber-100 dark:bg-[#dfc39e]/15 px-3 py-1.5 text-[11px] font-black text-amber-900 dark:text-[#f3e8dc] transition hover:bg-amber-200 dark:hover:bg-[#dfc39e]/25 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Ustaları Yönet</span>
                    </button>
                  </div>

                  {/* Personel Detay Kartları */}
                  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {revenueAnalytics.staffBreakdown.map((item) => (
                      <div
                        key={item.barber.id}
                        className="rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2 border-b border-stone-200 dark:border-white/5 pb-2.5">
                          <div className="min-w-0">
                            <span className="block truncate text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                              {item.barber.name}
                            </span>
                            <span className="text-[11px] font-bold text-amber-800 dark:text-[#dfc39e]">
                              {item.barber.chairName || item.barber.role}
                            </span>
                          </div>
                          <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-100/80 dark:bg-[#dfc39e]/15 px-2 py-0.5 text-[10px] font-black text-amber-900 dark:text-[#dfc39e]">
                            %{item.commissionRate} Prim
                          </span>
                        </div>

                        {/* Seçili Dönem Ana Satırı */}
                        <div className="mt-2.5 flex items-baseline justify-between gap-2">
                          <div>
                            <span className="block text-[10px] font-bold text-stone-500 dark:text-stone-400">
                              {periodLabels[revenuePeriod]} Cirosu
                            </span>
                            <p className="text-lg font-black text-emerald-700 dark:text-emerald-400">
                              {item.periodRevenue.toLocaleString("tr-TR")} ₺
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="block text-xs font-black text-stone-800 dark:text-stone-200">
                              {item.periodCompletedCount} tamamlanan
                            </span>
                            {item.periodActiveCount > 0 && (
                              <span className="text-[10px] font-bold text-sky-700 dark:text-sky-400">
                                +{item.periodActiveCount} aktif randevu
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Ciro Payı Çubuğu */}
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] font-bold text-stone-500 dark:text-stone-400">
                            <span>Salon Ciro Payı</span>
                            <span>%{item.sharePercent}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-white/10">
                            <div
                              style={{ width: `${item.sharePercent}%` }}
                              className="h-full rounded-full bg-emerald-500 transition-all"
                            />
                          </div>
                        </div>

                        {/* Prim / Hakediş Satırı */}
                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-stone-200/80 dark:border-white/5 bg-white dark:bg-black/30 px-2.5 py-1.5 text-[11px]">
                          <span className="font-bold text-stone-600 dark:text-stone-400">
                            Usta Hakedişi:{" "}
                            <strong className="font-black text-amber-800 dark:text-[#dfc39e]">
                              {item.periodCommission.toLocaleString("tr-TR")} ₺
                            </strong>
                          </span>
                          {item.commissionRate < 100 && (
                            <span className="font-bold text-stone-600 dark:text-stone-400">
                              Salon:{" "}
                              <strong className="font-black text-stone-900 dark:text-[#fdf8f5]">
                                {item.periodShopShare.toLocaleString("tr-TR")} ₺
                              </strong>
                            </span>
                          )}
                        </div>

                        {/* Bugün / Bu Ay / Toplam Mini Özet */}
                        <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
                          <div className="rounded-lg border border-emerald-500/20 bg-emerald-50/70 dark:bg-emerald-500/5 px-1.5 py-1.5">
                            <span className="block text-[9px] font-bold text-emerald-800 dark:text-emerald-400">
                              Bugün
                            </span>
                            <p className="text-xs font-black text-stone-900 dark:text-[#fdf8f5]">
                              {item.todayRevenue.toLocaleString("tr-TR")} ₺
                            </p>
                            <span className="text-[9px] text-stone-500 dark:text-stone-400">
                              {item.todayCount} rnd
                            </span>
                          </div>
                          <div className="rounded-lg border border-amber-500/20 bg-amber-50/70 dark:bg-amber-500/5 px-1.5 py-1.5">
                            <span className="block text-[9px] font-bold text-amber-800 dark:text-amber-300">
                              Bu Ay
                            </span>
                            <p className="text-xs font-black text-stone-900 dark:text-[#fdf8f5]">
                              {item.monthRevenue.toLocaleString("tr-TR")} ₺
                            </p>
                            <span className="text-[9px] text-stone-500 dark:text-stone-400">
                              {item.monthCount} rnd
                            </span>
                          </div>
                          <div className="rounded-lg border border-stone-200 dark:border-white/10 bg-white dark:bg-white/5 px-1.5 py-1.5">
                            <span className="block text-[9px] font-bold text-stone-600 dark:text-stone-400">
                              Toplam
                            </span>
                            <p className="text-xs font-black text-stone-900 dark:text-[#fdf8f5]">
                              {item.totalRevenue.toLocaleString("tr-TR")} ₺
                            </p>
                            <span className="text-[9px] text-stone-500 dark:text-stone-400">
                              {item.totalCount} rnd
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. En Çok Tercih Edilen Hizmetler */}
                {revenueAnalytics.topServices.length > 0 && (
                  <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 sm:p-5 shadow-sm">
                    <h3 className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                      <Scissors className="h-4 w-4 text-amber-700 dark:text-[#dfc39e]" />
                      <span>
                        En Çok Tercih Edilen Hizmetler ({periodLabels[revenuePeriod]})
                      </span>
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {revenueAnalytics.topServices.map((svc, idx) => {
                        const pct = Math.round(
                          (svc.count / topServiceMaxCount) * 100
                        );
                        return (
                          <div key={svc.name} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="truncate font-bold text-stone-800 dark:text-[#fdf8f5]">
                                {idx + 1}. {svc.name}
                              </span>
                              <span className="shrink-0 font-black text-stone-700 dark:text-stone-300">
                                {svc.count} işlem{" "}
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  ({svc.revenue.toLocaleString("tr-TR")} ₺)
                                </span>
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-stone-100 dark:bg-white/10">
                              <div
                                style={{ width: `${pct}%` }}
                                className="h-full rounded-full bg-gradient-to-r from-[#c88a53] to-emerald-500"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 6. Koruma & Yedek İstatistikleri */}
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl border border-amber-400/50 dark:border-[#dfc39e]/40 bg-amber-50/70 dark:bg-[#141416] p-3">
                    <span className="block text-[11px] font-bold text-amber-900 dark:text-[#f3e8dc]">
                      Kurtarılan Gelir
                    </span>
                    <p className="mt-1 text-base sm:text-lg font-black text-amber-800 dark:text-[#dfc39e]">
                      {stats.savedRevenue.toLocaleString("tr-TR")} ₺
                    </p>
                  </div>
                  <div className="rounded-2xl border border-sky-500/30 bg-sky-50/70 dark:bg-[#141416] p-3">
                    <span className="block text-[11px] font-bold text-sky-800 dark:text-sky-300">
                      Yedek Doluluk
                    </span>
                    <p className="mt-1 text-base sm:text-lg font-black text-stone-900 dark:text-[#fdf8f5]">
                      {stats.waitlistFilled} Koltuk
                    </p>
                  </div>
                  <div className="rounded-2xl border border-rose-500/30 bg-rose-50/70 dark:bg-[#141416] p-3">
                    <span className="block text-[11px] font-bold text-rose-800 dark:text-rose-300">
                      No-Show Kalkanı
                    </span>
                    <p className="mt-1 text-base sm:text-lg font-black text-stone-900 dark:text-[#fdf8f5]">
                      {stats.preventedNoShows} Koruma
                    </p>
                  </div>
                </div>

                {/* Yedek Liste */}
                {waitlist.length > 0 && (
                  <div className="rounded-2xl border border-amber-500/30 bg-white dark:bg-[#141416] p-4">
                    <h3 className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                      Yedek Liste ({waitlist.length})
                    </h3>
                    <div className="mt-3 space-y-2">
                      {waitlist.map((wl) => (
                        <div
                          key={wl.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-stone-900 dark:text-[#fdf8f5]">
                              {wl.customerName} ({wl.requestedTime})
                            </p>
                            <p className="font-medium text-stone-600 dark:text-stone-400">
                              {wl.servicesSummary} • {wl.customerPhone}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              notifyWaitlistCustomer(wl.id);
                              triggerToast(
                                "Yedek Müşteri Çağrıldı",
                                `${wl.customerName} bilgilendirildi.`,
                                "whatsapp"
                              );
                            }}
                            className="rounded-lg bg-emerald-100 dark:bg-emerald-500/20 px-3 py-1.5 font-bold text-emerald-800 dark:text-emerald-300"
                          >
                            {wl.notified ? "Bildirildi ✓" : "Çağır"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              );
            })()}

            {/* 3A-2: KARA LİSTE (AYRI SEKME) */}
            {otherSubTab === "blacklist" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOtherSubTab("hub")}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#141416] px-3 py-1.5 text-xs font-extrabold text-[#0F172A] dark:text-[#fdf8f5] hover:opacity-90 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Diğer Menüsüne Dön</span>
                  </button>
                  <span className="text-xs font-extrabold text-rose-600 dark:text-rose-400">
                    Ortak Kara Liste ({globalBlacklist.length})
                  </span>
                </div>

                <div className="rounded-2xl border border-rose-500/35 bg-white dark:bg-[#141416] p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-base font-black text-stone-900 dark:text-[#fdf8f5]">
                      <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400" />
                      <span>Ortak Kara Liste ({globalBlacklist.length})</span>
                    </h3>
                    <span className="text-xs font-bold text-rose-800 dark:text-rose-300">
                      Kapora Koruması
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-stone-600 dark:text-stone-400">
                    Randevusuna gelmeyen müşterileri buradan kara listeye
                    alabilir veya affedebilirsiniz.
                  </p>

                  {activeAppointments.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-stone-200 dark:border-white/10 pt-3">
                      <span className="block text-xs font-bold text-stone-800 dark:text-[#f3e8dc]">
                        Aktif Randevulardan Gelmeyen Varsa İşaretleyin:
                      </span>
                      {activeAppointments
                        .filter((a) => !a.isBlockedSlot)
                        .map((apt) => {
                          const hasPhone = hasValidCustomerPhone(apt.customerPhone);
                          const isBlacklisted = hasPhone && isPhoneBlacklisted(apt.customerPhone);
                          return (
                            <div
                              key={apt.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] px-3 py-2 text-xs"
                            >
                              <span className="font-bold text-stone-900 dark:text-[#fdf8f5]">
                                {apt.time} • {apt.customerName}
                                {hasPhone ? (
                                  <span className="ml-1 text-stone-500 dark:text-stone-400 font-mono">
                                    ({apt.customerPhone})
                                  </span>
                                ) : (
                                  <span className="ml-1.5 text-[11px] font-medium text-stone-400 dark:text-stone-500">
                                    📵 Numara Girilmedi (Kapı Müşterisi)
                                  </span>
                                )}
                              </span>
                              {isBlacklisted ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleOpenRemoveBlacklistModal(
                                      apt.customerPhone,
                                      apt.customerName
                                    )
                                  }
                                  className="rounded-lg border border-amber-500/40 bg-amber-100 dark:bg-amber-500/15 px-2.5 py-1 font-bold text-amber-900 dark:text-amber-300 cursor-pointer"
                                >
                                  Kara Listeden Çıkar
                                </button>
                              ) : hasPhone ? (
                                <button
                                  type="button"
                                  onClick={() => handleOpenNoShowModal(apt)}
                                  className="rounded-lg border border-rose-500/40 bg-rose-100 dark:bg-rose-500/15 px-2.5 py-1 font-bold text-rose-900 dark:text-rose-300 cursor-pointer"
                                >
                                  Kara Listeye Al
                                </button>
                              ) : (
                                <span className="text-[11px] font-bold text-stone-400 dark:text-stone-500">
                                  Numara Yok
                                </span>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                  <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
                    {globalBlacklist.length === 0 ? (
                      <div className="rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-6 text-center text-xs font-semibold text-stone-500 dark:text-stone-400">
                        Kara listede kayıtlı müşteri bulunmuyor.
                      </div>
                    ) : (
                      globalBlacklist.map((entry, idx) => (
                        <div
                          key={`${entry.phone}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-300 dark:border-rose-500/25 bg-rose-50 dark:bg-rose-950/15 p-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-stone-900 dark:text-[#fdf8f5]">
                              {entry.name} ({entry.phone})
                            </p>
                            <p className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                              {entry.missedDate} • {entry.requiredDeposit} TL
                              Kapora Şartı
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleOpenRemoveBlacklistModal(
                                entry.phone,
                                entry.name
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-100 dark:bg-amber-500/15 px-2.5 py-1.5 font-bold text-amber-900 dark:text-amber-300 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Çıkar</span>
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 3B: USTALAR & KOLTUKLAR */}
            {otherSubTab === "barbers" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateBarber}
                  className="rounded-2xl border border-stone-200 dark:border-[#dfc39e]/40 bg-white dark:bg-[#141416] p-4 space-y-2.5"
                >
                  <h3 className="mb-1 flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                    <UserPlus className="h-4 w-4 text-amber-700 dark:text-[#dfc39e]" />
                    <span>Yeni Usta / Koltuk Ekle</span>
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      required
                      value={newBarberName}
                      onChange={(e) => setNewBarberName(e.target.value)}
                      placeholder="Usta Adı (Örn: Usta Ali)"
                      className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-[#fdf8f5]"
                    />
                    <input
                      type="text"
                      required
                      value={newBarberChair}
                      onChange={(e) => setNewBarberChair(e.target.value)}
                      placeholder="Koltuk Adı (Örn: Koltuk #4)"
                      className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-[#fdf8f5]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 items-start">
                    <div className="sm:col-span-2">
                      <input
                        type="tel"
                        value={newBarberPhone}
                        onChange={(e) => setNewBarberPhone(e.target.value)}
                        placeholder="Usta WhatsApp Numarası (Opsiyonel - Örn: 0532 123 45 67)"
                        className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-[#fdf8f5]"
                      />
                      <p className="mt-1 text-[11px] font-medium text-stone-600 dark:text-stone-400">
                        Boş bırakılırsa dükkanın ana numarası kullanılır
                      </p>
                    </div>
                    <button
                      type="submit"
                      className="w-full rounded-xl bg-[#dfc39e] py-2.5 text-sm font-black text-[#1a110b] cursor-pointer"
                    >
                      + Usta Ekle
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {barbers.map((barber) => {
                    const isEditing = editingBarberId === barber.id;
                    return (
                      <div
                        key={barber.id}
                        className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4"
                      >
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div>
                                <label className="text-[11px] font-bold text-stone-700 dark:text-stone-400 block mb-1">Usta / Personel Adı</label>
                                <input
                                  type="text"
                                  value={editBarberName}
                                  onChange={(e) =>
                                    setEditBarberName(e.target.value)
                                  }
                                  className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-stone-900 dark:text-[#fdf8f5]"
                                />
                              </div>
                              <div>
                                <label className="text-[11px] font-bold text-stone-700 dark:text-stone-400 block mb-1">Koltuk Adı</label>
                                <input
                                  type="text"
                                  value={editBarberChair}
                                  onChange={(e) =>
                                    setEditBarberChair(e.target.value)
                                  }
                                  className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-stone-900 dark:text-[#f3e8dc]"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="text-[11px] font-bold text-stone-700 dark:text-stone-400 block mb-1">
                                Usta WhatsApp Numarası (Opsiyonel)
                              </label>
                              <input
                                type="tel"
                                value={editBarberPhone}
                                onChange={(e) =>
                                  setEditBarberPhone(e.target.value)
                                }
                                placeholder="05XX XXX XX XX (Opsiyonel)"
                                className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-stone-900 dark:text-[#fdf8f5]"
                              />
                              <p className="mt-1 text-[11px] font-medium text-stone-600 dark:text-stone-400">
                                Boş bırakılırsa dükkanın ana numarası kullanılır
                              </p>
                            </div>

                            {!barber.isAnyOption && (
                              <div>
                                <label className="text-[11px] font-bold text-stone-700 dark:text-stone-400 block mb-1">
                                  Usta WhatsApp Instance Adı (Evolution API — Opsiyonel)
                                </label>
                                <input
                                  type="text"
                                  value={editBarberWhatsappInstance}
                                  onChange={(e) =>
                                    setEditBarberWhatsappInstance(e.target.value)
                                  }
                                  placeholder="Boş bırakılırsa dükkanın ana WhatsApp hattı kullanılır"
                                  className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 font-mono text-xs font-bold text-stone-900 dark:text-[#fdf8f5]"
                                />
                                <p className="mt-1 text-[11px] font-medium text-stone-600 dark:text-stone-400">
                                  Özel WhatsApp hattı tanımlanırsa bu ustanın randevu onay ve hatırlatma mesajları doğrudan kendi hattından gider.
                                </p>
                              </div>
                            )}

                            {/* Koltuğa Özel Fiyatlandırma Bölümü */}
                            <div className="rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#0d0d0f] p-3.5 space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1.5 border-b border-stone-200 dark:border-white/10 pb-2.5">
                                <div>
                                  <h4 className="text-xs font-black text-amber-800 dark:text-[#dfc39e] flex items-center gap-1.5">
                                    <Sparkles className="h-3.5 w-3.5 text-amber-700 dark:text-[#dfc39e]" />
                                    <span>Koltuğa Özel Fiyatlandırma (Opsiyonel / Ekstra)</span>
                                  </h4>
                                  <p className="text-[11px] font-medium text-stone-600 dark:text-stone-400 mt-0.5">
                                    Varsayılan olarak her koltukta standart salon fiyatları geçerlidir. İsterseniz bu koltuk için özel fiyat tanımlayabilirsiniz.
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const resetMap: Record<string, string> = {};
                                    services.forEach((s) => {
                                      resetMap[s.id] = Number(s.price) > 0 ? String(s.price) : "";
                                    });
                                    setEditBarberPrices(resetMap);
                                  }}
                                  className="self-start sm:self-auto text-[10px] font-bold text-stone-600 dark:text-stone-400 hover:text-amber-800 dark:hover:text-[#dfc39e] underline transition cursor-pointer"
                                >
                                  Tümünü Standarta Eşitle
                                </button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {services.map((srv) => {
                                  const rawVal = editBarberPrices[srv.id];
                                  const stdStr = Number(srv.price) > 0 ? String(srv.price) : "";
                                  const currentVal = rawVal !== undefined ? rawVal : stdStr;
                                  const numVal = Number(currentVal);
                                  const stdNum = Number(srv.price) > 0 ? Number(srv.price) : 0;
                                  const isCustom = !Number.isNaN(numVal) && numVal > 0 && numVal !== stdNum && currentVal.trim() !== "";

                                  return (
                                    <div
                                      key={srv.id}
                                      className={`flex items-center justify-between p-2.5 rounded-xl border transition ${
                                        isCustom
                                          ? "border-amber-500/50 bg-amber-50 dark:bg-gradient-to-r dark:from-amber-950/30 dark:to-[#191512]"
                                          : "border-stone-200 dark:border-white/5 bg-white dark:bg-[#141416]"
                                      }`}
                                    >
                                      <div className="min-w-0 pr-2">
                                        <span className="text-xs font-black text-stone-900 dark:text-[#fdf8f5] block truncate">
                                          {srv.name}
                                        </span>
                                        <div className="flex items-center gap-1.5 mt-0.5">
                                          {Number(srv.price) > 0 ? (
                                            <span className="text-[10px] font-medium text-stone-600 dark:text-stone-400">
                                              Standart: <strong className="text-stone-800 dark:text-stone-300 font-mono">{srv.price} TL</strong>
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-medium text-stone-500 dark:text-stone-400">
                                              Opsiyonel fiyat
                                            </span>
                                          )}
                                          {isCustom && (
                                            <span className="text-[9px] font-black text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.2 rounded border border-amber-400 dark:border-amber-500/30">
                                              Özel Fiyat
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0">
                                        <input
                                          type="number"
                                          min="0"
                                          value={currentVal}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            setEditBarberPrices((prev) => ({
                                              ...prev,
                                              [srv.id]: val,
                                            }));
                                          }}
                                          className={`w-20 rounded-lg border px-2 py-1 text-right text-xs font-mono font-black focus:outline-none transition ${
                                            isCustom
                                              ? "border-amber-500 bg-white dark:bg-black/60 text-amber-900 dark:text-amber-300"
                                              : "border-stone-300 dark:border-white/15 bg-white dark:bg-black/40 text-stone-900 dark:text-stone-200 focus:border-[#dfc39e]"
                                          }`}
                                          placeholder={Number(srv.price) > 0 ? String(srv.price) : "Opsiyonel"}
                                        />
                                        <span className="text-xs font-bold text-stone-600 dark:text-stone-400">TL</span>
                                        {isCustom && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditBarberPrices((prev) => ({
                                                ...prev,
                                                [srv.id]: Number(srv.price) > 0 ? String(srv.price) : "",
                                              }));
                                            }}
                                            className="ml-1 text-[10px] font-bold text-stone-700 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white px-1.5 py-1 rounded bg-stone-100 dark:bg-white/5 hover:bg-stone-200 dark:hover:bg-white/10 cursor-pointer"
                                            title="Standart fiyata dön"
                                          >
                                            Sıfırla
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => setEditingBarberId(null)}
                                className="rounded-xl border border-stone-300 dark:border-white/15 px-3.5 py-2 text-xs font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/5 transition cursor-pointer"
                              >
                                İptal
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveBarber(barber)}
                                className="rounded-xl bg-[#dfc39e] hover:bg-[#ebd5b8] px-5 py-2 text-xs font-black text-[#1a110b] shadow-md transition active:scale-95 cursor-pointer"
                              >
                                Kaydet
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                                  {barber.name}
                                </p>
                                <p className="text-xs font-bold text-amber-800 dark:text-[#dfc39e]">
                                  {barber.chairName}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                  {barber.customPrices && Object.keys(barber.customPrices).length > 0 ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-100 dark:bg-amber-500/15 px-2 py-0.5 text-[10px] font-black text-amber-900 dark:text-amber-300">
                                      <Sparkles className="h-2.5 w-2.5" />
                                      <span>Koltuğa Özel Fiyat ({Object.keys(barber.customPrices).length} Hizmet)</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-stone-700 dark:text-stone-400">
                                      ✓ Standart Salon Fiyatı Geçerli
                                    </span>
                                  )}
                                  {barber.phone && barber.phone.trim() !== "" ? (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/40 bg-emerald-100 dark:bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-900 dark:text-emerald-300">
                                      <span>📱 Usta Tel: {barber.phone}</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-stone-700 dark:text-stone-400">
                                      📱 Dükkan Ana Numarası
                                    </span>
                                  )}
                                  {!barber.isAnyOption && (
                                    barber.whatsappInstance && barber.whatsappInstance.trim() !== "" ? (
                                      <span className="inline-flex items-center gap-1 rounded-md border border-teal-500/40 bg-teal-100 dark:bg-teal-500/15 px-2 py-0.5 font-mono text-[10px] font-black text-teal-900 dark:text-teal-300">
                                        <span>💬 Özel Hat: {barber.whatsappInstance}</span>
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-md border border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-stone-600 dark:text-stone-400">
                                        💬 Dükkan Ana WhatsApp Hattı
                                      </span>
                                    )
                                  )}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                {!barber.isAnyOption && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedBarberWaId((prev) =>
                                        prev === barber.id ? null : barber.id
                                      )
                                    }
                                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                                      barber.whatsappInstance?.trim()
                                        ? "border-emerald-500/50 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-300 hover:bg-emerald-200 dark:hover:bg-emerald-500/30"
                                        : "border-teal-500/40 bg-teal-50 dark:bg-teal-500/15 text-teal-800 dark:text-teal-200 hover:bg-teal-100 dark:hover:bg-teal-500/25"
                                    }`}
                                  >
                                    <MessageCircle className="h-3.5 w-3.5" />
                                    <span>
                                      {expandedBarberWaId === barber.id
                                        ? "Kapat"
                                        : barber.whatsappInstance?.trim()
                                        ? "WhatsApp Hattı"
                                        : "WhatsApp Bağla"}
                                    </span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => startEditBarber(barber)}
                                  className="rounded-xl border border-stone-300 dark:border-white/15 bg-stone-100 dark:bg-[#101012] px-3 py-1.5 text-xs font-bold text-stone-800 dark:text-stone-200 cursor-pointer"
                                >
                                  <Edit3 className="inline h-3.5 w-3.5 mr-1" />
                                  Düzenle
                                </button>
                                {!barber.isAnyOption && (
                                  <button
                                    type="button"
                                    onClick={() => deleteBarber(barber.id)}
                                    className="rounded-xl border border-rose-500/30 bg-rose-100 dark:bg-rose-500/15 p-2 text-rose-700 dark:text-rose-300 cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {!barber.isAnyOption && expandedBarberWaId === barber.id && (
                              <BarberWhatsAppConnectPanel
                                shopSlug={currentShop.slug}
                                shopDefaultInstance={
                                  currentShop.whatsappInstanceName ||
                                  currentShop.shopSettings?.whatsappInstanceName
                                }
                                barber={barber}
                                authHeaders={{
                                  "x-shop-admin-pin": currentShop.adminPin || "1234",
                                }}
                                variant="admin"
                                onInstanceSaved={(nextInst) => {
                                  updateBarber(barber.id, {
                                    whatsappInstance: nextInst,
                                  });
                                }}
                                onNotify={(title, msg, type) =>
                                  triggerToast(title, msg, type)
                                }
                              />
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3C: HİZMETLER & FİYATLAR */}
            {otherSubTab === "services" && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateService}
                  className="rounded-2xl border border-stone-200 dark:border-[#dfc39e]/40 bg-white dark:bg-[#141416] p-4"
                >
                  <h3 className="mb-3 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                    + Yeni Hizmet Ekle
                  </h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                    <input
                      type="text"
                      required
                      value={newServiceName}
                      onChange={(e) => setNewServiceName(e.target.value)}
                      placeholder="Hizmet Adı"
                      className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-[#fdf8f5] sm:col-span-2"
                    />
                    <input
                      type="number"
                      min="0"
                      value={newServicePrice}
                      onChange={(e) => setNewServicePrice(e.target.value)}
                      placeholder="Fiyat (Opsiyonel)"
                      className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-sm font-semibold text-stone-900 dark:text-[#fdf8f5]"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-[#dfc39e] py-2.5 text-sm font-black text-[#1a110b]"
                    >
                      + Hizmet Ekle
                    </button>
                  </div>
                </form>

                <div className="space-y-2.5">
                  {services.map((srv) => {
                    const isEditing = editingServiceId === srv.id;
                    return (
                      <div
                        key={srv.id}
                        className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4"
                      >
                        {isEditing ? (
                          <div className="space-y-3">
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <input
                                type="text"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-stone-900 dark:text-[#fdf8f5]"
                              />
                              <input
                                type="number"
                                min="0"
                                value={editPrice}
                                onChange={(e) => setEditPrice(e.target.value)}
                                placeholder="Fiyat (Opsiyonel)"
                                className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-amber-900 dark:text-[#f3e8dc]"
                              />
                              <input
                                type="number"
                                value={editDuration}
                                onChange={(e) =>
                                  setEditDuration(Number(e.target.value))
                                }
                                className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2 text-sm font-bold text-sky-900 dark:text-sky-300"
                              />
                            </div>
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingServiceId(null)}
                                className="rounded-xl border border-stone-300 dark:border-white/15 px-3 py-1.5 text-xs font-bold text-stone-700 dark:text-stone-300"
                              >
                                İptal
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveService(srv.id)}
                                className="rounded-xl bg-[#dfc39e] px-4 py-1.5 text-xs font-black text-[#1a110b]"
                              >
                                Kaydet
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                                {srv.name}
                              </p>
                              <p className="text-xs font-bold text-amber-800 dark:text-[#dfc39e]">
                                {typeof srv.price === "number" && srv.price > 0
                                  ? `${srv.price} TL • `
                                  : ""}
                                {srv.duration} dk
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => startEditService(srv)}
                                className="rounded-xl border border-stone-300 dark:border-white/15 bg-stone-100 dark:bg-[#101012] px-3 py-1.5 text-xs font-bold text-stone-800 dark:text-stone-200"
                              >
                                Düzenle
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteService(srv.id)}
                                className="rounded-xl border border-rose-500/30 bg-rose-100 dark:bg-rose-500/15 p-2 text-rose-700 dark:text-rose-300"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3D: SAATLER, TATİL GÜNLERİ VE KAPORA */}
            {otherSubTab === "schedule" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                    <Clock className="h-4 w-4 text-amber-700 dark:text-[#dfc39e]" />
                    <span>Açılış & Kapanış Saatleri</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-400">
                        Açılış
                      </label>
                      <select
                        value={openTimeInput}
                        onChange={(e) => {
                          setOpenTimeInput(e.target.value);
                          setScheduleSavedSuccess(false);
                        }}
                        className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2.5 text-sm font-bold text-stone-900 dark:text-[#fdf8f5]"
                      >
                        {Array.from({ length: 48 }, (_, i) => {
                          const h = String(Math.floor(i / 2)).padStart(2, "0");
                          const m = i % 2 === 0 ? "00" : "30";
                          return `${h}:${m}`;
                        }).map((t) => (
                          <option key={t} value={t}>
                            {t === "09:00" ? `${t} (Varsayılan)` : t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-stone-400">
                        Kapanış
                      </label>
                      <select
                        value={closeTimeInput}
                        onChange={(e) => {
                          setCloseTimeInput(e.target.value);
                          setScheduleSavedSuccess(false);
                        }}
                        className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3 py-2.5 text-sm font-bold text-stone-900 dark:text-[#fdf8f5]"
                      >
                        {Array.from({ length: 49 }, (_, i) => {
                          const h = String(Math.floor(i / 2)).padStart(2, "0");
                          const m = i % 2 === 0 ? "00" : "30";
                          return `${h}:${m}`;
                        }).map((t) => (
                          <option key={t} value={t}>
                            {t === "21:00" ? `${t} (Varsayılan)` : t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 shadow-sm">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="space-y-0.5">
                      <span className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        <Coffee className="h-4 w-4 text-amber-600 dark:text-[#dfc39e]" />
                        Öğle Molası ({shopSettings.breakStart || "12:30"} - {shopSettings.breakEnd || "13:30"})
                      </span>
                      <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
                        {isBreakActiveToday
                          ? "Öğle molası devrede; bu saatler randevuya kapalı."
                          : "Öğle molası kapalı; saatler randevuya açık."}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isTogglingBreak}
                      onClick={handleToggleBreakSecure}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black transition active:scale-95 cursor-pointer shadow-sm ${
                        isTogglingBreak
                          ? "cursor-wait opacity-60 bg-stone-200 dark:bg-white/10 text-stone-500 dark:text-stone-400"
                          : isBreakActiveToday
                          ? "bg-amber-500 hover:bg-amber-600 text-stone-950 font-black shadow-amber-500/20"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                      }`}
                    >
                      {isTogglingBreak
                        ? "⏳ İşleniyor..."
                        : isBreakActiveToday
                        ? "▶️ Öğle Molasını Aç (Saatleri Aktif Et)"
                        : `⏸️ Öğle Molasını Kapat (${shopSettings.breakStart || "12:30"} - ${shopSettings.breakEnd || "13:30"})`}
                    </button>
                  </div>
                </div>

                {/* 💾 SAAT AYARLARINI KAYDET BUTONU */}
                <div className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-amber-500/30 dark:border-[#dfc39e]/30 bg-amber-50/50 dark:bg-[#141416] px-4 py-3 shadow-sm">
                  {scheduleSavedSuccess && (
                    <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-2 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                      Kaydedildi ✓
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={isSavingSchedule}
                    onClick={handleSaveScheduleSettings}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-5 py-2.5 text-xs font-extrabold text-[#1a110b] shadow-lg shadow-[#dfc39e]/25 transition hover:brightness-110 active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Save className="h-4 w-4" />
                    <span>
                      {isSavingSchedule ? "Kaydediliyor..." : "Saatleri Kaydet"}
                    </span>
                  </button>
                </div>

                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4">
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                    <CalendarOff className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                    <span>Haftalık Tatil Günleri</span>
                  </h3>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-7">
                    {WEEKDAYS_TR.map((day) => {
                      const isClosed = shopSettings.closedDays.includes(
                        day.dayOfWeek
                      );
                      return (
                        <button
                          key={day.dayOfWeek}
                          type="button"
                          onClick={() => toggleClosedDay(day.dayOfWeek)}
                          className={`rounded-xl border py-2.5 text-xs font-black ${
                            isClosed
                              ? "border-rose-500 bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300"
                              : "border-emerald-500/40 bg-emerald-100 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                          }`}
                        >
                          {day.short}: {isClosed ? "KAPALI" : "AÇIK"}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4">
                  <h3 className="mb-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                    Kara Liste Ön Kapora Tutarı (TL)
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {[100, 150, 200, 300].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() =>
                          updateCurrentShopDepositPolicy(
                            currentShop.depositPolicy,
                            amt
                          )
                        }
                        className={`rounded-xl border px-4 py-2 text-xs font-black ${
                          currentShop.depositAmount === amt
                            ? "border-amber-600 dark:border-[#f3e8dc] bg-[#dfc39e] text-[#1a110b]"
                            : "border-stone-300 dark:border-white/15 bg-stone-100 dark:bg-[#101012] text-stone-800 dark:text-[#f3e8dc]"
                        }`}
                      >
                        {amt} TL
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3E: WHATSAPP & OTO-CEVAP AYARLARI */}
            {otherSubTab === "whatsapp" && (
              <div className="space-y-4">
                {/* 💬 WHATSAPP OTOMASYONU DURUMU & MESAJ ŞABLONLARI (DOĞRUDAN DÜZENLENEBİLİR TEXTAREA) */}
                <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-4 shadow-sm space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-stone-200 dark:border-white/10 pb-3">
                    <div className="space-y-0.5">
                      <span className="flex items-center gap-2 text-sm font-black text-stone-900 dark:text-[#fdf8f5]">
                        <span>
                          {Boolean(
                            currentShop.whatsappEnabled === true &&
                              (currentShop.whatsappInstanceName ||
                                currentShop.shopSettings?.whatsappInstanceName)
                          )
                            ? "WhatsApp Otomasyonu: Aktif ✅"
                            : "WhatsApp Otomasyonu: Kapalı (Aktif etmek için destekle iletişime geçin)"}
                        </span>
                      </span>
                      <p className="text-xs font-medium text-stone-600 dark:text-stone-400">
                        Onay ve hatırlatma mesaj şablonlarını aşağıdan doğrudan düzenleyip kaydedebilirsiniz.
                      </p>
                    </div>
                    <select
                      value={reminderMinutesInput}
                      onChange={(e) => {
                        setReminderMinutesInput(Number(e.target.value));
                        setScheduleSavedSuccess(false);
                        setReminderSavedSuccess(false);
                      }}
                      className="rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-xs font-black text-stone-900 dark:text-[#fdf8f5]"
                    >
                      {REMINDER_MINUTE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* İlk Randevu Onay Mesajı Şablonu Textarea */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-confirm-template-schedule"
                        className="block text-xs font-extrabold text-stone-900 dark:text-[#fdf8f5]"
                      >
                        ✉️ İlk Randevu Onay Mesajı Şablonu
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmationTemplateDraft(
                            DEFAULT_BOOKING_CONFIRMATION_TEMPLATE
                          );
                          setReminderSavedSuccess(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-[#dfc39e] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Varsayılanı Yükle
                      </button>
                    </div>
                    <textarea
                      id="admin-confirm-template-schedule"
                      rows={4}
                      value={confirmationTemplateDraft}
                      onChange={(e) => {
                        setConfirmationTemplateDraft(e.target.value);
                        setReminderSavedSuccess(false);
                        setScheduleSavedSuccess(false);
                      }}
                      placeholder={DEFAULT_BOOKING_CONFIRMATION_TEMPLATE}
                      style={{ userSelect: "text", WebkitUserSelect: "text" }}
                      className="relative z-20 pointer-events-auto select-text cursor-text w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-xs font-semibold text-stone-900 dark:text-[#fdf8f5] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <p className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Değişkenler: <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{musteri}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{dukkan}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{tarih}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{saat}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{berber}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{hizmetler}"}</code>
                    </p>
                  </div>

                  {/* Hatırlatma Mesajı Şablonu Textarea */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="admin-reminder-template-schedule"
                        className="block text-xs font-extrabold text-stone-900 dark:text-[#fdf8f5]"
                      >
                        📝 Hatırlatma Mesajı Şablonu
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setReminderTemplateDraft(DEFAULT_REMINDER_TEMPLATE);
                          setReminderSavedSuccess(false);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-[#dfc39e] hover:underline cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Varsayılanı Yükle
                      </button>
                    </div>
                    <textarea
                      id="admin-reminder-template-schedule"
                      rows={3}
                      value={reminderTemplateDraft}
                      onChange={(e) => {
                        setReminderTemplateDraft(e.target.value);
                        setReminderSavedSuccess(false);
                        setScheduleSavedSuccess(false);
                      }}
                      placeholder={DEFAULT_REMINDER_TEMPLATE}
                      style={{ userSelect: "text", WebkitUserSelect: "text" }}
                      className="relative z-20 pointer-events-auto select-text cursor-text w-full rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#101012] px-3.5 py-2.5 text-xs font-semibold text-stone-900 dark:text-[#fdf8f5] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:border-emerald-500 focus:outline-none"
                    />
                    <p className="text-[11px] font-medium text-stone-600 dark:text-stone-400">
                      Değişkenler: <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{musteri}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{dukkan}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{saat}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{berber}"}</code>,{" "}
                      <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{dakika}"}</code>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                    {reminderSavedSuccess && (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                        Kaydedildi ✓
                      </span>
                    )}
                    <button
                      type="button"
                      disabled={isSavingReminder}
                      onClick={() => handleSaveMessageSettings()}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      <span>
                        {isSavingReminder
                          ? "Kaydediliyor..."
                          : "Mesaj Ayarlarını Kaydet"}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 🤖 ANAHTAR KELİME OTO-CEVAP BOTU (EVOLUTION API WEBHOOK) */}
                <div className="rounded-2xl border border-emerald-500/35 bg-white dark:bg-[#141416] p-4 sm:p-5 space-y-4 shadow-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-stone-900 dark:text-[#fdf8f5]">
                          🤖 Anahtar Kelime Oto-Cevap Botu
                        </h3>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                            autoReplyEnabledDraft
                              ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                              : "bg-stone-200 dark:bg-white/10 text-stone-600 dark:text-stone-400"
                          }`}
                        >
                          {autoReplyEnabledDraft ? "Aktif" : "Kapalı"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-stone-600 dark:text-stone-400">
                        WhatsApp&apos;tan belirli anahtar kelimeleri yazan müşterilere sadece bu dükkanın online randevu linki otomatik gönderilir.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoReplyEnabledDraft}
                      onClick={() => {
                        setAutoReplyEnabledDraft((v) => !v);
                        setAutoReplySavedSuccess(false);
                      }}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        autoReplyEnabledDraft
                          ? "bg-emerald-500"
                          : "bg-stone-300 dark:bg-stone-700"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          autoReplyEnabledDraft ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="mb-1 block text-xs font-extrabold text-stone-800 dark:text-[#e6ccb2]">
                        Tetikleyici Anahtar Kelimeler (Virgülle Ayırın)
                      </label>
                      <input
                        type="text"
                        value={autoReplyKeywordsDraft}
                        onChange={(e) => {
                          setAutoReplyKeywordsDraft(e.target.value);
                          setAutoReplySavedSuccess(false);
                        }}
                        placeholder="Örn: Samet&Berber, samet berber, randevu"
                        className="h-10 w-full rounded-xl border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-[#101012] px-3.5 text-xs sm:text-sm font-semibold text-stone-900 dark:text-[#fdf8f5] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:border-emerald-500 focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                        Büyük/küçük harf ve Türkçe karakter duyarsızdır. Müşteri mesajının içinde herhangi biri geçerse bot yanıtlar.
                      </p>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-extrabold text-stone-800 dark:text-[#e6ccb2]">
                        Otomatik Yanıt Mesajı
                      </label>
                      <textarea
                        rows={3}
                        value={autoReplyMessageDraft}
                        onChange={(e) => {
                          setAutoReplyMessageDraft(e.target.value);
                          setAutoReplySavedSuccess(false);
                        }}
                        placeholder={DEFAULT_AUTO_REPLY_MESSAGE}
                        className="w-full rounded-xl border border-stone-300 dark:border-white/15 bg-stone-50 dark:bg-[#101012] px-3.5 py-2.5 text-xs font-semibold text-stone-900 dark:text-[#fdf8f5] placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:border-emerald-500 focus:outline-none"
                      />
                      <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400">
                        <code className="font-bold text-emerald-700 dark:text-emerald-300">{"{link}"}</code> yerine otomatik olarak{" "}
                        <code className="font-mono font-bold text-stone-700 dark:text-[#dfc39e]">
                          {getShopBookingUrl(currentShop.slug)}
                        </code>{" "}
                        yazılır.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-3">
                        <div>
                          <div className="text-xs font-extrabold text-stone-800 dark:text-[#e6ccb2]">
                            Aynı Numaraya Bekleme Süresi (Saat)
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Spam ve ban koruması için aynı kişiye bu süre boyunca en fazla belirlenen sayıda yanıt gider.
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={168}
                            value={autoReplyCooldownHoursDraft}
                            onChange={(e) => {
                              setAutoReplyCooldownHoursDraft(
                                Math.max(1, Number(e.target.value) || DEFAULT_AUTO_REPLY_COOLDOWN_HOURS)
                              );
                              setAutoReplySavedSuccess(false);
                            }}
                            className="h-9 w-20 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#181411] px-2.5 text-center text-sm font-black text-stone-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                          />
                          <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
                            saat
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-col justify-between gap-3 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-3">
                        <div>
                          <div className="text-xs font-extrabold text-stone-800 dark:text-[#e6ccb2]">
                            Süre İçinde Maksimum Yanıt
                          </div>
                          <p className="text-[11px] text-stone-500 dark:text-stone-400">
                            Bekleme süresi içinde aynı numaraya gönderilecek maksimum oto-cevap sayısı (1-20).
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={autoReplyMaxCountDraft}
                            onChange={(e) => {
                              setAutoReplyMaxCountDraft(
                                Math.max(1, Math.min(20, Number(e.target.value) || DEFAULT_AUTO_REPLY_MAX_COUNT))
                              );
                              setAutoReplySavedSuccess(false);
                            }}
                            className="h-9 w-20 rounded-xl border border-stone-300 dark:border-white/15 bg-white dark:bg-[#181411] px-2.5 text-center text-sm font-black text-stone-900 dark:text-white focus:border-emerald-500 focus:outline-none"
                          />
                          <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
                            yanıt
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                      {autoReplySavedSuccess && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
                          Kaydedildi ✓
                        </span>
                      )}
                      <button
                        type="button"
                        disabled={isSavingAutoReply}
                        onClick={handleSaveAutoReplySettings}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-extrabold text-white shadow-md shadow-emerald-600/20 transition active:scale-95 disabled:opacity-60 cursor-pointer"
                      >
                        <Save className="h-4 w-4" />
                        <span>
                          {isSavingAutoReply
                            ? "Kaydediliyor..."
                            : "Oto-Cevap Ayarlarını Kaydet"}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* En Altta Sade PWA Yükleme Barı */}
        <PwaInstallBanner mode="admin" />

        {/* ===================================================================== */}
        {/* SABİT ALT NAVİGASYON BARI (LIGHT & VIP DARK MODE — 3 SADE SEKME)     */}
        {/* ===================================================================== */}
        <nav
          aria-label="Berber Alt Menü"
          style={
            isDark
              ? {
                  backgroundColor: "rgba(14,11,9,0.96)",
                  borderColor: "rgba(223,195,158,0.28)",
                }
              : {
                  backgroundColor: "rgba(255,255,255,0.96)",
                  borderColor: "#E2E8F0",
                }
          }
          className="admin-light-keep fixed inset-x-0 bottom-0 z-40 border-t px-2 pt-1.5 pb-[calc(0.45rem+env(safe-area-inset-bottom))] backdrop-blur-md shadow-[0_-4px_16px_rgba(15,23,42,0.06)]"
        >
          <div className="mx-auto grid max-w-xl grid-cols-3 gap-2">
            {/* 1. 📅 Takvim (Personel Yatay) */}
            <button
              type="button"
              onClick={() => {
                if (adminDayMode === "all") {
                  setAdminDayMode("today");
                }
                setCalendarViewType("horizontal");
                setBottomTab("calendar");
              }}
              style={
                bottomTab === "calendar"
                  ? isDark
                    ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                    : { backgroundColor: "#ECFDF5", color: "#059669" }
                  : {
                      backgroundColor: "transparent",
                      color: isDark ? "#a8a29e" : "#64748B",
                    }
              }
              className="admin-light-keep flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-extrabold transition cursor-pointer"
            >
              <CalendarIcon className="h-4 w-4" />
              <span className="truncate text-[11px]">Takvim</span>
            </button>

            {/* 2. ➕ Hızlı Ekle */}
            <button
              type="button"
              onClick={() =>
                openQuickCreateModal({ mode: "registered", allowBlockTab: true })
              }
              style={{
                backgroundColor: isDark
                  ? "rgba(16,185,129,0.16)"
                  : "#ECFDF5",
                color: isDark ? "#34d399" : "#16A34A",
              }}
              className="admin-light-keep flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-extrabold transition cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.6]" />
              <span className="truncate text-[11px]">Hızlı Ekle</span>
            </button>

            {/* 3. ⚙️ Diğer (Randevular + Ciro + Müşteriler + Ayarlar) */}
            <button
              type="button"
              onClick={() => {
                setOtherSubTab("hub");
                setBottomTab("other");
              }}
              style={
                bottomTab === "other" || bottomTab === "appointments"
                  ? isDark
                    ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                    : { backgroundColor: "#ECFDF5", color: "#059669" }
                  : {
                      backgroundColor: "transparent",
                      color: isDark ? "#a8a29e" : "#64748B",
                    }
              }
              className="admin-light-keep flex flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-xs font-extrabold transition cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span className="truncate text-[11px]">Diğer</span>
            </button>
          </div>
        </nav>

        {/* MODAL 1: KARA LİSTEYE ALMA ONAY MODALI */}
        <AnimatePresence>
          {noShowConfirmModal.isOpen && noShowConfirmModal.appointment && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                onClick={() =>
                  setNoShowConfirmModal({
                    isOpen: false,
                    appointment: null,
                    depositAmount: 100,
                  })
                }
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#1c1613] p-6 shadow-2xl"
              >
                <h3 className="text-base font-extrabold text-[#fdf8f5]">
                  Kara Listeye Ekle: {noShowConfirmModal.appointment.customerName}
                </h3>
                <p className="mt-1 text-xs text-stone-300">
                  Tekrar randevu alırken istenecek ön kapora tutarı (TL):
                </p>
                <input
                  type="number"
                  min="0"
                  step="50"
                  value={noShowConfirmModal.depositAmount}
                  onChange={(e) =>
                    setNoShowConfirmModal((prev) => ({
                      ...prev,
                      depositAmount: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="mt-3 w-full rounded-xl border border-white/20 bg-[#131316] px-3.5 py-2.5 text-sm font-bold text-[#fdf8f5]"
                />
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setNoShowConfirmModal({
                        isOpen: false,
                        appointment: null,
                        depositAmount: 100,
                      })
                    }
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-stone-300"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmNoShow}
                    className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    Kara Listeye Ekle
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL 2: KARA LİSTEDEN ÇIKARMA MODALI */}
        <AnimatePresence>
          {removeBlacklistModal.isOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                onClick={() =>
                  setRemoveBlacklistModal({
                    isOpen: false,
                    phone: "",
                    customerName: "",
                  })
                }
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative w-full max-w-md rounded-2xl border border-amber-500/40 bg-[#1c1613] p-6 shadow-2xl"
              >
                <h3 className="text-base font-extrabold text-[#fdf8f5]">
                  Kara Listeden Çıkar
                </h3>
                <p className="mt-2 text-xs text-stone-300">
                  <strong>{removeBlacklistModal.customerName}</strong> (
                  {removeBlacklistModal.phone}) adlı müşteriyi kara listeden
                  çıkarmak istediğinize emin misiniz?
                </p>
                <div className="mt-5 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setRemoveBlacklistModal({
                        isOpen: false,
                        phone: "",
                        customerName: "",
                      })
                    }
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-stone-300"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmRemoveBlacklist}
                    className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-[#131316]"
                  >
                    Evet, Çıkar
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* MODAL 3: ⛔ SAAT KAPAT / MOLA EKLE MODALI */}
        <AnimatePresence>
          {blockModal.isOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <div
                onClick={() => setBlockModal((prev) => ({ ...prev, isOpen: false }))}
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="relative w-full max-w-md rounded-2xl border border-amber-500/50 bg-[#1c1613] p-5 sm:p-6 shadow-2xl space-y-4"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40">
                      <Lock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-black text-[#fdf8f5]">
                        ⛔ Saat Kapat / Mola Ekle
                      </h3>
                      <p className="text-[11px] text-stone-400">
                        Bu saat müşteri ekranında dolu görünür, ciroya para olarak eklenmez.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBlockModal((prev) => ({ ...prev, isOpen: false }))}
                    className="rounded-lg p-1.5 text-stone-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="space-y-3">
                  {/* Usta / Koltuk Seçimi */}
                  <div>
                    <label className="block text-xs font-bold text-[#f3e8dc]">
                      Usta / Koltuk
                    </label>
                    <select
                      value={blockModal.barberId}
                      onChange={(e) =>
                        setBlockModal((prev) => ({ ...prev, barberId: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#131316] px-3.5 py-2.5 text-xs font-bold text-[#fdf8f5]"
                    >
                      {realBarbers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.chairName || b.role})
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Tarih Seçimi */}
                  <div>
                    <label className="block text-xs font-bold text-[#f3e8dc]">
                      Tarih
                    </label>
                    <select
                      value={blockModal.dayId}
                      onChange={(e) =>
                        setBlockModal((prev) => ({ ...prev, dayId: e.target.value }))
                      }
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#131316] px-3.5 py-2.5 text-xs font-bold text-[#fdf8f5]"
                    >
                      {liveDays.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.fullDate || d.chipLabel}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Saat Aralığı */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-[#f3e8dc]">
                        Başlangıç Saati
                      </label>
                      <input
                        type="time"
                        value={blockModal.startTime}
                        onChange={(e) =>
                          setBlockModal((prev) => ({ ...prev, startTime: e.target.value }))
                        }
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#131316] px-3.5 py-2 text-xs font-black text-[#fdf8f5]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#f3e8dc]">
                        Bitiş Saati
                      </label>
                      <input
                        type="time"
                        value={blockModal.endTime}
                        onChange={(e) =>
                          setBlockModal((prev) => ({ ...prev, endTime: e.target.value }))
                        }
                        className="mt-1 w-full rounded-xl border border-white/15 bg-[#131316] px-3.5 py-2 text-xs font-black text-[#fdf8f5]"
                      />
                    </div>
                  </div>

                  {/* Kapatma Nedeni */}
                  <div>
                    <label className="block text-xs font-bold text-[#f3e8dc]">
                      Kapatma Nedeni / Mola Türü
                    </label>
                    <input
                      type="text"
                      value={blockModal.reason}
                      onChange={(e) =>
                        setBlockModal((prev) => ({ ...prev, reason: e.target.value }))
                      }
                      placeholder="Örn: Yemek Molası"
                      className="mt-1 w-full rounded-xl border border-white/15 bg-[#131316] px-3.5 py-2 text-xs font-bold text-[#fdf8f5]"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {["🍽️ Yemek Molası", "☕ Dinlenme", "💼 Özel İş", "🧹 Temizlik / Bakım"].map(
                        (tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              setBlockModal((prev) => ({ ...prev, reason: tag }))
                            }
                            className={`rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                              blockModal.reason === tag
                                ? "border-amber-400 bg-amber-400/20 text-amber-200"
                                : "border-white/10 bg-white/5 text-stone-400 hover:text-white"
                            }`}
                          >
                            {tag}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setBlockModal((prev) => ({ ...prev, isOpen: false }))}
                    className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold text-stone-300 hover:bg-white/5"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmBlockTime}
                    className="rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-5 py-2.5 text-xs font-black text-[#1a110b] shadow-md shadow-amber-500/20 hover:brightness-110 active:scale-95"
                  >
                    ⛔ Saati Kapat / Molayı Başlat
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* SÜRÜKLE - BIRAK SAAT & USTA DEĞİŞİKLİĞİ ONAY MODALI                   */}
          {/* ===================================================================== */}
          {dragConfirmModal.isOpen && dragConfirmModal.appointment && (() => {
            const modalApt = dragConfirmModal.appointment;
            const targetBarber = dragConfirmModal.targetBarberId
              ? realBarbers.find((b) => b.id === dragConfirmModal.targetBarberId)
              : undefined;
            const isBarberChanged = Boolean(
              targetBarber && targetBarber.id !== modalApt.barberId
            );
            const isTimeChanged = modalApt.time !== dragConfirmModal.targetTime;

            return (
            <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="w-full max-w-md rounded-2xl border border-white/20 bg-[#161619] p-5 shadow-2xl text-[#fdf8f5]"
              >
                <div className="flex items-center gap-3 mb-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
                    {isBarberChanged ? (
                      <Scissors className="h-6 w-6 stroke-[2.3]" />
                    ) : (
                      <Clock className="h-6 w-6 stroke-[2.5]" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-base font-black text-[#fdf8f5]">
                      {isBarberChanged && isTimeChanged
                        ? "💈 Usta & Saat Değişikliği Onayı"
                        : isBarberChanged
                        ? "💈 Usta Değişikliği Onayı"
                        : "🔄 Saat Değişikliği Onayı"}
                    </h3>
                    <p className="text-xs text-stone-400 font-medium">
                      {isBarberChanged
                        ? "Randevuyu başka bir ustaya aktarmak üzeresiniz"
                        : "Randevu saatini taşımak üzeresiniz"}
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0d0d0f] p-4 space-y-2.5 mb-5">
                  <div className="flex items-center justify-between text-xs font-bold text-stone-300">
                    <span>Müşteri:</span>
                    <span className="text-sm font-black text-[#fdf8f5]">
                      {modalApt.customerName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs font-bold text-stone-300">
                    <span>İşlem:</span>
                    <span className="text-xs font-extrabold text-[#dfc39e]">
                      {modalApt.services?.map((s) => s.name).join(", ") || "Hizmet"} ({modalApt.totalDuration || 30} dk)
                    </span>
                  </div>

                  {isBarberChanged && targetBarber && (
                    <div className="mt-2 flex items-center justify-center gap-3 rounded-xl bg-amber-500/10 p-3 text-center border border-amber-500/30">
                      <div className="text-center min-w-0">
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Eski Usta</span>
                        <span className="text-xs sm:text-sm font-black text-rose-300 line-through truncate block">
                          {(modalApt.barberName || "Personel").replace(/\s*\(.*?\)/, "")}
                        </span>
                      </div>
                      <span className="text-amber-400 text-lg font-black">➔</span>
                      <div className="text-center min-w-0">
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Yeni Usta</span>
                        <span className="text-sm sm:text-base font-black text-amber-300 truncate block">
                          {targetBarber.name.replace(/\s*\(.*?\)/, "")}
                        </span>
                      </div>
                    </div>
                  )}

                  {isTimeChanged && (
                    <div className="mt-2 flex items-center justify-center gap-3 rounded-xl bg-white/5 p-3 text-center border border-white/10">
                      <div className="text-center">
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Eski Saat</span>
                        <span className="text-sm font-black text-rose-300 line-through">
                          {modalApt.time}
                        </span>
                      </div>
                      <span className="text-emerald-400 text-lg font-black">➔</span>
                      <div className="text-center">
                        <span className="block text-[10px] font-bold text-stone-400 uppercase">Yeni Saat</span>
                        <span className="text-base font-black text-emerald-400">
                          {dragConfirmModal.targetTime}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <p className="text-xs text-stone-400 text-center mb-5">
                  &quot;{modalApt.customerName}&quot; adlı müşterinin randevusu{" "}
                  {isBarberChanged && targetBarber ? (
                    <>
                      <strong className="text-white font-bold">
                        {(modalApt.barberName || "Personel").replace(/\s*\(.*?\)/, "")}
                      </strong>{" "}
                      ustadan ➔{" "}
                      <strong className="text-amber-300 font-bold">
                        {targetBarber.name.replace(/\s*\(.*?\)/, "")}
                      </strong>{" "}
                      ustaya
                      {isTimeChanged ? (
                        <>
                          {" "}ve{" "}
                          <strong className="text-emerald-300 font-bold">
                            {dragConfirmModal.targetTime}
                          </strong>{" "}
                          saatine
                        </>
                      ) : (
                        <> (Saat {modalApt.time})</>
                      )}{" "}
                      aktarılacaktır. Emin misiniz?
                    </>
                  ) : (
                    <>
                      <strong className="text-white font-bold">{modalApt.time}</strong> saatinden{" "}
                      ➔ <strong className="text-emerald-300 font-bold">{dragConfirmModal.targetTime}</strong> saatine taşınacaktır. Emin misiniz?
                    </>
                  )}
                </p>

                <div className="flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDragConfirmModal({ isOpen: false, appointment: null, targetTime: "" })
                    }
                    className="flex-1 rounded-xl border border-white/15 px-4 py-3 text-xs font-bold text-stone-300 hover:bg-white/5 transition"
                  >
                    İptal
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDragReschedule}
                    className="flex-1 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 px-4 py-3 text-xs font-black text-[#06150f] shadow-lg shadow-emerald-500/25 transition hover:brightness-110 active:scale-95"
                  >
                    {isBarberChanged ? "Evet, Aktar" : "Evet, Taşı"}
                  </button>
                </div>
              </motion.div>
            </div>
            );
          })()}

          {/* ===================================================================== */}
          {/* HIZLI QR KOD (KAREKOD) MODALI                                         */}
          {/* ===================================================================== */}
          {isQuickQrModalOpen && (
            <div
              onClick={() => setIsQuickQrModalOpen(false)}
              className="fixed inset-0 z-[150] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-md overflow-y-auto"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.92, y: 10 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-sm max-h-[92vh] overflow-y-auto my-auto rounded-3xl border-2 border-emerald-400/40 bg-[#141416] p-5 sm:p-6 shadow-2xl text-center text-[#fdf8f5]"
              >
                {/* Kapat Butonu - Geniş, Yüksek Kontrastlı, Her Ekranda Kesinlikle Erişilebilir */}
                <button
                  type="button"
                  onClick={() => setIsQuickQrModalOpen(false)}
                  aria-label="Pencereyi Kapat"
                  className="absolute right-3.5 top-3.5 z-30 flex h-10 w-10 items-center justify-center rounded-full bg-stone-800/95 border-2 border-white/30 text-white hover:bg-rose-500 hover:border-rose-500 shadow-xl transition-all active:scale-90 cursor-pointer"
                  title="Kapat"
                >
                  <X className="h-5 w-5 stroke-[2.5]" />
                </button>

                <div className="mx-auto mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  <QrCode className="h-5 w-5 stroke-[2.5]" />
                </div>

                <h3 className="text-base sm:text-lg font-black tracking-tight text-[#fdf8f5] pr-6 pl-2">
                  📱 Hızlı Müşteri QR Kodu
                </h3>
                <p className="mt-0.5 text-xs text-stone-400">
                  Müşteriniz kamerasını okutarak anında randevu oluşturabilir
                </p>

                {/* Büyük Net Karekod */}
                <div className="my-4 flex justify-center">
                  <div className="rounded-2xl border-4 border-white bg-white p-2.5 shadow-xl">
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=10&ecc=H&color=000000&bgcolor=ffffff&data=${encodeURIComponent(
                        getShopBookingUrl(currentShop.slug)
                      )}`}
                      alt="Berber Randevu QR Kodu"
                      className="h-48 w-48 sm:h-52 sm:w-52 object-contain select-none"
                    />
                  </div>
                </div>

                <div className="mb-3.5 rounded-xl border border-white/10 bg-[#0d0d0f] p-3 text-left">
                  <div className="text-[11px] font-bold text-stone-400">Salon Adı:</div>
                  <div className="text-sm font-black text-emerald-400 truncate">
                    {currentShop.name}
                  </div>
                  <div className="mt-1 text-[11px] font-bold text-stone-400">Randevu Linki:</div>
                  <div className="text-xs font-mono text-stone-300 truncate">
                    {getShopBookingUrl(currentShop.slug)}
                  </div>
                </div>

                <div className="space-y-2">
                  {/* Karekodu İndir Butonu */}
                  <a
                    href={`https://api.qrserver.com/v1/create-qr-code/?size=1000x1000&margin=20&ecc=H&format=png&data=${encodeURIComponent(
                      getShopBookingUrl(currentShop.slug)
                    )}`}
                    download={`${currentShop.slug}-randevu-qr.png`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 py-2.5 text-xs font-black text-[#06150f] shadow-lg shadow-emerald-500/25 transition hover:brightness-110 active:scale-98"
                  >
                    <Download className="h-4 w-4 stroke-[2.5]" />
                    <span>⬇️ Karekodu İndir (PNG)</span>
                  </a>

                  {/* Linki Kopyala Butonu */}
                  <button
                    type="button"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        navigator.clipboard.writeText(getShopBookingUrl(currentShop.slug));
                      }
                      setCopiedQuickQrLink(true);
                      triggerToast("Link Kopyalandı!", "Müşteri randevu bağlantısı panoya alındı.", "success");
                      setTimeout(() => setCopiedQuickQrLink(false), 2000);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-stone-200 hover:bg-white/10 transition"
                  >
                    {copiedQuickQrLink ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-400" />
                        <span className="text-emerald-300 font-black">Kopyalandı!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>📋 Linki Kopyala</span>
                      </>
                    )}
                  </button>

                  {/* Şık Afiş Aç */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsQuickQrModalOpen(false);
                      setIsQrModalOpen(true);
                    }}
                    className="w-full text-center text-xs font-bold text-[#dfc39e] hover:underline pt-0.5"
                  >
                    🖨️ Masaüstü / Kapı Afiş Şablonunu Aç
                  </button>

                  {/* Net Kapat Butonu */}
                  <button
                    type="button"
                    onClick={() => setIsQuickQrModalOpen(false)}
                    className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 py-2.5 text-xs font-black text-stone-200 transition active:scale-98 cursor-pointer mt-1"
                  >
                    <X className="h-4 w-4" />
                    <span>Pencereyi Kapat</span>
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* MOBİL VE DOKUNMATİK SAAT DEĞİŞTİRME SEÇİCİ MODALI                     */}
          {/* ===================================================================== */}
          {mobileRescheduleApt && (
            <div
              onClick={() => setMobileRescheduleApt(null)}
              className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm overflow-y-auto"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md max-h-[92vh] overflow-y-auto my-auto rounded-2xl border border-white/20 bg-[#161619] p-5 shadow-2xl text-[#fdf8f5]"
              >
                <div className="flex items-center justify-between pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-400">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-black text-[#fdf8f5]">
                        Yeni Saat Seçin
                      </h3>
                      <p className="text-[11px] text-stone-400">
                        {mobileRescheduleApt.customerName} ({mobileRescheduleApt.time})
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMobileRescheduleApt(null)}
                    className="rounded-lg p-1.5 text-stone-400 hover:bg-white/10"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="py-4">
                  <p className="text-xs font-bold text-stone-300 mb-3">
                    Taşımak istediğiniz boş saat dilimine dokunun:
                  </p>

                  {(() => {
                    const aptStartM = timeToMinutes(mobileRescheduleApt.time);
                    const availableRescheduleSlots = timelineSlots.filter((slotTime) => {
                      const slotM = timeToMinutes(slotTime);
                      // 30 dakikalık dilimin bitiş saatini (slotM + 30) baz al
                      if (isTimelineToday && slotM + 30 <= nowMinutes) {
                        return false;
                      }
                      return slotM >= aptStartM;
                    });

                    if (availableRescheduleSlots.length === 0) {
                      return (
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-center my-2">
                          <p className="text-xs font-bold text-amber-300">
                            Bu randevudan sonra bu gün için taşınabilecek başka bir saat dilimi bulunmuyor.
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className="grid grid-cols-4 gap-2 max-h-60 overflow-y-auto pr-1">
                        {availableRescheduleSlots.map((slotTime) => {
                          const isCurrent = slotTime === mobileRescheduleApt.time;
                          const duration = Number(mobileRescheduleApt.totalDuration) || 30;
                          const slotCount = Math.ceil(duration / 30);
                          const targetStartM = timeToMinutes(slotTime);
                          const targetEndM = targetStartM + duration;
                          const targetBlockedEndM = targetStartM + slotCount * 30;
                          const closeM = shopSettings?.closeTime
                            ? timeToMinutes(shopSettings.closeTime)
                            : 21 * 60;
                          const exceedsCloseTime = targetEndM > closeM;

                          const isOccupied =
                            exceedsCloseTime ||
                            timelineAppointments.some((a) => {
                            if (a.id === mobileRescheduleApt.id) return false;
                            if (
                              mobileRescheduleApt.barberId !== "any" &&
                              a.barberId !== "any" &&
                              a.barberId !== mobileRescheduleApt.barberId
                            ) {
                              return false;
                            }
                            const aStartM = timeToMinutes(a.time);
                            const aDur = Number(a.totalDuration) || 30;
                            const aSlotCount = Math.ceil(aDur / 30);
                            const aEndM = Math.max(
                              timeToMinutes(a.endTime || minutesToTime(aStartM + aDur)),
                              aStartM + aSlotCount * 30
                            );
                            return targetStartM < aEndM && targetBlockedEndM > aStartM;
                          });

                          return (
                            <button
                              key={slotTime}
                              type="button"
                              disabled={isOccupied || isCurrent}
                              onClick={() => {
                                const targetTime = slotTime;
                                const aptToMove = mobileRescheduleApt;
                                setMobileRescheduleApt(null);
                                setDragConfirmModal({
                                  isOpen: true,
                                  appointment: aptToMove,
                                  targetTime,
                                });
                              }}
                              className={`rounded-xl py-2.5 text-center text-xs font-black transition ${
                                isCurrent
                                  ? "border border-amber-500/50 bg-amber-500/10 text-amber-300 cursor-default"
                                  : isOccupied
                                  ? "border border-white/5 bg-white/5 text-stone-600 cursor-not-allowed opacity-40"
                                  : "border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400 hover:bg-emerald-500/20 active:scale-95"
                              }`}
                            >
                              {slotTime}
                              {isCurrent && <span className="block text-[9px] font-normal">Şu Anki</span>}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex justify-end pt-3 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => setMobileRescheduleApt(null)}
                    className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/5"
                  >
                    Vazgeç
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {/* ===================================================================== */}
          {/* 📅 TAKVİM RANDEVU HIZLI İŞLEM MENÜSÜ (BOTTOM SHEET / MODAL)          */}
          {/* ===================================================================== */}
          {activeDetailApt && (
            <div
              onClick={() => setSelectedDetailApt(null)}
              className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                onClick={(e) => e.stopPropagation()}
                className="relative w-full max-w-md max-h-[92vh] overflow-y-auto my-auto rounded-3xl border border-stone-200 dark:border-white/20 bg-white dark:bg-gradient-to-b dark:from-[#18181c] dark:to-[#121214] p-5 sm:p-6 shadow-2xl text-stone-900 dark:text-[#fdf8f5]"
              >
                {/* Kapat Butonu */}
                <button
                  type="button"
                  onClick={() => setSelectedDetailApt(null)}
                  aria-label="Kapat"
                  className="absolute right-3.5 top-3.5 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 hover:bg-stone-200 dark:bg-stone-800/90 border border-stone-200 dark:border-white/25 text-stone-700 dark:text-white hover:bg-rose-500 hover:text-white dark:hover:bg-rose-500 shadow-xl transition-all active:scale-90 cursor-pointer"
                  title="Kapat"
                >
                  <X className="h-5 w-5 stroke-[2.5]" />
                </button>

                {/* Başlık Alanı */}
                <div className="flex items-center gap-3 pr-8 pb-3 border-b border-stone-200 dark:border-white/10">
                  <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-600 dark:text-[#dfc39e] border border-amber-500/30 shrink-0">
                    <CalendarIcon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-[#dfc39e] block">
                      ⚡ HIZLI İŞLEM MENÜSÜ
                    </span>
                    <h3 className="text-base font-black text-stone-900 dark:text-[#fdf8f5] truncate">
                      {activeDetailApt.customerName}
                    </h3>
                  </div>
                </div>

                {/* Randevu Özet Kartı */}
                <div className="mt-4 rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#101012] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-stone-900 dark:text-[#fdf8f5]">
                          ⏰ {activeDetailApt.time} - {activeDetailApt.endTime || minutesToTime(timeToMinutes(activeDetailApt.time) + (Number(activeDetailApt.totalDuration) || 30))}
                        </span>
                        <span className="text-[11px] text-stone-500 dark:text-stone-400">
                          ({activeDetailApt.totalDuration || 30} Dk)
                        </span>
                      </div>
                      <div className="text-xs text-stone-600 dark:text-stone-300 font-medium mt-0.5 truncate">
                        ✂️ {activeDetailApt.services.map((s) => s.name).join(" + ") || "Hizmet"}
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 rounded-md border border-sky-400/50 dark:border-sky-500/40 bg-sky-100 dark:bg-sky-500/15 px-2 py-0.5 text-[10px] font-black text-sky-900 dark:text-sky-200">
                          💈 {activeDetailApt.barberName || activeDetailApt.chairLabel}
                        </span>
                        {activeDetailApt.chairLabel &&
                          activeDetailApt.chairLabel !== activeDetailApt.barberName && (
                            <span className="text-[10px] opacity-80">
                              ({activeDetailApt.chairLabel})
                            </span>
                          )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      {Number(activeDetailApt.totalPrice) > 0 ? (
                        <span className="text-lg font-black text-amber-600 dark:text-[#dfc39e] block">
                          {activeDetailApt.totalPrice} ₺
                        </span>
                      ) : null}
                      {activeDetailApt.status === "completed" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-black">
                          Geldi ✅
                        </span>
                      ) : activeDetailApt.status === "pending" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 px-2 py-0.5 text-[10px] font-black animate-pulse">
                          ⏳ Onay Bekliyor
                        </span>
                      ) : activeDetailApt.status === "cancelled" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/40 px-2 py-0.5 text-[10px] font-black">
                          İptal
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 px-2 py-0.5 text-[10px] font-black">
                          ✅ Onaylı
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Telefon Numarası */}
                  <div className="flex items-center justify-between pt-2 border-t border-stone-200 dark:border-white/5 text-xs">
                    <span className="font-bold text-stone-500 dark:text-stone-400">Telefon:</span>
                    {hasValidCustomerPhone(activeDetailApt.customerPhone) ? (
                      <span className="font-mono font-black text-stone-900 dark:text-[#dfc39e] tracking-wider">
                        {formatPhoneDisplay(activeDetailApt.customerPhone)}
                      </span>
                    ) : (
                      <span className="text-xs font-semibold text-stone-400 dark:text-stone-500">
                        📵 Numara Girilmedi (Kapı Müşterisi)
                      </span>
                    )}
                  </div>

                  {activeDetailApt.canComeEarly && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-amber-400/15 border border-amber-400/30 px-2.5 py-1 text-xs font-black text-amber-800 dark:text-amber-300">
                      <Zap className="h-3.5 w-3.5 fill-current" />
                      <span>⚡ Erken Saat Boşalırsa Gelebilir</span>
                    </div>
                  )}

                  {/* Hızlı Usta Değiştir / Pasla */}
                  {realBarbers.length > 1 && !activeDetailApt.isBlockedSlot && (
                    <div className="pt-2 border-t border-stone-200 dark:border-white/5 space-y-1.5">
                      <span className="block text-[11px] font-extrabold text-stone-500 dark:text-stone-400">
                        💈 Usta Değiştir / Pasla:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {realBarbers.map((b) => {
                          const isCurrent = activeDetailApt.barberId === b.id;
                          return (
                            <button
                              key={b.id}
                              type="button"
                              onClick={() => {
                                if (isCurrent) return;
                                updateAppointmentBarber(
                                  activeDetailApt.id,
                                  b.id,
                                  b.name,
                                  b.chairName
                                );
                                triggerToast(
                                  "Usta Güncellendi 💈",
                                  `${activeDetailApt.customerName} randevusu ${b.name} ustaya aktarıldı.`,
                                  "success"
                                );
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-black transition active:scale-95 cursor-pointer ${
                                isCurrent
                                  ? "border-amber-500 bg-amber-500/20 text-amber-900 dark:text-amber-200 shadow-sm"
                                  : "border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 text-stone-700 dark:text-stone-300 hover:border-amber-400"
                              }`}
                            >
                              <span>{b.name.replace(/\s*\(.*?\)/, "")}</span>
                              {b.whatsappInstance?.trim() ? (
                                <span
                                  className="h-1.5 w-1.5 rounded-full bg-emerald-400"
                                  title={`Özel WhatsApp: ${b.whatsappInstance}`}
                                />
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {/* ============================================================== */}
                {/* RAHAT BASILAN TAM BOY BÜYÜK HIZLI İŞLEM BUTONLARI              */}
                {/* ============================================================== */}
                {activeDetailApt.isBlockedSlot ? (
                  <div className="mt-4 space-y-2.5">
                    <button
                      type="button"
                      disabled={updatingId === activeDetailApt.id}
                      onClick={() => {
                        const blk = activeDetailApt;
                        void runWithUpdatingLock(blk.id, async () => {
                          const res = await removeAppointmentOrBlock(blk.id);
                          if (!res.ok) {
                            triggerToast(
                              "Saat Kilidi Açılamadı! ⚠️",
                              res.error || "Veritabanı işlemi başarısız oldu.",
                              "error"
                            );
                            return;
                          }
                          triggerToast(
                            "Saat Kilidi Açıldı ✅",
                            `${blk.time} saati tekrar randevuya açıldı.`,
                            "success"
                          );
                          setSelectedDetailApt(null);
                        });
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 hover:bg-emerald-700 py-3.5 px-4 text-sm font-black text-white shadow-sm transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                    >
                      <Unlock className="h-4 w-4 stroke-[2.5]" />
                      <span>
                        {updatingId === activeDetailApt.id
                          ? "Açılıyor..."
                          : "Kilidi Aç (Saati Randevuya Aç)"}
                      </span>
                    </button>
                  </div>
                ) : (
                <div className="mt-4 space-y-2.5">
                  {/* 1. BUTON: MÜŞTERİ GELDİ / BEKLEYENE ÇEVİR / ONAYLA */}
                  {activeDetailApt.status === "completed" ? (
                    <button
                      type="button"
                      disabled={updatingId === activeDetailApt.id}
                      onClick={() => {
                        const target = activeDetailApt;
                        void runWithUpdatingLock(target.id, () => {
                          revertAppointmentToConfirmed(target.id);
                          triggerToast(
                            "Randevu Bekleyene Alındı ↩️",
                            `${target.customerName} tekrar bekleyen listesine alındı.`,
                            "warning"
                          );
                          setSelectedDetailApt(null);
                        });
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-2xl border-2 border-amber-500/50 bg-amber-500/15 hover:bg-amber-500/25 py-3.5 px-4 text-sm font-black text-amber-800 dark:text-amber-200 transition active:scale-[0.98] cursor-pointer shadow-md disabled:opacity-50"
                    >
                      <span className="text-base">↩️</span>
                      <span>Müşteriyi Bekleyene Çevir (Gelmedi)</span>
                    </button>
                  ) : activeDetailApt.status === "pending" ? (
                    <button
                      type="button"
                      disabled={updatingId === activeDetailApt.id}
                      onClick={() => {
                        const target = activeDetailApt;
                        void runWithUpdatingLock(target.id, () => {
                          confirmAppointment(target.id);
                          triggerToast(
                            `${target.customerName} — Onaylandı ✅`,
                            "Randevu onaylandı.",
                            "success"
                          );
                          setSelectedDetailApt(null);
                        });
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 py-3.5 px-4 text-sm font-black text-[#06150f] shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                      <span>{updatingId === activeDetailApt.id ? "Onaylanıyor..." : "✅ Kaporayı Aldım, Onayla"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={updatingId === activeDetailApt.id}
                      onClick={() => {
                        const target = activeDetailApt;
                        void runWithUpdatingLock(target.id, () => {
                          handleComplete(target);
                          triggerToast(
                            "Randevu Tamamlandı ✅",
                            `${target.customerName} geldi ve işlem tamamlandı.`,
                            "success"
                          );
                          setSelectedDetailApt(null);
                        });
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:brightness-110 py-3.5 px-4 text-sm font-black text-[#06150f] shadow-lg shadow-emerald-500/25 transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-5 w-5 stroke-[2.5]" />
                      <span>{updatingId === activeDetailApt.id ? "İşleniyor..." : "✅ Müşteri Geldi (İşlemi Tamamla)"}</span>
                    </button>
                  )}

                  {/* 2. BUTON: SAATİ TAŞI */}
                  <button
                    type="button"
                    disabled={updatingId === activeDetailApt.id}
                    onClick={() => {
                      const aptToMove = activeDetailApt;
                      setSelectedDetailApt(null);
                      setMobileRescheduleApt(aptToMove);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border border-amber-500/50 bg-amber-500/10 hover:bg-amber-500/20 py-3.5 px-4 text-sm font-black text-amber-800 dark:text-amber-300 transition active:scale-[0.98] cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    <Clock className="h-5 w-5 stroke-[2.5]" />
                    <span>🔄 Saati Taşı</span>
                  </button>

                  {/* 3. BUTONLAR: ARA & WHATSAPP (YAN YANA 2 BÜYÜK BUTON) */}
                  {hasValidCustomerPhone(activeDetailApt.customerPhone) ? (
                    <div className="grid grid-cols-2 gap-2.5">
                      <a
                        href={`tel:${activeDetailApt.customerPhone}`}
                        onClick={() => setSelectedDetailApt(null)}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 py-3.5 px-2 text-xs sm:text-sm font-black text-emerald-800 dark:text-emerald-300 shadow-sm transition active:scale-[0.98] truncate"
                      >
                        <PhoneCall className="h-4 w-4 shrink-0 stroke-[2.5]" />
                        <span className="truncate">📞 Hemen Ara</span>
                      </a>

                      <a
                        href={detailAptWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setSelectedDetailApt(null)}
                        className="flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] hover:bg-[#20ba59] py-3.5 px-2 text-xs sm:text-sm font-black text-[#041a0b] shadow-md shadow-[#25D366]/20 transition active:scale-[0.98] truncate"
                      >
                        <MessageCircle className="h-4 w-4 shrink-0 fill-current" />
                        <span className="truncate">💬 WhatsApp</span>
                      </a>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center gap-2 rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-100/70 dark:bg-white/[0.03] py-3 px-3 text-xs font-semibold text-stone-400 dark:text-stone-500 select-none">
                      <span>📵 Numara Girilmedi (Kapı Müşterisi — Arama & WhatsApp kapalı)</span>
                    </div>
                  )}

                  {/* 4. BUTON: RANDEVUYU SİL / İPTAL ET */}
                  <button
                    type="button"
                    disabled={updatingId === activeDetailApt.id}
                    onClick={async () => {
                      const ok = await handleCancelByAdmin(activeDetailApt);
                      if (ok) setSelectedDetailApt(null);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-2xl border border-rose-500/50 bg-rose-500/10 hover:bg-rose-500/20 py-3.5 px-4 text-sm font-black text-rose-700 dark:text-rose-300 transition active:scale-[0.98] cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4 stroke-[2]" />
                    <span>{updatingId === activeDetailApt.id ? "Siliniyor..." : "🗑️ Randevuyu Sil / İptal Et"}</span>
                  </button>
                </div>
                )}
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ➕ KAYITLI / YENİ MÜŞTERİ / BOŞ SAAT RANDEVU OLUŞTURMA MODALI */}
        <AdminQuickCreateModal
          open={quickCreateModal.open}
          initialMode={quickCreateModal.mode}
          initialDateIso={
            quickCreateModal.dateIso || toStrictIsoDate(currentTimelineDayId)
          }
          initialTime={quickCreateModal.time}
          initialBarberId={quickCreateModal.barberId}
          allowBlockTab={quickCreateModal.allowBlockTab}
          todayIso={todayIsoStr}
          nowMinutes={nowMinutes}
          shopSlug={currentShop.slug}
          shopName={currentShop.name}
          shopSettings={shopSettings}
          barbers={quickCreateBarbers}
          services={services}
          appointments={appointments}
          resolveDayMeta={resolveDayMetadata}
          getSlotsForDay={getSlotsForDay}
          onClose={handleCloseQuickCreateModal}
          onCreateAppointment={handleQuickCreateModalAppointment}
          onCreateBlock={handleQuickCreateModalBlock}
        />

        {/* 🔙 ÇIKMAK İÇİN TEKRAR GERİ BASIN UYARISI (2 SANİYE) */}
        <AnimatePresence>
          {exitBackToast && (
            <motion.div
              initial={{ opacity: 0, y: 16, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.95 }}
              transition={{ duration: 0.18 }}
              className="pointer-events-none fixed bottom-20 left-1/2 z-[160] -translate-x-1/2 whitespace-nowrap rounded-full border border-stone-300/80 dark:border-[#dfc39e]/40 bg-stone-900/95 dark:bg-[#181512]/95 px-4 py-2 text-xs font-extrabold text-white dark:text-[#fdf8f5] shadow-2xl backdrop-blur-md"
            >
              Çıkmak için tekrar geri basın
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </AdminPinGate>
  );
}
