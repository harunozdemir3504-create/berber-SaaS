"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  PhoneCall,
  Lock,
  Check,
  Armchair,
  Scissors,
  CalendarDays,
  Clock,
  Save,
  Sun,
  Sparkles,
  Search,
  MessageCircle,
} from "lucide-react";
import {
  getLiveDaysMetadata,
  getTurkeyNow,
  parseCloseTimeToMinutes,
  resolveBarberActiveDays,
  resolveBarberWorkingHours,
  resolveDayMetadata,
  toStrictIsoDate,
  Appointment,
} from "@/data/mockData";
import {
  useBarber,
  minutesToTime,
  timeToMinutes,
  hasValidCustomerPhone,
  stripInvisiblePhoneChars,
} from "@/context/BarberContext";
import CustomerAutocompleteFields from "@/components/CustomerAutocompleteFields";

const GUNLER = [
  "Pazar",
  "Pazartesi",
  "Salı",
  "Çarşamba",
  "Perşembe",
  "Cuma",
  "Cumartesi",
] as const;

function formatShortDateWithDay(isoDate?: string | null): string {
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
  const gunAdi = GUNLER[localDate.getDay()] || "";
  return `${dd}.${mm} ${gunAdi}`.trim();
}

type ModalTab = "phone" | "block";

interface QuickBookingModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (title: string, subtitle: string) => void;
}

