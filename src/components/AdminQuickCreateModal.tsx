"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  Check,
  Clock,
  Lock,
  MessageCircle,
  Phone,
  Scissors,
  Search,
  User,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import type {
  Appointment,
  Barber,
  DayMetadata,
  Service,
  ShopSettings,
  TimeSlot,
} from "@/data/mockData";
import {
  parseCloseTimeToMinutes,
  resolveBarberActiveDays,
  resolveBarberServices,
  resolveBarberWorkingHours,
} from "@/data/mockData";
import {
  fetchShopCustomers,
  type CustomerRecord,
} from "@/lib/customers";
import {
  formatPhoneDisplay,
  hasValidCustomerPhone,
  stripInvisiblePhoneChars,
} from "@/lib/whatsapp";

function getServicePriceForBarber(
  service: Service,
  barber?: Barber | null
): number {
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
}

export type QuickCreateMode = "registered" | "new" | "block";

interface AdminQuickCreateModalProps {
  open: boolean;
  initialMode: QuickCreateMode;
  initialDateIso: string;
  initialTime?: string;
  initialBarberId?: string;
  allowBlockTab?: boolean;
  todayIso: string;
  nowMinutes: number;
  shopSlug: string;
  shopName: string;
  shopSettings: ShopSettings;
  barbers: Barber[];
  services: Service[];
  appointments: Appointment[];
  resolveDayMeta: (isoDate: string) => DayMetadata;
  getSlotsForDay: (dayId: string, barberId?: string) => TimeSlot[];
  onClose: () => void;
  onCreateAppointment: (
    payload: Omit<
      Appointment,
      "id" | "appointmentCode" | "verificationCode"
    >,
    options: { sendWhatsApp: boolean; servicesSummary: string }
  ) => void;
  onCreateBlock?: (params: {
    barberId: string;
    dayId: string;
    startTime: string;
    endTime: string;
    reason: string;
  }) => void;
}

