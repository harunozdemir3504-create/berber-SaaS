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
import type {
  Appointment,
  Barber,
  DayMetadata,
  Service,
  ShopSettings,
  TimeSlot,
} from "@/data/mockData";
import {
  resolveBarberActiveDays,
  resolveBarberServices,
  resolveBarberWorkingHours,
} from "@/data/mockData";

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
import {
  fetchShopCustomers,
  type CustomerRecord,
} from "@/lib/customers";
import {
  formatPhoneDisplay,
  hasValidCustomerPhone,
  stripInvisiblePhoneChars,
} from "@/lib/whatsapp";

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
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMin));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export default function AdminQuickCreateModal({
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
  const [mode, setMode] = useState<QuickCreateMode>(initialMode);
  const [dateIso, setDateIso] = useState<string>(initialDateIso || todayIso);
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

  // Modal açıldığında başlangıç değerlerini senkronize et
  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setDateIso(initialDateIso || todayIso);
    const defaultBarber =
      (initialBarberId && barbers.some((b) => b.id === initialBarberId)
        ? initialBarberId
        : barbers[0]?.id) || "";
    setBarberId(defaultBarber);
    const targetBarber =
      barbers.find((b) => b.id === defaultBarber) || barbers[0];
    const availSrvs = resolveBarberServices(targetBarber, services);
    setSelectedServiceIds(availSrvs[0] ? [availSrvs[0].id] : []);
    setSelectedTime(initialTime || "");
    setCustomerName("");
    setCustomerPhone("");
    setSelectedCustomer(null);
    setCustomerSearch("");
    setSendWhatsApp(true);
    setErrorMsg("");

    if (initialTime) {
      setBlockEndTime(minutesToTime(timeToMinutes(initialTime) + 60));
    } else {
      setBlockEndTime("13:00");
    }
    setBlockReason("Mola");
  }, [
    open,
    initialMode,
    initialDateIso,
    initialTime,
    initialBarberId,
    todayIso,
    barbers,
    services,
  ]);

  // Kayıtlı müşterileri yükle
  useEffect(() => {
    if (!open || !shopSlug) return;
    let active = true;
    setLoadingCustomers(true);
    void fetchShopCustomers(shopSlug, {
      fallbackAppointments: appointments,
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
  }, [open, shopSlug, appointments]);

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

  const availableSlots = useMemo(() => {
    if (!selectedBarber || isDayClosed) return [];
    const allDaySlots = getSlotsForDay(dateIso, selectedBarber.id);
    const rawSlots = allDaySlots.filter((s) => s.state === "available");
    const duration = Number(totalDuration) || 30;
    const resolvedHours = resolveBarberWorkingHours(
      selectedBarber,
      shopSettings
    );
    const step = Math.max(15, resolvedHours.slotInterval || 30);
    const slotCount = Math.ceil(duration / step);
    const closeM = timeToMinutes(resolvedHours.closeTime);
    const isToday = dateIso === todayIso;

    return rawSlots.filter((slot) => {
      const slotM = timeToMinutes(slot.time);
      // Eğer takvimde boş bir hücreye doğrudan tıklanmışsa (initialTime === slot.time) ve dolu değilse seçime izin ver
      const isClickedInitialSlot =
        Boolean(initialTime) &&
        slot.time === initialTime &&
        dateIso === initialDateIso;

      if (isToday && !isClickedInitialSlot && slotM + step <= nowMinutes) {
        return false;
      }
      if (slotM + duration > closeM) {
        return false;
      }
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
    initialTime,
    initialDateIso,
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

    if (mode === "block") {
      const startTime = selectedTime || initialTime || "12:00";
      if (timeToMinutes(blockEndTime) <= timeToMinutes(startTime)) {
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
      onClick={onClose}
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ backgroundColor: "#FFFFFF", borderColor: "#E2E8F0" }}
        className="admin-light-keep relative flex max-h-[92vh] w-full sm:max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl border shadow-2xl"
      >
        {/* Üst Başlık */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
              {mode === "registered"
                ? "Kayıtlı Müşteri Randevusu"
                : mode === "block"
                ? "Saati Kapat / Mola Ekle"
                : "Yeni Müşteri Randevusu"}
            </h3>
            <p className="text-[11px] font-medium text-[#64748B]">
              {dayMeta.fullDate}
              {selectedTime ? ` • Saat ${selectedTime}` : ""}
              {selectedBarber ? ` • ${selectedBarber.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-100 hover:text-[#0F172A] transition cursor-pointer"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mod Seçici Sekmeler */}
        <div className="border-b border-[#E2E8F0] bg-white px-4 py-2">
          <div
            className={`grid gap-1.5 rounded-xl bg-[#F1F5F9] p-1 ${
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
                  ? { backgroundColor: "#FFFFFF", color: "#0F172A" }
                  : { backgroundColor: "transparent", color: "#64748B" }
              }
              className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer"
            >
              <UserCheck className="h-3.5 w-3.5 text-[#10B981]" />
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
                  ? { backgroundColor: "#FFFFFF", color: "#0F172A" }
                  : { backgroundColor: "transparent", color: "#64748B" }
              }
              className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold shadow-none transition cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 text-[#10B981]" />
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
                    ? { backgroundColor: "#FFFFFF", color: "#0F172A" }
                    : { backgroundColor: "transparent", color: "#64748B" }
                }
                className="admin-light-keep flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-bold transition cursor-pointer"
              >
                <Lock className="h-3.5 w-3.5 text-amber-500" />
                <span>Mola / Kapat</span>
              </button>
            )}
          </div>
        </div>

        {/* Form Gövdesi */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto px-4 py-3.5 space-y-3.5 bg-white"
        >
          {mode === "block" ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    Personel
                  </label>
                  <select
                    value={barberId}
                    onChange={(e) => setBarberId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0F172A] outline-none"
                  >
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    Tarih
                  </label>
                  <input
                    type="date"
                    value={dateIso}
                    onChange={(e) => e.target.value && setDateIso(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0F172A] outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    Başlangıç Saati
                  </label>
                  <input
                    type="time"
                    value={selectedTime || initialTime || "12:00"}
                    onChange={(e) => setSelectedTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0F172A] outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    Bitiş Saati
                  </label>
                  <input
                    type="time"
                    value={blockEndTime}
                    onChange={(e) => setBlockEndTime(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0F172A] outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#475569] mb-1">
                  Açıklama / Mola Nedeni
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="Örn: Yemek Molası"
                  className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] outline-none"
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
                            ? "border-[#10B981] bg-[#ECFDF5] text-[#065F46]"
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
                  <label className="flex items-center justify-between text-[11px] font-bold text-[#475569]">
                    <span>Kayıtlı Müşteri Seçin</span>
                    <span className="text-[10px] font-semibold text-[#64748B]">
                      {customers.length} kayıtlı müşteri
                    </span>
                  </label>

                  {selectedCustomer ? (
                    <div
                      style={{
                        backgroundColor: "#ECFDF5",
                        borderColor: "#A7F3D0",
                      }}
                      className="admin-light-keep flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-extrabold text-[#064E3B]">
                            {selectedCustomer.name}
                          </span>
                          {selectedCustomer.is_blocked && (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              Engelli
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono font-semibold text-[#047857]">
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
                        className="rounded-lg border border-[#A7F3D0] bg-white px-2.5 py-1 text-[11px] font-bold text-[#065F46] hover:bg-emerald-50 cursor-pointer"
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
                          className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] pl-9 pr-3 text-xs font-semibold text-[#0F172A] outline-none"
                        />
                      </div>

                      <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E2E8F0] divide-y divide-[#F1F5F9] bg-white">
                        {loadingCustomers ? (
                          <div className="p-4 text-center text-xs text-[#64748B]">
                            Müşteriler yükleniyor...
                          </div>
                        ) : filteredCustomers.length === 0 ? (
                          <div className="p-4 text-center text-xs text-[#64748B]">
                            Eşleşen kayıtlı müşteri bulunamadı.
                          </div>
                        ) : (
                          filteredCustomers.map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => handleSelectRegisteredCustomer(c)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-[#F8FAFC] transition cursor-pointer"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-xs font-bold text-[#0F172A]">
                                    {c.name}
                                  </span>
                                  {c.is_blocked && (
                                    <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                                      Engelli
                                    </span>
                                  )}
                                </div>
                                {c.notes && (
                                  <p className="truncate text-[10px] text-[#64748B]">
                                    Not: {c.notes}
                                  </p>
                                )}
                              </div>
                              <span className="shrink-0 font-mono text-[11px] font-semibold text-[#475569]">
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
                    <label className="block text-[11px] font-bold text-[#475569] mb-1">
                      Müşteri Adı Soyadı
                    </label>
                    <div className="relative">
                      <User className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Örn: Ahmet Yılmaz"
                        className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 text-xs font-semibold text-[#0F172A] outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#475569] mb-1">
                      Telefon (Opsiyonel)
                    </label>
                    <div className="relative">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="05XX XXX XX XX"
                        className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-9 pr-3 font-mono text-xs font-semibold text-[#0F172A] outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Personel ve Tarih */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
                    Personel / Usta
                  </label>
                  <select
                    value={barberId}
                    onChange={(e) => setBarberId(e.target.value)}
                    className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-xs font-bold text-[#0F172A] outline-none"
                  >
                    {barbers.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#475569] mb-1">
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
                          setDateIso(e.target.value);
                        }
                      }}
                      className="h-10 w-full rounded-xl border border-[#E2E8F0] bg-white pl-8 pr-2 text-xs font-bold text-[#0F172A] outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 3. Hizmet Seçimi */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="flex items-center gap-1 text-[11px] font-bold text-[#475569]">
                    <Scissors className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Hizmet Seçimi</span>
                  </label>
                  <span className="text-[11px] font-extrabold text-[#059669]">
                    {totalDuration} dk
                    {totalPrice > 0 ? ` • ${totalPrice} ₺` : ""}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {availableServices.map((srv) => {
                    const isSelected = selectedServices.some(
                      (s) => s.id === srv.id
                    );
                    const price = getServicePriceForBarber(srv, selectedBarber);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleService(srv.id)}
                        style={
                          isSelected
                            ? {
                                backgroundColor: "#ECFDF5",
                                borderColor: "#10B981",
                              }
                            : {
                                backgroundColor: "#FFFFFF",
                                borderColor: "#E2E8F0",
                              }
                        }
                        className="admin-light-keep flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-bold text-[#0F172A]">
                            {srv.name}
                          </div>
                          <div className="text-[10px] font-medium text-[#64748B]">
                            {srv.duration || 30} dk
                            {price > 0 ? ` • ${price} ₺` : ""}
                          </div>
                        </div>
                        <span
                          style={
                            isSelected
                              ? {
                                  backgroundColor: "#10B981",
                                  borderColor: "#10B981",
                                  color: "#FFFFFF",
                                }
                              : {
                                  backgroundColor: "#FFFFFF",
                                  borderColor: "#CBD5E1",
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
                  <label className="flex items-center gap-1 text-[11px] font-bold text-[#475569]">
                    <Clock className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Randevu Saati</span>
                  </label>
                  <span className="text-[10px] font-bold text-[#64748B]">
                    {availableSlots.length} müsait saat
                  </span>
                </div>

                {availableSlots.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800">
                    {isDayClosed
                      ? "Seçilen gün tatil günü olarak kapalı."
                      : "Seçilen gün ve işlem süresi için boş saat bulunamadı."}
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
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <MessageCircle className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#0F172A]">
                      WhatsApp Onay Mesajı Gönder
                    </div>
                    <p className="truncate text-[10px] text-[#64748B]">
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
                    backgroundColor: sendWhatsApp ? "#10B981" : "#CBD5E1",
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
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-500" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Kaydet Butonu */}
          <div className="pt-1 pb-2 sm:pb-0">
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
              className="admin-light-keep flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-extrabold shadow-sm transition hover:opacity-95 active:scale-[0.99] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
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