export default function QuickBookingModal({
  open,
  onClose,
  onSuccess,
}: QuickBookingModalProps) {
  const {
    currentShop,
    appointments,
    barbers,
    services,
    shopSettings,
    getSlotsForDay,
    getServicePriceForBarber,
    addAppointment,
    addBlockedTimeRange,
  } = useBarber();

  const realBarbers = useMemo(
    () => barbers.filter((b) => !b.isAnyOption),
    [barbers]
  );

  const [tab, setTab] = useState<ModalTab>("phone");
  const [error, setError] = useState<string>("");

  const liveDays = useMemo(() => getLiveDaysMetadata(7), []);

  // Phone booking state (Pratik & Esnaf Dostu)
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [barberId, setBarberId] = useState<string>("");
  const [phoneBarberSearch, setPhoneBarberSearch] = useState<string>("");
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [dayId, setDayId] = useState<string>(() => getLiveDaysMetadata(7)[0].id);
  const [time, setTime] = useState<string>("");
  const [sendWhatsAppConfirmation, setSendWhatsAppConfirmation] = useState<boolean>(true);

  // Block state (Sade & Hızlı Saat Kapatma)
  const [blockBarberId, setBlockBarberId] = useState<string>("");
  const [blockBarberSearch, setBlockBarberSearch] = useState<string>("");
  const [blockDayId, setBlockDayId] = useState<string>(() => getLiveDaysMetadata(7)[0].id);
  const [blockReason, setBlockReason] = useState<string>("");
  const [blockStart, setBlockStart] = useState<string>("");
  const [blockEnd, setBlockEnd] = useState<string>("");
  const [fullDay, setFullDay] = useState<boolean>(false);

  const filteredPhoneBarbers = useMemo(() => {
    const q = phoneBarberSearch.trim().toLocaleLowerCase("tr-TR");
    if (!q) return realBarbers;
    return realBarbers.filter(
      (b) =>
        b.name.toLocaleLowerCase("tr-TR").includes(q) ||
        b.chairName.toLocaleLowerCase("tr-TR").includes(q) ||
        (b.role && b.role.toLocaleLowerCase("tr-TR").includes(q))
    );
  }, [realBarbers, phoneBarberSearch]);

  const filteredBlockBarbers = useMemo(() => {
    const q = blockBarberSearch.trim().toLocaleLowerCase("tr-TR");
    if (!q) return realBarbers;
    return realBarbers.filter(
      (b) =>
        b.name.toLocaleLowerCase("tr-TR").includes(q) ||
        b.chairName.toLocaleLowerCase("tr-TR").includes(q) ||
        (b.role && b.role.toLocaleLowerCase("tr-TR").includes(q))
    );
  }, [realBarbers, blockBarberSearch]);

  const wasOpenRef = useRef(false);
  const backdropDownRef = useRef(false);

  // Reset form ONLY when opened transitions from false to true
  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;
    setError("");
    setCustomerName("");
    setCustomerPhone("");
    setBarberId(realBarbers[0]?.id || "");
    setPhoneBarberSearch("");
    setServiceIds(services[0] ? [services[0].id] : []);
    setDayId(liveDays[0].id);
    setTime("");
    setSendWhatsAppConfirmation(true);
    setBlockBarberId(realBarbers[0]?.id || "");
    setBlockBarberSearch("");
    setBlockDayId(liveDays[0].id);
    setBlockReason("");
    setBlockStart("");
    setBlockEnd("");
    setFullDay(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const selectedBarber = realBarbers.find((b) => b.id === barberId) || null;
  const selectedServices = services.filter((s) => serviceIds.includes(s.id));
  const totalPrice = selectedServices.reduce(
    (sum, s) => sum + getServicePriceForBarber(s, selectedBarber),
    0
  );
  const totalDuration = selectedServices.reduce((sum, s) => sum + s.duration, 0);

  const todayStr = toStrictIsoDate(liveDays[0]?.isoDate || liveDays[0]?.id);
  const strictDayId = toStrictIsoDate(dayId) || todayStr;
  const strictBlockDayId = toStrictIsoDate(blockDayId) || todayStr;

  const selectedDay =
    liveDays.find((d) => toStrictIsoDate(d.isoDate || d.id) === strictDayId) ||
    resolveDayMetadata(strictDayId);
  const blockDay =
    liveDays.find(
      (d) => toStrictIsoDate(d.isoDate || d.id) === strictBlockDayId
    ) || resolveDayMetadata(strictBlockDayId);

  // Gün değiştiğinde önceki günün seçili saatini temizle
  useEffect(() => {
    setTime("");
  }, [dayId]);

  useEffect(() => {
    setBlockStart("");
    setBlockEnd("");
  }, [blockDayId]);

  const isPhoneDayToday =
    Boolean(selectedDay?.isToday) || strictDayId === todayStr;
  const isPhoneOtherDaySelected = !isPhoneDayToday;
  const isBlockDayToday =
    Boolean(blockDay?.isToday) || strictBlockDayId === todayStr;
  const isBlockOtherDaySelected = !isBlockDayToday;

  const isPhoneDayClosed = !resolveBarberActiveDays(
    selectedBarber,
    shopSettings
  ).includes(selectedDay.dayOfWeek);
  const isBlockDayClosed = shopSettings.closedDays.includes(blockDay.dayOfWeek);

  const phoneSlots = useMemo(() => {
    if (isPhoneDayClosed) return [];
    const raw = getSlotsForDay(strictDayId, barberId || undefined);
    const resolvedHours = resolveBarberWorkingHours(selectedBarber, shopSettings);
    const closeM = parseCloseTimeToMinutes(
      resolvedHours.closeTime,
      resolvedHours.openTime
    );
    const step = Math.max(15, resolvedHours.slotInterval || 30);
    const duration = Number(totalDuration) || 30;
    const nowTr = isPhoneDayToday ? getTurkeyNow() : null;
    const currentMinutes = nowTr
      ? nowTr.getHours() * 60 + nowTr.getMinutes()
      : 0;

    return raw.filter((s) => {
      const slotM = timeToMinutes(s.time);
      if (isPhoneDayToday && slotM + step <= currentMinutes) return false;
      if (slotM + duration > closeM) return false;
      return true;
    });
  }, [
    getSlotsForDay,
    strictDayId,
    barberId,
    isPhoneDayToday,
    isPhoneDayClosed,
    selectedBarber,
    shopSettings,
    totalDuration,
  ]);

  useEffect(() => {
    if (tab !== "phone") return;
    if (isPhoneDayClosed || phoneSlots.length === 0) {
      if (time) setTime("");
      return;
    }
    const currentSlot = phoneSlots.find((s) => s.time === time);
    if (!time || !currentSlot || currentSlot.state !== "available") {
      const firstAvail = phoneSlots.find((s) => s.state === "available");
      setTime(firstAvail ? firstAvail.time : "");
    }
  }, [tab, phoneSlots, time, isPhoneDayClosed]);
  const blockSlots = useMemo(
    () => getSlotsForDay(strictBlockDayId, blockBarberId || undefined),
    [getSlotsForDay, strictBlockDayId, blockBarberId]
  );

  // End time options for block
  const blockEndOptions = useMemo(() => {
    if (!blockStart) return [];
    const startM = timeToMinutes(blockStart);
    const closeM = parseCloseTimeToMinutes(
      shopSettings.closeTime,
      shopSettings.openTime
    );
    const opts = blockSlots
      .map((s) => s.time)
      .filter((t) => timeToMinutes(t) > startM);
    if (closeM > startM && !opts.includes(shopSettings.closeTime)) {
      opts.push(shopSettings.closeTime);
    }
    return opts;
  }, [blockStart, blockSlots, shopSettings.closeTime, shopSettings.openTime]);

  const toggleService = (id: string) => {
    setServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSavePhoneBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!selectedBarber) {
      setError("Lütfen bir çalışan / koltuk seçiniz.");
      return;
    }
    if (selectedServices.length === 0) {
      setError("Lütfen en az bir hizmet seçiniz.");
      return;
    }
    if (isPhoneDayClosed) {
      setError("Bu gün haftalık tatil olarak kapalı. Lütfen başka bir gün seçiniz.");
      return;
    }
    if (!time) {
      setError("Lütfen randevu saatini seçiniz.");
      return;
    }

    // İsim boşsa esnaf dostu varsayılan: "Misafir Müşteri"
    const finalName = customerName.trim() || "Misafir Müşteri";
    // Telefon boşsa asla dükkan numarası atanmaz, boş kaydedilir; iPhone görünmez karakterleri temizlenir
    const cleanedInputPhone = stripInvisiblePhoneChars(customerPhone);
    const finalPhone = cleanedInputPhone ? cleanedInputPhone : "";

    const willSendManualWa =
      sendWhatsAppConfirmation && hasValidCustomerPhone(finalPhone);

    const created: Appointment = addAppointment({
      dayId: selectedDay.id,
      dateLabel: `${selectedDay.label} (${selectedDay.dateStr})`,
      time,
      endTime: minutesToTime(timeToMinutes(time) + (totalDuration || 30)),
      customerName: finalName,
      customerPhone: finalPhone,
      barberId: selectedBarber.id,
      barberName: selectedBarber.name,
      chairLabel: selectedBarber.chairName,
      services: selectedServices.map((s) => ({
        name: s.name,
        price: getServicePriceForBarber(s, selectedBarber),
        duration: s.duration,
      })),
      totalPrice,
      totalDuration: totalDuration || 30,
      trustBadge: "first_time",
      trustDetail: "Hızlı / Telefon Randevusu • Berber Tarafından Eklendi",
      status: "upcoming",
      reminderSent: false,
      bookingSource: "phone",
      manualConfirmationSent: willSendManualWa,
      notes: finalPhone ? "Telefon randevusu" : "Hızlı Misafir Kaydı (Telefonsuz)",
    });

    if (willSendManualWa && created.cancel_token) {
      const servicesSummary = selectedServices.map((s) => s.name).join(" + ");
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
          barberId: selectedBarber.id,
          barberName: selectedBarber.name,
          appointmentDate: strictDayId,
          dateLabel: `${selectedDay.label} (${selectedDay.dateStr})`,
          time,
          servicesSummary,
          cancelToken: created.cancel_token,
          origin: currentOrigin,
          appointment: created,
        }),
      }).catch((err) => {
        console.warn("[QuickBookingModal WA Dispatch Warning]:", err);
      });
    }

    onSuccess(
      `Hızlı Randevu Kaydedildi (${created.appointmentCode})`,
      `${created.customerName} • ${selectedDay.label} ${time} • ${selectedBarber.name} — Bu saat artık vitrinde DOLU olarak kapandı.`
    );
    onClose();
  };

  const handleSaveBlock = (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const barber = realBarbers.find((b) => b.id === blockBarberId);
    if (!barber) {
      setError("Lütfen saati kapatılacak ustayı seçiniz.");
      return;
    }

    // Varsayılan neden: "Özel İzin / Kapalı"
    const finalReason = blockReason.trim() || "Özel İzin / Kapalı";

    const start = fullDay ? shopSettings.openTime : blockStart;
    const end = fullDay ? shopSettings.closeTime : blockEnd;

    if (!start || !end) {
      setError("Lütfen kapatılacak saati seçiniz veya 'Tüm Günü Kapat' butonuna tıklayınız.");
      return;
    }
    const endM =
      end === "24:00" || end === "00:00" ? 24 * 60 : timeToMinutes(end);
    if (endM <= timeToMinutes(start)) {
      setError("Bitiş saati başlangıç saatinden sonra olmalıdır.");
      return;
    }

    addBlockedTimeRange({
      dayId: blockDay.id,
      dateLabel: `${blockDay.label} (${blockDay.dateStr})`,
      startTime: start,
      endTime: end,
      barberId: barber.id,
      barberName: barber.name,
      chairLabel: barber.chairName,
      reason: finalReason,
    });

    onSuccess(
      `Saat Kapatıldı: ${finalReason}`,
      `${barber.name} • ${blockDay.label} ${start} - ${end} arası randevuya kapatıldı.`
    );
    onClose();
  };

  const inputCls =
    "w-full rounded-xl border border-[#c88a53]/30 bg-[#14100d] px-3.5 py-2.5 text-sm text-[#fdf8f5] placeholder-[#e6ccb2]/40 outline-none focus:border-[#e6ccb2]/70";
  const labelCls =
    "mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#e6ccb2]";

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="quick-booking-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          onMouseDown={(e) => {
            backdropDownRef.current = e.target === e.currentTarget;
          }}
          onClick={(e) => {
            if (backdropDownRef.current && e.target === e.currentTarget) {
              onClose();
            }
            backdropDownRef.current = false;
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ duration: 0.22, ease: "easeOut" }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-[#e6ccb2]/45 bg-gradient-to-b from-[#241b16] via-[#1c1613] to-[#14100d] shadow-2xl shadow-black/80 sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#c88a53]/25 p-5">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] px-3 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#1a110b]">
                    {currentShop.name}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c88a53]">
                    <Sparkles className="h-3 w-3" /> Hızlı & Esnaf Dostu
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-extrabold text-[#fdf8f5]">
                  Hızlı Randevu Ekle / Saat Kapat
                </h2>
                <p className="text-xs text-[#e6ccb2]/70">
                  Telefon/misafir randevularını 2 saniyede kaydedin veya ustanın saatini kapatın.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#c88a53]/30 bg-[#14100d] text-[#e6ccb2] transition hover:border-[#e6ccb2]/60 hover:text-[#fdf8f5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tabs */}
            <div className="grid grid-cols-2 gap-2 border-b border-[#c88a53]/20 bg-[#14100d] p-2">
              {[
                { id: "phone" as ModalTab, label: "Hızlı / Telefon Randevusu", icon: PhoneCall },
                { id: "block" as ModalTab, label: "Usta Saati Kapat (Mola / İzin)", icon: Lock },
              ].map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setTab(t.id);
                      setError("");
                    }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-xs transition sm:text-sm ${
                      active
                        ? "border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] font-black text-[#120b07] shadow-lg shadow-[#c88a53]/25"
                        : "border-transparent font-bold text-[#e6ccb2]/80 hover:border-[#c88a53]/30 hover:bg-[#1c1613] hover:text-[#fdf8f5]"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0 stroke-[2.5]" />
                    <span className="text-left font-bold leading-tight">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 pb-24">
              {tab === "phone" ? (
                <form id="phone-booking-form" onSubmit={handleSavePhoneBooking} className="space-y-4">
                  {/* Müşteri Bilgileri - Canlı Otomatik Tamamlama (Opsiyonel) */}
                  <CustomerAutocompleteFields
                    shopId={currentShop.slug}
                    fallbackAppointments={appointments}
                    nameValue={customerName}
                    phoneValue={customerPhone}
                    onNameChange={setCustomerName}
                    onPhoneChange={setCustomerPhone}
                    variant="modal"
                  />

                  {/* Çalışan / Koltuk */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className={labelCls}>
                        <Armchair className="h-3.5 w-3.5 text-[#c88a53]" /> Çalışan / Koltuk *
                      </label>
                      {selectedBarber && (
                        <span className="text-[11px] font-semibold text-[#c88a53]">
                          Seçili: {selectedBarber.name}
                        </span>
                      )}
                    </div>

                    {/* Hızlı İsim Arama / Süzme */}
                    <div className="relative mb-2">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#c88a53]/70" />
                      <input
                        type="text"
                        value={phoneBarberSearch}
                        onChange={(e) => setPhoneBarberSearch(e.target.value)}
                        placeholder="Çalışan adı yazarak filtrele... (Örn: Harun)"
                        className="w-full rounded-xl border border-[#c88a53]/25 bg-[#14100d] py-1.5 pl-8 pr-8 text-xs text-[#fdf8f5] placeholder-[#e6ccb2]/40 transition focus:border-[#c88a53] focus:outline-none"
                      />
                      {phoneBarberSearch && (
                        <button
                          type="button"
                          onClick={() => setPhoneBarberSearch("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#e6ccb2]/50 hover:text-[#fdf8f5]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {filteredPhoneBarbers.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#c88a53]/25 p-3 text-center text-xs text-[#e6ccb2]/60">
                        &quot;{phoneBarberSearch}&quot; ile eşleşen çalışan bulunamadı.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto pr-0.5">
                        {filteredPhoneBarbers.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setBarberId(b.id)}
                            className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                              barberId === b.id
                                ? "border-[#e6ccb2]/60 bg-[#c88a53]/20 text-[#fdf8f5] shadow-md shadow-[#c88a53]/15"
                                : "border-[#c88a53]/20 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/50"
                            }`}
                          >
                            <span className="flex items-center justify-between gap-1 font-extrabold">
                              <span>{b.name}</span>
                              {b.whatsappInstance?.trim() ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-black text-emerald-300"
                                  title={`Özel WhatsApp Hattı: ${b.whatsappInstance}`}
                                >
                                  WA
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-[11px] text-[#c88a53]">{b.chairName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Hizmet Seçimi */}
                  <div>
                    <label className={labelCls}>
                      <Scissors className="h-3.5 w-3.5 text-[#c88a53]" /> Hizmet Seçimi *
                    </label>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {services.map((s) => {
                        const active = serviceIds.includes(s.id);
                        const srvPrice = getServicePriceForBarber(s, selectedBarber);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => toggleService(s.id)}
                            className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                              active
                                ? "border-[#e6ccb2]/60 bg-[#c88a53]/20 text-[#fdf8f5]"
                                : "border-[#c88a53]/20 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/50"
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                  active
                                    ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] to-[#9a6334] text-[#1a110b]"
                                    : "border-[#c88a53]/35"
                                }`}
                              >
                                {active && <Check className="h-3 w-3 stroke-[3]" />}
                              </span>
                              <span className="font-bold">{s.name}</span>
                            </span>
                            {Number(srvPrice) > 0 ? (
                              <span className="shrink-0 font-extrabold text-[#c88a53]">
                                {srvPrice} TL
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Tarih */}
                  <div>
                    <label className={labelCls}>
                      <CalendarDays className="h-3.5 w-3.5 text-[#c88a53]" /> Tarih *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {/* Bugün */}
                      <button
                        type="button"
                        onClick={() => {
                          setDayId(todayStr);
                          setTime("");
                        }}
                        className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                          isPhoneDayToday
                            ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-md shadow-[#c88a53]/25"
                            : "border-[#c88a53]/25 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/55"
                        }`}
                      >
                        <CalendarDays className="h-4 w-4 shrink-0" />
                        <span>Bugün</span>
                      </button>

                      {/* Diğer Günler (Native Takvim Overlay) */}
                      <div
                        className={`relative overflow-hidden flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                          isPhoneOtherDaySelected
                            ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-md shadow-[#c88a53]/25"
                            : "border-[#c88a53]/25 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/55"
                        }`}
                      >
                        <CalendarDays className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {isPhoneOtherDaySelected
                            ? formatShortDateWithDay(strictDayId)
                            : "Diğer Günler"}
                        </span>
                        <input
                          type="date"
                          aria-label="Diğer Günler Takvim Seçimi"
                          min={todayStr}
                          value={isPhoneOtherDaySelected ? strictDayId : ""}
                          onClick={(e) => {
                            try {
                              e.currentTarget.showPicker?.();
                            } catch {
                              // iOS Safari / desteklemeyen tarayıcılar kendi yerel takvimini açar
                            }
                          }}
                          onChange={(e) => {
                            const val = (e.target.value || "").trim();
                            if (!val || val < todayStr) {
                              setDayId(todayStr);
                            } else {
                              setDayId(val);
                            }
                            setTime("");
                          }}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Saat */}
                  <div>
                    <label className={labelCls}>
                      <Clock className="h-3.5 w-3.5 text-[#c88a53]" /> Saat *
                    </label>
                    {isPhoneDayClosed ? (
                      <p className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3 text-xs font-bold text-rose-300">
                        Bu gün haftalık tatil olarak kapalı. Başka bir gün seçiniz.
                      </p>
                    ) : (
                      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                        {phoneSlots.map((slot) => {
                          const disabled = slot.state !== "available";
                          const active = time === slot.time;
                          return (
                            <button
                              key={slot.time}
                              type="button"
                              disabled={disabled}
                              onClick={() => setTime(slot.time)}
                              className={`rounded-lg border py-2 text-xs font-extrabold transition ${
                                active
                                  ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b]"
                                  : disabled
                                  ? "cursor-not-allowed border-[#c88a53]/10 bg-[#0d0a08] text-[#e6ccb2]/30 line-through"
                                  : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:border-emerald-400"
                              }`}
                              title={
                                slot.state === "break"
                                  ? "Mola"
                                  : slot.state === "booked"
                                  ? `Dolu: ${slot.bookedBy || ""}`
                                  : "Müsait"
                              }
                            >
                              {slot.time}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Müşteriye WhatsApp Onayı Gönder */}
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <MessageCircle className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#fdf8f5]">
                          Müşteriye WhatsApp onayı gönder
                        </div>
                        <p className="text-[10px] text-[#e6ccb2]/70 truncate">
                          Geçerli telefon girildiğinde tek tıkla iptal linki ile birlikte gider.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={sendWhatsAppConfirmation}
                      onClick={() => setSendWhatsAppConfirmation((v) => !v)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        sendWhatsAppConfirmation
                          ? "bg-emerald-500"
                          : "bg-[#261c16] ring-1 ring-[#c88a53]/40"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          sendWhatsAppConfirmation ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>

                  {/* Özet */}
                  <div className="flex items-center justify-between rounded-xl border border-[#c88a53]/30 bg-[#14100d] px-4 py-3 text-xs">
                    <span className="text-[#e6ccb2]/80">
                      {selectedServices.length} hizmet • {totalDuration || 0} dk
                      {time && ` • ${selectedDay.label} ${time}`}
                    </span>
                    {Number(totalPrice) > 0 ? (
                      <span className="bg-gradient-to-r from-[#fdf8f5] to-[#c88a53] bg-clip-text text-lg font-black text-transparent">
                        {totalPrice} TL
                      </span>
                    ) : null}
                  </div>
                </form>
              ) : (
                /* TAB 2: SADELEŞTİRİLMİŞ USTA SAATİ KAPATMA */
                <form id="block-form" onSubmit={handleSaveBlock} className="space-y-4">
                  {/* Usta / Koltuk */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className={labelCls}>
                        <Armchair className="h-3.5 w-3.5 text-[#c88a53]" /> Saati Kapatılacak Usta / Koltuk *
                      </label>
                      {blockBarberId && (
                        <span className="text-[11px] font-semibold text-[#c88a53]">
                          Seçili: {realBarbers.find((b) => b.id === blockBarberId)?.name}
                        </span>
                      )}
                    </div>

                    {/* Hızlı İsim Arama / Süzme */}
                    <div className="relative mb-2">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#c88a53]/70" />
                      <input
                        type="text"
                        value={blockBarberSearch}
                        onChange={(e) => setBlockBarberSearch(e.target.value)}
                        placeholder="Usta adı yazarak filtrele... (Örn: Harun)"
                        className="w-full rounded-xl border border-[#c88a53]/25 bg-[#14100d] py-1.5 pl-8 pr-8 text-xs text-[#fdf8f5] placeholder-[#e6ccb2]/40 transition focus:border-[#c88a53] focus:outline-none"
                      />
                      {blockBarberSearch && (
                        <button
                          type="button"
                          onClick={() => setBlockBarberSearch("")}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#e6ccb2]/50 hover:text-[#fdf8f5]"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    {filteredBlockBarbers.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#c88a53]/25 p-3 text-center text-xs text-[#e6ccb2]/60">
                        &quot;{blockBarberSearch}&quot; ile eşleşen çalışan bulunamadı.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto pr-0.5">
                        {filteredBlockBarbers.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setBlockBarberId(b.id)}
                            className={`rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                              blockBarberId === b.id
                                ? "border-[#e6ccb2]/60 bg-[#c88a53]/20 text-[#fdf8f5]"
                                : "border-[#c88a53]/20 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/50"
                            }`}
                          >
                            <span className="flex items-center justify-between gap-1 font-extrabold">
                              <span>{b.name}</span>
                              {b.whatsappInstance?.trim() ? (
                                <span
                                  className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-black text-emerald-300"
                                  title={`Özel WhatsApp Hattı: ${b.whatsappInstance}`}
                                >
                                  WA
                                </span>
                              ) : null}
                            </span>
                            <span className="block text-[11px] text-[#c88a53]">{b.chairName}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Tarih */}
                  <div>
                    <label className={labelCls}>
                      <CalendarDays className="h-3.5 w-3.5 text-[#c88a53]" /> Tarih *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {/* Bugün */}
                      <button
                        type="button"
                        onClick={() => {
                          setBlockDayId(todayStr);
                          setBlockStart("");
                          setBlockEnd("");
                        }}
                        className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                          isBlockDayToday
                            ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-md shadow-[#c88a53]/25"
                            : "border-[#c88a53]/25 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/55"
                        }`}
                      >
                        <CalendarDays className="h-4 w-4 shrink-0" />
                        <span>Bugün</span>
                      </button>

                      {/* Diğer Günler (Native Takvim Overlay) */}
                      <div
                        className={`relative overflow-hidden flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-extrabold transition cursor-pointer ${
                          isBlockOtherDaySelected
                            ? "border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-md shadow-[#c88a53]/25"
                            : "border-[#c88a53]/25 bg-[#14100d] text-[#e6ccb2]/85 hover:border-[#c88a53]/55"
                        }`}
                      >
                        <CalendarDays className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {isBlockOtherDaySelected
                            ? formatShortDateWithDay(strictBlockDayId)
                            : "Diğer Günler"}
                        </span>
                        <input
                          type="date"
                          aria-label="Kapatılacak Diğer Günler Takvim Seçimi"
                          min={todayStr}
                          value={isBlockOtherDaySelected ? strictBlockDayId : ""}
                          onClick={(e) => {
                            try {
                              e.currentTarget.showPicker?.();
                            } catch {
                              // iOS Safari / desteklemeyen tarayıcılar kendi yerel takvimini açar
                            }
                          }}
                          onChange={(e) => {
                            const val = (e.target.value || "").trim();
                            if (!val || val < todayStr) {
                              setBlockDayId(todayStr);
                            } else {
                              setBlockDayId(val);
                            }
                            setBlockStart("");
                            setBlockEnd("");
                          }}
                          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Tek Tuş: Tüm Günü Kapat */}
                  <button
                    type="button"
                    onClick={() => setFullDay((v) => !v)}
                    className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-xs font-bold transition ${
                      fullDay
                        ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                        : "border-[#c88a53]/30 bg-[#14100d] text-[#e6ccb2] hover:border-[#c88a53]/60"
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Sun className="h-4 w-4 text-[#c88a53]" />
                      Tüm Günü Kapat ({shopSettings.openTime} - {shopSettings.closeTime})
                    </span>
                    <span
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                        fullDay ? "bg-rose-500" : "bg-[#261c16] ring-1 ring-[#c88a53]/40"
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                          fullDay ? "translate-x-4" : "translate-x-1"
                        }`}
                      />
                    </span>
                  </button>

                  {/* Belirli Saat Seçimi (Tüm gün seçili değilse) */}
                  {!fullDay && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className={labelCls}>
                          <Clock className="h-3.5 w-3.5 text-[#c88a53]" /> Başlangıç Saati
                        </label>
                        <select
                          value={blockStart}
                          onChange={(e) => {
                            setBlockStart(e.target.value);
                            const startM = timeToMinutes(e.target.value);
                            setBlockEnd(
                              minutesToTime(
                                startM + Math.max(15, shopSettings.slotInterval || 30)
                              )
                            );
                          }}
                          className={inputCls}
                        >
                          <option value="">Seçiniz</option>
                          {blockSlots
                            .filter((s) => s.state !== "break")
                            .map((s) => (
                              <option key={s.time} value={s.time}>
                                {s.time}
                                {s.state === "booked" ? " (dolu)" : ""}
                              </option>
                            ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>
                          <Clock className="h-3.5 w-3.5 text-[#c88a53]" /> Bitiş Saati
                        </label>
                        <select
                          value={blockEnd}
                          onChange={(e) => setBlockEnd(e.target.value)}
                          disabled={!blockStart}
                          className={`${inputCls} disabled:opacity-50`}
                        >
                          {!blockStart && <option value="">Önce başlangıç seçin</option>}
                          {blockEndOptions.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Sade Not Alanı (Opsiyonel / Varsayılan "Özel İzin / Kapalı") */}
                  <div>
                    <div className="flex items-center justify-between">
                      <label className={labelCls}>
                        <Lock className="h-3.5 w-3.5 text-[#c88a53]" /> Kısa Not / Neden
                      </label>
                      <span className="text-[10px] text-[#e6ccb2]/50">İsteğe Bağlı (Varsayılan: Özel İzin / Kapalı)</span>
                    </div>
                    <input
                      type="text"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      placeholder="Özel İzin / Kapalı (veya Cuma Namazı, Yemek vb.)"
                      className={inputCls}
                    />
                  </div>

                  <p className="rounded-xl border border-[#c88a53]/20 bg-[#14100d] p-3 text-[11px] leading-relaxed text-[#e6ccb2]/70">
                    Kapatılan saatler Günlük Randevu Akışı&apos;nda kilitli kart olarak
                    görünür ve müşteri vitrininde (/?shop={currentShop.slug}) DOLU olarak
                    kapanır. İstenildiğinde tek tıkla &ldquo;Kilidi Aç&rdquo; butonuyla geri açılabilir.
                  </p>
                </form>
              )}

              {error && (
                <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs font-bold text-rose-300">
                  {error}
                </div>
              )}
            </div>

            {/* Footer — Her Zaman Sabit Alt Çubuk */}
            <div className="sticky bottom-0 z-20 flex items-center justify-end gap-2 border-t border-[#c88a53]/25 bg-[#14100d]/95 p-4 backdrop-blur-md">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-[#c88a53]/30 bg-[#1c1613] px-4 py-2.5 text-xs font-bold text-[#e6ccb2] hover:text-[#fdf8f5]"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                form={tab === "phone" ? "phone-booking-form" : "block-form"}
                className="inline-flex items-center gap-2 rounded-xl border border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] px-5 py-2.5 text-xs font-black text-[#1a110b] shadow-lg shadow-[#c88a53]/30 transition hover:brightness-110 active:scale-95"
              >
                {tab === "phone" ? (
                  <>
                    <Save className="h-4 w-4" /> Hemen Randevu Ekle
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4" /> Saati Kapat
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