function timeToMinutes(t: string): number {
  const [h, m] = (t || "00:00").split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function minutesToTime(totalMin: number): string {
  const safeTotal = Number.isFinite(totalMin)
    ? Math.max(0, Math.round(totalMin))
    : 0;
  const h = Math.floor(safeTotal / 60) % 24;
  const m = safeTotal % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function AdminQuickCreateModal({
  open,
  initialMode,
  initialDateIso,
  initialTime,
  initialBarberId,
  allowBlockTab = false,
  todayIso,
  nowMinutes,
  shopSlug,
  shopSettings,
  barbers,
  services,
  appointments,
  resolveDayMeta,
  getSlotsForDay,
  onClose,
  onCreateAppointment,
  onCreateBlock,
}: AdminQuickCreateModalProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [mode, setMode] = useState<QuickCreateMode>(initialMode);
  const [dateIso, setDateIso] = useState<string>(
    initialDateIso && initialDateIso >= todayIso ? initialDateIso : todayIso
  );
  const [barberId, setBarberId] = useState<string>(
    initialBarberId || barbers[0]?.id || ""
  );
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>(() =>
    services[0] ? [services[0].id] : []
  );
  const [selectedTime, setSelectedTime] = useState<string>(initialTime || "");
  const [customerName, setCustomerName] = useState<string>("");
  const [customerPhone, setCustomerPhone] = useState<string>("");
  const [sendWhatsApp, setSendWhatsApp] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>("");

  // Kayıtlı müşteriler state
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState<boolean>(false);
  const [customerSearch, setCustomerSearch] = useState<string>("");
  const [selectedCustomer, setSelectedCustomer] =
    useState<CustomerRecord | null>(null);

  // Saat kapat / mola state
  const [blockEndTime, setBlockEndTime] = useState<string>("13:00");
  const [blockReason, setBlockReason] = useState<string>("Mola");

  const submitLockRef = useRef(false);
  const wasOpenRef = useRef(false);
  const backdropDownRef = useRef(false);
  const appointmentsRef = useRef(appointments);
  appointmentsRef.current = appointments;

  // Modal YALNIZCA kapalıdan açığa (false -> true) geçtiğinde formu başlat/sıfırla.
  // Modal açıkken arka plan polling, Realtime, nowMinutes veya barbers/services yenilemesi formu ASLA sıfırlamaz.
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    setMode(initialMode);
    const safeDate =
      initialDateIso && initialDateIso >= todayIso ? initialDateIso : todayIso;
    setDateIso(safeDate);
    const defaultBarber =
      (initialBarberId && barbers.some((b) => b.id === initialBarberId)
        ? initialBarberId
        : barbers[0]?.id) || "";
    setBarberId(defaultBarber);
    const targetBarber =
      barbers.find((b) => b.id === defaultBarber) || barbers[0];
    const availSrvs = resolveBarberServices(targetBarber, services);
    setSelectedServiceIds(availSrvs[0] ? [availSrvs[0].id] : []);

    // Eğer başlangıç saati geçmişteyse asla ön-seçim yapma
    const isInitialTimePast =
      safeDate === todayIso &&
      Boolean(initialTime) &&
      timeToMinutes(initialTime || "00:00") + 30 <= nowMinutes;
    setSelectedTime(isInitialTimePast ? "" : initialTime || "");

    setCustomerName("");
    setCustomerPhone("");
    setSelectedCustomer(null);
    setCustomerSearch("");
    setSendWhatsApp(true);
    setErrorMsg("");

    if (initialTime && !isInitialTimePast) {
      setBlockEndTime(minutesToTime(timeToMinutes(initialTime) + 60));
    } else {
      setBlockEndTime("13:00");
    }
    setBlockReason("Mola");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Kayıtlı müşterileri yalnızca modal açıldığında veya dükkan değiştiğinde yükle
  // (arka plan polling / appointments güncellemelerinde liste tekrar yüklenip arama akışını bozmaz)
  useEffect(() => {
    if (!open || !shopSlug) return;
    let active = true;
    setLoadingCustomers(true);
    void fetchShopCustomers(shopSlug, {
      fallbackAppointments: appointmentsRef.current,
    })
      .then((res) => {
        if (active) {
          setCustomers(res.customers || []);
        }
      })
      .finally(() => {
        if (active) setLoadingCustomers(false);
      });
    return () => {
      active = false;
    };
  }, [open, shopSlug]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLocaleLowerCase("tr-TR");
    const qDigits = customerSearch.replace(/\D/g, "");
    if (!q && !qDigits) return customers.slice(0, 40);
    return customers
      .filter((c) => {
        const nameMatch =
          q.length > 0 && c.name.toLocaleLowerCase("tr-TR").includes(q);
        const phoneMatch =
          qDigits.length >= 2 &&
          (c.normalized_phone.includes(qDigits) ||
            c.phone.replace(/\D/g, "").includes(qDigits));
        return nameMatch || phoneMatch;
      })
      .slice(0, 40);
  }, [customers, customerSearch]);

  const selectedBarber = useMemo(
    () => barbers.find((b) => b.id === barberId) || barbers[0],
    [barbers, barberId]
  );

  const availableServices = useMemo(
    () => resolveBarberServices(selectedBarber, services),
    [selectedBarber, services]
  );

  const selectedServices = useMemo(() => {
    const matched = availableServices.filter((s) =>
      selectedServiceIds.includes(s.id)
    );
    return matched.length > 0
      ? matched
      : availableServices[0]
      ? [availableServices[0]]
      : [];
  }, [availableServices, selectedServiceIds]);

  const totalPrice = useMemo(
    () =>
      selectedServices.reduce(
        (sum, s) => sum + getServicePriceForBarber(s, selectedBarber),
        0
      ),
    [selectedServices, selectedBarber]
  );

  const totalDuration = useMemo(
    () =>
      selectedServices.reduce(
        (sum, s) => sum + (Number(s.duration) || 30),
        0
      ),
    [selectedServices]
  );

  const dayMeta = useMemo(
    () => resolveDayMeta(dateIso || todayIso),
    [resolveDayMeta, dateIso, todayIso]
  );

  const isDayClosed = useMemo(() => {
    if (!selectedBarber) return false;
    return !resolveBarberActiveDays(selectedBarber, shopSettings).includes(
      dayMeta.dayOfWeek
    );
  }, [selectedBarber, shopSettings, dayMeta.dayOfWeek]);

  // KESİN GEÇMİŞ SAAT FİLTRESİ: Geçmiş tarihlere veya bugün geçmiş saatlere ASLA slot açılmaz
  const availableSlots = useMemo(() => {
    if (!selectedBarber || isDayClosed) return [];
    if (!dateIso || dateIso < todayIso) return [];

    const allDaySlots = getSlotsForDay(dateIso, selectedBarber.id);
    const rawSlots = allDaySlots.filter((s) => s.state === "available");
    const duration = Number(totalDuration) || 30;
    const resolvedHours = resolveBarberWorkingHours(
      selectedBarber,
      shopSettings
    );
    const step = Math.max(15, resolvedHours.slotInterval || 30);
    const slotCount = Math.ceil(duration / step);
    const closeM = parseCloseTimeToMinutes(
      resolvedHours.closeTime,
      resolvedHours.openTime
    );
    const isToday = dateIso === todayIso;

    return rawSlots.filter((slot) => {
      const slotM = timeToMinutes(slot.time);
      // 1. Bugün geçmiş saatleri KESİN engelle (hiçbir istisna yok)
      if (isToday && slotM + step <= nowMinutes) {
        return false;
      }
      // 2. Kapanış saatini aşıyor mu?
      if (slotM + duration > closeM) {
        return false;
      }
      // 3. Ardışık tüm slotlar boş mu?
      if (slotCount > 1) {
        for (let i = 1; i < slotCount; i++) {
          const nextTime = minutesToTime(slotM + i * step);
          const nextSlot = allDaySlots.find((s) => s.time === nextTime);
          if (!nextSlot || nextSlot.state !== "available") {
            return false;
          }
        }
      }
      return true;
    });
  }, [
    selectedBarber,
    isDayClosed,
    getSlotsForDay,
    dateIso,
    totalDuration,
    shopSettings,
    todayIso,
    nowMinutes,
  ]);

  useEffect(() => {
    if (!open || mode === "block") return;
    if (availableSlots.length > 0) {
      if (
        !selectedTime ||
        !availableSlots.some((s) => s.time === selectedTime)
      ) {
        setSelectedTime(availableSlots[0].time);
      }
    } else {
      setSelectedTime("");
    }
  }, [open, mode, availableSlots, selectedTime]);

  if (!open) return null;

  const toggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) => {
      if (prev.includes(serviceId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== serviceId);
      }
      return [...prev, serviceId];
    });
  };

  const handleSelectRegisteredCustomer = (c: CustomerRecord) => {
    setSelectedCustomer(c);
    setCustomerName(c.name);
    setCustomerPhone(c.phone || c.normalized_phone || "");
    setErrorMsg("");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current) return;
    setErrorMsg("");

    if (!dateIso || dateIso < todayIso) {
      setErrorMsg("Geçmiş bir tarihe randevu veya mola eklenemez.");
      return;
    }

    if (mode === "block") {
      const startTime = selectedTime || initialTime || "12:00";
      const endM =
        blockEndTime === "24:00" || blockEndTime === "00:00"
          ? 24 * 60
          : timeToMinutes(blockEndTime);
      if (endM <= timeToMinutes(startTime)) {
        setErrorMsg("Bitiş saati başlangıç saatinden sonra olmalıdır.");
        return;
      }
      if (onCreateBlock && selectedBarber) {
        onCreateBlock({
          barberId: selectedBarber.id,
          dayId: dateIso,
          startTime,
          endTime: blockEndTime,
          reason: blockReason.trim() || "Mola",
        });
        onClose();
      }
      return;
    }

    if (mode === "registered" && !selectedCustomer && !customerName.trim()) {
      setErrorMsg("Lütfen listeden kayıtlı bir müşteri seçin.");
      return;
    }

    if (isDayClosed) {
      setErrorMsg("Seçilen gün tatil olarak kapalıdır. Başka bir tarih seçin.");
      return;
    }
    if (!selectedTime) {
      setErrorMsg("Lütfen uygun bir randevu saati seçin.");
      return;
    }

    // Ekstra güvenlik: submit anında geçmiş saat kontrolü
    const resolvedHours = resolveBarberWorkingHours(
      selectedBarber,
      shopSettings
    );
    const step = Math.max(15, resolvedHours.slotInterval || 30);
    if (
      dateIso === todayIso &&
      timeToMinutes(selectedTime) + step <= nowMinutes
    ) {
      setErrorMsg("Geçmiş bir saate randevu eklenemez. Lütfen ileri bir saat seçin.");
      return;
    }

    if (!selectedBarber) {
      setErrorMsg("Personel bulunamadı.");
      return;
    }
    if (selectedServices.length === 0) {
      setErrorMsg("Lütfen en az bir hizmet seçin.");
      return;
    }

    submitLockRef.current = true;
    setTimeout(() => {
      submitLockRef.current = false;
    }, 350);

    const finalName =
      (mode === "registered" && selectedCustomer
        ? selectedCustomer.name
        : customerName
      ).trim() || "Misafir";

    const rawPhone =
      mode === "registered" && selectedCustomer
        ? selectedCustomer.phone || selectedCustomer.normalized_phone
        : customerPhone;
    const cleanedPhone = stripInvisiblePhoneChars(rawPhone);
    const finalPhone = cleanedPhone || "";

    const safeDuration = Number(totalDuration) || 30;
    const safeEndTime = minutesToTime(
      timeToMinutes(selectedTime) + safeDuration
    );
    const willSendWa = sendWhatsApp && hasValidCustomerPhone(finalPhone);
    const servicesSummary = selectedServices.map((s) => s.name).join(" + ");

    onCreateAppointment(
      {
        dayId: dateIso,
        date: dateIso,
        appointment_date: dateIso,
        appointment_time: selectedTime,
        dateLabel: dayMeta.chipLabel,
        time: selectedTime,
        endTime: safeEndTime,
        customerName: finalName,
        customerPhone: finalPhone,
        barberId: selectedBarber.id,
        barberName: selectedBarber.name,
        chairLabel: selectedBarber.chairName,
        services: selectedServices.map((s) => ({
          name: s.name,
          price: getServicePriceForBarber(s, selectedBarber),
          duration: Number(s.duration) || 30,
        })),
        totalPrice,
        totalDuration: safeDuration,
        trustBadge: mode === "registered" ? "trusted" : "first_time",
        trustDetail:
          mode === "registered"
            ? "Kayıtlı Müşteri Randevusu"
            : "Panelden Hızlı Eklendi",
        status: "upcoming",
        reminderSent: false,
        bookingSource: "phone",
        manualConfirmationSent: willSendWa,
      },
      {
        sendWhatsApp: willSendWa,
        servicesSummary,
      }
    );

    onClose();
  };

  return (
    <div
      onMouseDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onTouchStart={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] px-0 pt-[calc(env(safe-area-inset-top)+4rem)] pb-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          isDark
            ? { backgroundColor: "#161519", borderColor: "rgba(223,195,158,0.22)" }
            : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
        }
        className="admin-light-keep relative flex max-h-full sm:max-h-[85dvh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border shadow-2xl"
      >
        {/* Üst Başlık */}
        <div
          style={
            isDark
              ? { backgroundColor: "#111013", borderColor: "rgba(255,255,255,0.08)" }
              : { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }
          }
          className="admin-light-keep shrink-0 flex items-center justify-between border-b px-4 py-3"
        >
          <div>
            <h3
              className={`text-sm sm:text-base font-extrabold ${
                isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
              }`}
            >
              {mode === "registered"
                ? "Kayıtlı Müşteri Randevusu"
                : mode === "block"
                ? "Saati Kapat / Mola Ekle"
                : "Yeni Müşteri Randevusu"}
            </h3>
            <p
              className={`text-[11px] font-medium ${
                isDark ? "text-stone-400" : "text-[#64748B]"
              }`}
            >
              {dayMeta.fullDate}
              {selectedTime ? ` • Saat ${selectedTime}` : ""}
              {selectedBarber ? ` • ${selectedBarber.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={
              isDark
                ? { backgroundColor: "#1f1d22", borderColor: "rgba(255,255,255,0.12)", color: "#fdf8f5" }
                : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0", color: "#475569" }
            }
            className="admin-light-keep flex h-8 w-8 items-center justify-center rounded-full border transition cursor-pointer"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mod Seçici Sekmeler (1. Kayıtlı Müşteri | 2. Yeni Müşteri | 3. Mola/Kapat) */}
        <div
          style={
            isDark
              ? { backgroundColor: "#161519", borderColor: "rgba(255,255,255,0.08)" }
              : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
          }
          className="admin-light-keep shrink-0 border-b px-4 py-2"
        >
          <div
            style={
              isDark
                ? { backgroundColor: "#0e0d10" }
                : { backgroundColor: "#F1F5F9" }
            }
            className={`admin-light-keep grid gap-1.5 rounded-xl p-1 ${
              allowBlockTab ? "grid-cols-3" : "grid-cols-2"
            }`}
          >
            <button
              type="button"
              onClick={() => {
                setMode("registered");
                setErrorMsg("");
              }}
              style={
                mode === "registered"
                  ? isDark
                    ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                    : { backgroundColor: "#FFFFFF", color: "#0F172A" }
                  : {
                      backgroundColor: "transparent",
                      color: isDark ? "#a8a29e" : "#64748B",
                    }
              }
              className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer"
            >
              <UserCheck
                className={`h-3.5 w-3.5 ${
                  mode === "registered" && isDark
                    ? "text-[#1a110b]"
                    : "text-[#10B981]"
                }`}
              />
              <span>Kayıtlı Müşteri</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("new");
                setErrorMsg("");
              }}
              style={
                mode === "new"
                  ? isDark
                    ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                    : { backgroundColor: "#FFFFFF", color: "#0F172A" }
                  : {
                      backgroundColor: "transparent",
                      color: isDark ? "#a8a29e" : "#64748B",
                    }
              }
              className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer"
            >
              <UserPlus
                className={`h-3.5 w-3.5 ${
                  mode === "new" && isDark ? "text-[#1a110b]" : "text-[#10B981]"
                }`}
              />
              <span>Yeni Müşteri</span>
            </button>

            {allowBlockTab && (
              <button
                type="button"
                onClick={() => {
                  setMode("block");
                  setErrorMsg("");
                }}
                style={
                  mode === "block"
                    ? isDark
                      ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                      : { backgroundColor: "#FFFFFF", color: "#0F172A" }
                    : {
                        backgroundColor: "transparent",
                        color: isDark ? "#a8a29e" : "#64748B",
                      }
                }
                className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer"
              >
                <Lock
                  className={`h-3.5 w-3.5 ${
                    mode === "block" && isDark
                      ? "text-[#1a110b]"
                      : "text-amber-500"
                  }`}
                />
                <span>Mola / Kapat</span>
              </button>
            )}
          </div>
        </div>

        {/* Form: Kaydırılabilir Gövde + Sabit Alt Footer Butonu (Asla Yarım Kalmaz) */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div
            style={{ backgroundColor: isDark ? "#161519" : "#FFFFFF" }}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5"
          >
            {mode === "block" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Personel
                    </label>
                    <select
                      value={barberId}
                      onChange={(e) => setBarberId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    >
                      {barbers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Tarih
                    </label>
                    <input
                      type="date"
                      min={todayIso}
                      value={dateIso}
                      onChange={(e) =>
                        e.target.value &&
                        setDateIso(
                          e.target.value < todayIso ? todayIso : e.target.value
                        )
                      }
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Başlangıç Saati
                    </label>
                    <input
                      type="time"
                      value={selectedTime || initialTime || "12:00"}
                      onChange={(e) => setSelectedTime(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    />
                  </div>
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Bitiş Saati
                    </label>
                    <input
                      type="time"
                      value={blockEndTime}
                      onChange={(e) => setBlockEndTime(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label
                    className={`block text-[11px] font-bold mb-1 ${
                      isDark ? "text-stone-300" : "text-[#475569]"
                    }`}
                  >
                    Açıklama / Mola Nedeni
                  </label>
                  <input
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Örn: Yemek Molası"
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-semibold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {["Yemek Molası", "Kısa Mola", "Özel İş", "Kapalı"].map(
                      (preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setBlockReason(preset)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            blockReason === preset
                              ? isDark
                                ? "border-[#dfc39e] bg-[#dfc39e]/20 text-[#dfc39e]"
                                : "border-[#10B981] bg-[#ECFDF5] text-[#065F46]"
                              : isDark
                              ? "border-white/10 bg-white/5 text-stone-300 hover:bg-white/10"
                              : "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-slate-100"
                          }`}
                        >
                          {preset}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </>
            ) : (
              <>
                {/* 1. Müşteri Bilgisi: Kayıtlı Müşteri Seçimi VEYA Yeni Müşteri Girişi */}
                {mode === "registered" ? (
                  <div className="space-y-2">
                    <label
                      className={`flex items-center justify-between text-[11px] font-bold ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      <span>Kayıtlı Müşteri Seçin</span>
                      <span
                        className={`text-[10px] font-semibold ${
                          isDark ? "text-stone-400" : "text-[#64748B]"
                        }`}
                      >
                        {customers.length} kayıtlı müşteri
                      </span>
                    </label>

                    {selectedCustomer ? (
                      <div
                        style={
                          isDark
                            ? {
                                backgroundColor: "rgba(16,185,129,0.12)",
                                borderColor: "rgba(16,185,129,0.35)",
                              }
                            : {
                                backgroundColor: "#ECFDF5",
                                borderColor: "#A7F3D0",
                              }
                        }
                        className="admin-light-keep flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`truncate text-xs font-extrabold ${
                                isDark ? "text-emerald-200" : "text-[#064E3B]"
                              }`}
                            >
                              {selectedCustomer.name}
                            </span>
                            {selectedCustomer.is_blocked && (
                              <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-600 dark:text-rose-300">
                                Engelli
                              </span>
                            )}
                          </div>
                          <p
                            className={`text-[11px] font-mono font-semibold ${
                              isDark ? "text-emerald-300" : "text-[#047857]"
                            }`}
                          >
                            {formatPhoneDisplay(
                              selectedCustomer.phone ||
                                selectedCustomer.normalized_phone
                            ) || "Numara yok"}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCustomer(null);
                            setCustomerName("");
                            setCustomerPhone("");
                          }}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            isDark
                              ? "border-emerald-400/40 bg-black/30 text-emerald-200"
                              : "border-[#A7F3D0] bg-white text-[#065F46] hover:bg-emerald-50"
                          }`}
                        >
                          Değiştir
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                          <input
                            type="text"
                            value={customerSearch}
                            onChange={(e) => setCustomerSearch(e.target.value)}
                            placeholder="Müşteri adı veya telefon ara..."
                            className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-[#F8FAFC] dark:bg-[#101012] pl-9 pr-3 text-xs font-semibold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                          />
                        </div>

                        <div
                          style={
                            isDark
                              ? {
                                  backgroundColor: "#101012",
                                  borderColor: "rgba(255,255,255,0.1)",
                                }
                              : {
                                  backgroundColor: "#FFFFFF",
                                  borderColor: "#E2E8F0",
                                }
                          }
                          className="admin-light-keep max-h-36 overflow-y-auto rounded-xl border divide-y divide-[#F1F5F9] dark:divide-white/5"
                        >
                          {loadingCustomers ? (
                            <div className="p-4 text-center text-xs text-[#64748B] dark:text-stone-400">
                              Müşteriler yükleniyor...
                            </div>
                          ) : filteredCustomers.length === 0 ? (
                            <div className="p-4 text-center text-xs text-[#64748B] dark:text-stone-400">
                              Eşleşen kayıtlı müşteri bulunamadı.
                            </div>
                          ) : (
                            filteredCustomers.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleSelectRegisteredCustomer(c)}
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#F8FAFC] dark:hover:bg-white/5 transition cursor-pointer"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`truncate text-xs font-bold ${
                                        isDark
                                          ? "text-[#fdf8f5]"
                                          : "text-[#0F172A]"
                                      }`}
                                    >
                                      {c.name}
                                    </span>
                                    {c.is_blocked && (
                                      <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-600 dark:text-rose-300">
                                        Engelli
                                      </span>
                                    )}
                                  </div>
                                  {c.notes && (
                                    <p className="truncate text-[10px] text-[#64748B] dark:text-stone-400">
                                      Not: {c.notes}
                                    </p>
                                  )}
                                </div>
                                <span className="shrink-0 font-mono text-[11px] font-semibold text-[#475569] dark:text-[#dfc39e]">
                                  {formatPhoneDisplay(
                                    c.phone || c.normalized_phone
                                  )}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        className={`block text-[11px] font-bold mb-1 ${
                          isDark ? "text-stone-300" : "text-[#475569]"
                        }`}
                      >
                        Müşteri Adı Soyadı
                      </label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                        <input
                          type="text"
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Örn: Ahmet Yılmaz"
                          className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] pl-9 pr-3 text-xs font-semibold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        className={`block text-[11px] font-bold mb-1 ${
                          isDark ? "text-stone-300" : "text-[#475569]"
                        }`}
                      >
                        Telefon (Opsiyonel)
                      </label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                        <input
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="05XX XXX XX XX"
                          className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] pl-9 pr-3 font-mono text-xs font-semibold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Personel ve Tarih */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Personel / Usta
                    </label>
                    <select
                      value={barberId}
                      onChange={(e) => setBarberId(e.target.value)}
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] px-3 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                    >
                      {barbers.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className={`block text-[11px] font-bold mb-1 ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      Tarih
                    </label>
                    <div className="relative">
                      <Calendar className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="date"
                        min={todayIso}
                        value={dateIso}
                        onChange={(e) => {
                          if (e.target.value) {
                            setDateIso(
                              e.target.value < todayIso
                                ? todayIso
                                : e.target.value
                            );
                          }
                        }}
                        className="h-10 w-full rounded-xl border border-[#E2E8F0] dark:border-white/15 bg-white dark:bg-[#101012] pl-8 pr-2 text-xs font-bold text-[#0F172A] dark:text-[#fdf8f5] outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* 3. Hizmet Seçimi */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      className={`flex items-center gap-1 text-[11px] font-bold ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      <Scissors
                        className={`h-3.5 w-3.5 ${
                          isDark ? "text-[#dfc39e]" : "text-[#10B981]"
                        }`}
                      />
                      <span>Hizmet Seçimi</span>
                    </label>
                    <span
                      className={`text-[11px] font-extrabold ${
                        isDark ? "text-[#dfc39e]" : "text-[#059669]"
                      }`}
                    >
                      {totalDuration} dk
                      {totalPrice > 0 ? ` • ${totalPrice} ₺` : ""}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {availableServices.map((srv) => {
                      const isSelected = selectedServices.some(
                        (s) => s.id === srv.id
                      );
                      const price = getServicePriceForBarber(
                        srv,
                        selectedBarber
                      );
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => toggleService(srv.id)}
                          style={
                            isSelected
                              ? isDark
                                ? {
                                    backgroundColor: "rgba(223,195,158,0.14)",
                                    borderColor: "#dfc39e",
                                  }
                                : {
                                    backgroundColor: "#ECFDF5",
                                    borderColor: "#10B981",
                                  }
                              : isDark
                              ? {
                                  backgroundColor: "#101012",
                                  borderColor: "rgba(255,255,255,0.1)",
                                }
                              : {
                                  backgroundColor: "#FFFFFF",
                                  borderColor: "#E2E8F0",
                                }
                          }
                          className="admin-light-keep flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div
                              className={`truncate text-xs font-bold ${
                                isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                              }`}
                            >
                              {srv.name}
                            </div>
                            <div
                              className={`text-[10px] font-medium ${
                                isDark ? "text-stone-400" : "text-[#64748B]"
                              }`}
                            >
                              {srv.duration || 30} dk
                              {price > 0 ? ` • ${price} ₺` : ""}
                            </div>
                          </div>
                          <span
                            style={
                              isSelected
                                ? isDark
                                  ? {
                                      backgroundColor: "#dfc39e",
                                      borderColor: "#dfc39e",
                                      color: "#1a110b",
                                    }
                                  : {
                                      backgroundColor: "#10B981",
                                      borderColor: "#10B981",
                                      color: "#FFFFFF",
                                    }
                                : {
                                    backgroundColor: "transparent",
                                    borderColor: isDark
                                      ? "rgba(255,255,255,0.25)"
                                      : "#CBD5E1",
                                    color: "transparent",
                                  }
                            }
                            className="admin-light-keep flex h-4 w-4 shrink-0 items-center justify-center rounded-full border"
                          >
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 4. Saat Seçimi */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      className={`flex items-center gap-1 text-[11px] font-bold ${
                        isDark ? "text-stone-300" : "text-[#475569]"
                      }`}
                    >
                      <Clock className="h-3.5 w-3.5 text-[#10B981]" />
                      <span>Uygun Saatler</span>
                    </label>
                    <span
                      className={`text-[10px] font-bold ${
                        isDark ? "text-stone-400" : "text-[#64748B]"
                      }`}
                    >
                      {availableSlots.length} müsait saat
                    </span>
                  </div>

                  {availableSlots.length === 0 ? (
                    <div
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                        isDark
                          ? "border-amber-500/30 bg-amber-500/10 text-amber-300"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {isDayClosed
                        ? "Seçilen gün tatil günü olarak kapalı."
                        : "Seçilen gün ve işlem süresi için ileri tarihli boş saat kalmadı."}
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 sm:grid-cols-6 gap-1.5 max-h-32 overflow-y-auto pr-0.5">
                      {availableSlots.map((slot) => {
                        const active = selectedTime === slot.time;
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            onClick={() => setSelectedTime(slot.time)}
                            style={
                              active
                                ? {
                                    backgroundColor: "#10B981",
                                    borderColor: "#059669",
                                    color: "#FFFFFF",
                                  }
                                : isDark
                                ? {
                                    backgroundColor: "#101012",
                                    borderColor: "rgba(255,255,255,0.12)",
                                    color: "#fdf8f5",
                                  }
                                : {
                                    backgroundColor: "#F8FAFC",
                                    borderColor: "#E2E8F0",
                                    color: "#0F172A",
                                  }
                            }
                            className="admin-light-keep rounded-lg border py-1.5 text-center font-mono text-xs font-bold transition cursor-pointer"
                          >
                            {slot.time}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* 5. WhatsApp Onay Mesajı Anahtarı */}
                <div
                  style={
                    isDark
                      ? {
                          backgroundColor: "#101012",
                          borderColor: "rgba(255,255,255,0.1)",
                        }
                      : { backgroundColor: "#F8FAFC", borderColor: "#E2E8F0" }
                  }
                  className="admin-light-keep flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <MessageCircle className="h-4 w-4 shrink-0 text-[#16A34A]" />
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-bold ${
                          isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                        }`}
                      >
                        WhatsApp Onay Mesajı Gönder
                      </div>
                      <p
                        className={`truncate text-[10px] ${
                          isDark ? "text-stone-400" : "text-[#64748B]"
                        }`}
                      >
                        Telefon girildiyse onay ve iptal linki otomatik iletilir
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={sendWhatsApp}
                    onClick={() => setSendWhatsApp((v) => !v)}
                    style={{
                      backgroundColor: sendWhatsApp
                        ? "#10B981"
                        : isDark
                        ? "#3f3f46"
                        : "#CBD5E1",
                    }}
                    className="admin-light-keep relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer"
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        sendWhatsApp ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              </>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-600 dark:text-rose-300">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* SABİT ALT FOOTER: Kaydet Butonu (iOS / Mobil Safe-Area Korumalı — Asla Yarım Kalmaz) */}
          <div
            style={
              isDark
                ? {
                    backgroundColor: "#111013",
                    borderColor: "rgba(255,255,255,0.1)",
                  }
                : { backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }
            }
            className="admin-light-keep shrink-0 border-t px-4 pt-3 pb-[calc(0.9rem+env(safe-area-inset-bottom))]"
          >
            <button
              type="submit"
              disabled={
                mode !== "block" &&
                (!selectedTime || availableSlots.length === 0)
              }
              style={{
                backgroundColor: mode === "block" ? "#F59E0B" : "#16A34A",
                color: "#FFFFFF",
              }}
              className="admin-light-keep flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold shadow-sm transition hover:opacity-95 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
            >
              {mode === "block" ? (
                <span>Saati Kapat / Molayı Kaydet</span>
              ) : (
                <span>
                  Randevuyu Kaydet
                  {selectedTime ? ` (${selectedTime})` : ""}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default React.memo(AdminQuickCreateModal);
