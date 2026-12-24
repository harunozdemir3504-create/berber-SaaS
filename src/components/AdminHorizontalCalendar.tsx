"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, CalendarOff, Clock, Lock, Move, X, Zap } from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import {
  parseCloseTimeToMinutes,
  resolveBarberActiveDays,
  resolveBarberWorkingHours,
  resolveDayMetadata,
  type Appointment,
  type Barber,
  type ShopSettings,
} from "@/data/mockData";

export interface BarberPastelPalette {
  headerBg: string;
  headerBorder: string;
  headerText: string;
  blockBg: string;
  blockBorder: string;
  blockTitle: string;
  blockSub: string;
}

// Aydınlık Mod: Her ustaya özel yumuşak pastel renk temaları
export const BARBER_PASTEL_THEMES: BarberPastelPalette[] = [
  // 1. Usta: Sıcak Bej / Taupe
  {
    headerBg: "#D6C7BC",
    headerBorder: "#C3B1A4",
    headerText: "#29201B",
    blockBg: "#EDE5DF",
    blockBorder: "#C7B5A7",
    blockTitle: "#1F1713",
    blockSub: "#57463D",
  },
  // 2. Usta: Açık Buz Mavisi
  {
    headerBg: "#A7D3EC",
    headerBorder: "#87C0E1",
    headerText: "#0C3B5E",
    blockBg: "#E0F2FE",
    blockBorder: "#7DD3FC",
    blockTitle: "#0C4A6E",
    blockSub: "#0369A1",
  },
  // 3. Usta: Pastel Nane Yeşili
  {
    headerBg: "#B5E4CA",
    headerBorder: "#90D3AE",
    headerText: "#064E3B",
    blockBg: "#DCFCE7",
    blockBorder: "#86EFAC",
    blockTitle: "#064E3B",
    blockSub: "#047857",
  },
  // 4. Usta: Pastel Lavanta
  {
    headerBg: "#D3C5FA",
    headerBorder: "#BBA7F6",
    headerText: "#2E1065",
    blockBg: "#EDE9FE",
    blockBorder: "#C4B5FD",
    blockTitle: "#2E1065",
    blockSub: "#5B21B6",
  },
  // 5. Usta: Pastel Şeftali / Gül
  {
    headerBg: "#F6C8D2",
    headerBorder: "#EDA9B8",
    headerText: "#4C0519",
    blockBg: "#FFE4E6",
    blockBorder: "#FDA4AF",
    blockTitle: "#881337",
    blockSub: "#BE123C",
  },
  // 6. Usta: Pastel Kum / Kehribar
  {
    headerBg: "#F0D6A7",
    headerBorder: "#E4C181",
    headerText: "#451A03",
    blockBg: "#FEF3C7",
    blockBorder: "#FCD34D",
    blockTitle: "#78350F",
    blockSub: "#92400E",
  },
];

// Gece Modu: Eski VIP koyu bronz / koyu safir / koyu zümrüt renk temaları
export const BARBER_DARK_THEMES: BarberPastelPalette[] = [
  // 1. Usta: VIP Bronz / Altın
  {
    headerBg: "#261d16",
    headerBorder: "rgba(223,195,158,0.35)",
    headerText: "#dfc39e",
    blockBg: "#211913",
    blockBorder: "rgba(223,195,158,0.45)",
    blockTitle: "#fdf8f5",
    blockSub: "#dfc39e",
  },
  // 2. Usta: Gece Safir Mavisi
  {
    headerBg: "#132230",
    headerBorder: "rgba(125,211,252,0.3)",
    headerText: "#7dd3fc",
    blockBg: "#111f2c",
    blockBorder: "rgba(56,189,248,0.4)",
    blockTitle: "#f0f9ff",
    blockSub: "#7dd3fc",
  },
  // 3. Usta: Koyu Zümrüt
  {
    headerBg: "#10241c",
    headerBorder: "rgba(110,231,183,0.3)",
    headerText: "#6ee7b7",
    blockBg: "#0e1f18",
    blockBorder: "rgba(52,211,153,0.4)",
    blockTitle: "#ecfdf5",
    blockSub: "#6ee7b7",
  },
  // 4. Usta: Koyu Lavanta
  {
    headerBg: "#1e1730",
    headerBorder: "rgba(196,181,253,0.3)",
    headerText: "#c4b5fd",
    blockBg: "#1a1429",
    blockBorder: "rgba(167,139,250,0.4)",
    blockTitle: "#f5f3ff",
    blockSub: "#c4b5fd",
  },
  // 5. Usta: Koyu Bordo / Gül
  {
    headerBg: "#2b151c",
    headerBorder: "rgba(253,164,175,0.3)",
    headerText: "#fda4af",
    blockBg: "#241218",
    blockBorder: "rgba(251,113,133,0.4)",
    blockTitle: "#fff1f2",
    blockSub: "#fda4af",
  },
  // 6. Usta: Koyu Kehribar
  {
    headerBg: "#261d12",
    headerBorder: "rgba(252,211,77,0.3)",
    headerText: "#fcd34d",
    blockBg: "#20180f",
    blockBorder: "rgba(251,191,36,0.4)",
    blockTitle: "#fffbeb",
    blockSub: "#fcd34d",
  },
];

interface AdminHorizontalCalendarProps {
  allBarbers: Barber[];
  visibleBarbers: Barber[];
  shopSettings: ShopSettings;
  dayAppointments: Appointment[];
  customerSearchQuery: string;
  selectedDateIso: string;
  todayIso: string;
  isSelectedDateToday: boolean;
  nowMinutes: number;
  onSelectAppointment: (apt: Appointment) => void;
  onSelectEmptySlot: (barberId: string, slotTime: string) => void;
  onRequestMoveAppointment?: (
    apt: Appointment,
    targetBarberId: string,
    targetTime: string
  ) => void;
  onOpenReschedulePicker?: (apt: Appointment) => void;
}

const SLOT_ROW_HEIGHT = 56; // 30 dk = 56px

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

interface PositionedBlock {
  apt: Appointment;
  topPx: number;
  heightPx: number;
  lane: number;
  lanes: number;
}

export default function AdminHorizontalCalendar({
  allBarbers,
  visibleBarbers,
  shopSettings,
  dayAppointments,
  customerSearchQuery,
  selectedDateIso,
  todayIso,
  isSelectedDateToday,
  nowMinutes,
  onSelectAppointment,
  onSelectEmptySlot,
  onRequestMoveAppointment,
  onOpenReschedulePicker,
}: AdminHorizontalCalendarProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  // Basılı tutarak (Long-Press) veya sürükle-bırak ile saat taşıma state'i
  const [movingApt, setMovingApt] = useState<Appointment | null>(null);
  const [draggedApt, setDraggedApt] = useState<Appointment | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTriggeredRef = useRef<boolean>(false);
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null);

  // Tarih değiştiğinde taşıma modunu temizle
  useEffect(() => {
    setMovingApt(null);
    setDraggedApt(null);
    setDragOverKey(null);
  }, [selectedDateIso]);

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    pointerStartRef.current = null;
  };

  const startLongPress = (
    apt: Appointment,
    clientX: number,
    clientY: number
  ) => {
    if (apt.isBlockedSlot) return;
    cancelLongPress();
    longPressTriggeredRef.current = false;
    pointerStartRef.current = { x: clientX, y: clientY };
    longPressTimerRef.current = setTimeout(() => {
      longPressTriggeredRef.current = true;
      setMovingApt(apt);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(25);
        } catch {
          // ignore vibrate error
        }
      }
    }, 420);
  };

  const handlePointerMoveCheck = (clientX: number, clientY: number) => {
    if (!pointerStartRef.current) return;
    const dx = Math.abs(clientX - pointerStartRef.current.x);
    const dy = Math.abs(clientY - pointerStartRef.current.y);
    if (dx > 10 || dy > 10) {
      cancelLongPress();
    }
  };

  const isPastDay = Boolean(
    selectedDateIso && todayIso && selectedDateIso < todayIso
  );

  // Ustanın sabit renk indeksini bul (tek usta filtrelense bile kendi rengini korur)
  const barberPaletteMap = useMemo(() => {
    const palettes = isDark ? BARBER_DARK_THEMES : BARBER_PASTEL_THEMES;
    const map = new Map<string, BarberPastelPalette>();
    allBarbers.forEach((b, idx) => {
      map.set(b.id, palettes[idx % palettes.length]);
    });
    return map;
  }, [allBarbers, isDark]);

  // İptal / gelmedi hariç aktif çizelge kayıtları + müşteri arama filtresi
  const activeDayRecords = useMemo(() => {
    const q = customerSearchQuery.trim().toLocaleLowerCase("tr-TR");
    const qDigits = customerSearchQuery.replace(/\D/g, "");

    return dayAppointments.filter((a) => {
      if (a.status === "cancelled" || a.status === "no_show") return false;
      if (!q && !qDigits) return true;
      if (a.isBlockedSlot) return false;
      const nameMatch =
        q.length > 0 &&
        (a.customerName || "").toLocaleLowerCase("tr-TR").includes(q);
      const phoneMatch =
        qDigits.length >= 2 &&
        (a.customerPhone || "").replace(/\D/g, "").includes(qDigits);
      return nameMatch || phoneMatch;
    });
  }, [dayAppointments, customerSearchQuery]);

  // Seçili gün bilgisi ve dükkanın/aktif ustaların o gün açık olup olmadığı kontrolü
  const selectedDayMeta = useMemo(
    () => resolveDayMetadata(selectedDateIso || todayIso),
    [selectedDateIso, todayIso]
  );

  const activeBarbersForDay = useMemo(() => {
    const targetList = visibleBarbers.length > 0 ? visibleBarbers : allBarbers;
    return targetList.filter((b) =>
      resolveBarberActiveDays(b, shopSettings).includes(
        selectedDayMeta.dayOfWeek
      )
    );
  }, [visibleBarbers, allBarbers, shopSettings, selectedDayMeta.dayOfWeek]);

  const isShopClosedForSelectedDay = useMemo(() => {
    const shopClosed = Array.isArray(shopSettings?.closedDays)
      ? shopSettings.closedDays.includes(selectedDayMeta.dayOfWeek)
      : false;
    return shopClosed && activeBarbersForDay.length === 0;
  }, [shopSettings?.closedDays, selectedDayMeta.dayOfWeek, activeBarbersForDay.length]);

  // Dükkan ve seçili günde aktif ustaların gerçek workingHours aralığına göre 30 dakikalık satırlar
  const { timeSlots, gridStartMinutes } = useMemo(() => {
    const shopOpenStr = shopSettings?.openTime || "09:00";
    const shopCloseStr = shopSettings?.closeTime || "21:00";

    const barbersForRange =
      activeBarbersForDay.length > 0 ? activeBarbersForDay : visibleBarbers;

    let minOpenM: number;
    let maxCloseM: number;

    if (barbersForRange.length > 0) {
      minOpenM = Infinity;
      maxCloseM = 0;
      barbersForRange.forEach((b) => {
        const resolved = resolveBarberWorkingHours(b, shopSettings);
        const openM = timeToMinutes(resolved.openTime);
        const closeM = parseCloseTimeToMinutes(
          resolved.closeTime,
          resolved.openTime
        );
        if (openM < minOpenM) minOpenM = openM;
        if (closeM > maxCloseM) maxCloseM = closeM;
      });
    } else {
      minOpenM = timeToMinutes(shopOpenStr);
      maxCloseM = parseCloseTimeToMinutes(shopCloseStr, shopOpenStr);
    }

    if (!Number.isFinite(minOpenM)) {
      minOpenM = timeToMinutes(shopOpenStr);
    }
    if (maxCloseM <= minOpenM) {
      maxCloseM = parseCloseTimeToMinutes(shopCloseStr, shopOpenStr);
    }

    // O gün çalışma saati dışında önceden girilmiş randevu varsa tabloyu güvenli genişlet (hiçbir randevu gizlenmesin)
    activeDayRecords.forEach((apt) => {
      const startM = timeToMinutes(apt.appointment_time || apt.time);
      const dur = Math.max(30, Number(apt.totalDuration) || 30);
      const slotSpan = Math.max(1, Math.ceil(dur / 30));
      const endM = Math.min(24 * 60, startM + slotSpan * 30);
      if (startM < minOpenM) minOpenM = startM;
      if (endM > maxCloseM) maxCloseM = endM;
    });

    const alignedStart = Math.max(0, Math.floor(minOpenM / 30) * 30);
    const alignedEnd = Math.min(
      24 * 60,
      Math.max(alignedStart + 30, Math.ceil(maxCloseM / 30) * 30)
    );

    const slots: string[] = [];
    for (let m = alignedStart; m <= alignedEnd - 30; m += 30) {
      slots.push(minutesToTime(m));
    }

    return {
      timeSlots: slots,
      gridStartMinutes: alignedStart,
    };
  }, [shopSettings, activeBarbersForDay, visibleBarbers, activeDayRecords]);

  // Randevuları ustaların sütunlarına dağıt ve aynı ustada çakışma varsa yan yana böl
  const blocksByBarberId = useMemo(() => {
    const grouped = new Map<string, Appointment[]>();
    visibleBarbers.forEach((b) => grouped.set(b.id, []));

    const fallbackBarberId = visibleBarbers[0]?.id;

    activeDayRecords.forEach((apt) => {
      // Tüm ustalar için genel kapatılan mola kaydıysa ("any" + isBlockedSlot) görünür tüm sütunlara koy
      if (apt.isBlockedSlot && (!apt.barberId || apt.barberId === "any")) {
        visibleBarbers.forEach((b) => {
          grouped.get(b.id)?.push(apt);
        });
        return;
      }

      let targetId = apt.barberId;
      if (!grouped.has(targetId)) {
        const matchedByName = allBarbers.find(
          (b) =>
            apt.barberName &&
            apt.barberName.toLowerCase().includes(b.name.toLowerCase())
        );
        if (matchedByName && grouped.has(matchedByName.id)) {
          targetId = matchedByName.id;
        } else if (
          (!apt.barberId || apt.barberId === "any") &&
          fallbackBarberId
        ) {
          targetId = fallbackBarberId;
        } else {
          return;
        }
      }
      grouped.get(targetId)?.push(apt);
    });

    const positionedMap = new Map<string, PositionedBlock[]>();
    const totalGridHeightPx = timeSlots.length * SLOT_ROW_HEIGHT;

    grouped.forEach((list, bId) => {
      const sorted = [...list]
        .map((apt) => {
          const startM = timeToMinutes(apt.appointment_time || apt.time);
          const duration = Math.max(15, Number(apt.totalDuration) || 30);
          const slotCount = Math.max(1, Math.ceil(duration / 30));
          const endM = startM + slotCount * 30;
          return { apt, startM, endM, slotCount };
        })
        .sort((a, b) => a.startM - b.startM || b.endM - a.endM);

      const positioned: PositionedBlock[] = [];
      let cluster: {
        apt: Appointment;
        startM: number;
        endM: number;
        slotCount: number;
        lane: number;
      }[] = [];
      let laneEnds: number[] = [];
      let clusterEnd = -1;

      const flush = () => {
        const lanes = Math.max(1, laneEnds.length);
        cluster.forEach((c) => {
          const rawTop =
            ((c.startM - gridStartMinutes) / 30) * SLOT_ROW_HEIGHT;
          const topPx = Math.max(0, rawTop);
          const rawHeight = c.slotCount * SLOT_ROW_HEIGHT;
          const heightPx = Math.max(
            28,
            Math.min(rawHeight, totalGridHeightPx - topPx)
          );
          positioned.push({
            apt: c.apt,
            topPx,
            heightPx,
            lane: c.lane,
            lanes,
          });
        });
        cluster = [];
        laneEnds = [];
      };

      sorted.forEach((item) => {
        if (cluster.length > 0 && item.startM >= clusterEnd) flush();
        let lane = laneEnds.findIndex((end) => end <= item.startM);
        if (lane === -1) {
          lane = laneEnds.length;
          laneEnds.push(item.endM);
        } else {
          laneEnds[lane] = item.endM;
        }
        cluster.push({ ...item, lane });
        clusterEnd = Math.max(
          cluster.length === 1 ? item.endM : clusterEnd,
          item.endM
        );
      });
      if (cluster.length > 0) flush();

      positionedMap.set(bId, positioned);
    });

    return positionedMap;
  }, [
    visibleBarbers,
    allBarbers,
    activeDayRecords,
    timeSlots.length,
    gridStartMinutes,
  ]);

  const currentSlotTime = useMemo(() => {
    if (!isSelectedDateToday) return null;
    for (const slot of timeSlots) {
      const m = timeToMinutes(slot);
      if (nowMinutes >= m && nowMinutes < m + 30) {
        return slot;
      }
    }
    return null;
  }, [isSelectedDateToday, timeSlots, nowMinutes]);

  const borderColor = isDark ? "rgba(255,255,255,0.08)" : "#E2E8F0";
  const surfaceBg = isDark ? "#141416" : "#FFFFFF";
  const stickyHeaderBg = isDark ? "#101012" : "#F8FAFC";
  const pastCellBg = isDark ? "rgba(0,0,0,0.32)" : "#F8FAFC";

  if (visibleBarbers.length === 0) {
    return (
      <div
        style={{ backgroundColor: surfaceBg, borderColor }}
        className="admin-light-keep rounded-2xl border p-6 text-center text-xs font-semibold text-[#64748B] dark:text-stone-400"
      >
        Görüntülenecek aktif personel bulunamadı.
      </div>
    );
  }

  if (isShopClosedForSelectedDay && activeDayRecords.length === 0) {
    return (
      <div
        style={{ backgroundColor: surfaceBg, borderColor }}
        className="admin-light-keep flex flex-col items-center justify-center gap-2 rounded-2xl border px-6 py-12 text-center shadow-sm"
      >
        <div
          style={{
            backgroundColor: isDark ? "rgba(244,63,94,0.14)" : "#FFF1F2",
            color: isDark ? "#fda4af" : "#E11D48",
          }}
          className="admin-light-keep flex h-12 w-12 items-center justify-center rounded-2xl"
        >
          <CalendarOff className="h-6 w-6" />
        </div>
        <p
          className={`text-sm font-extrabold ${
            isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
          }`}
        >
          Bu gün için dükkan kapalı
        </p>
        <p
          className={`max-w-xs text-xs font-medium ${
            isDark ? "text-stone-400" : "text-[#64748B]"
          }`}
        >
          {selectedDayMeta.fullDate} haftalık tatil günü olarak ayarlıdır.
          Çalışma günlerini Ayarlar &gt; Çalışma Saatleri bölümünden
          güncelleyebilirsiniz.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* Dükkan bu gün kapalıysa ancak önceden kayıtlı randevu varsa bilgi şeridi göster */}
      {isShopClosedForSelectedDay && activeDayRecords.length > 0 && (
        <div
          style={
            isDark
              ? {
                  backgroundColor: "rgba(244,63,94,0.12)",
                  borderColor: "rgba(244,63,94,0.3)",
                  color: "#fda4af",
                }
              : {
                  backgroundColor: "#FFF1F2",
                  borderColor: "#FECDD3",
                  color: "#9F1239",
                }
          }
          className="admin-light-keep flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold"
        >
          <CalendarOff className="h-4 w-4 shrink-0" />
          <span>
            Bu gün için dükkan kapalı (önceden kayıtlı {activeDayRecords.length}{" "}
            kayıt görüntüleniyor).
          </span>
        </div>
      )}
      {/* Basılı Tutarak Taşıma Modu Aktif Bandı */}
      {movingApt && (
        <div
          style={
            isDark
              ? {
                  backgroundColor: "#261c12",
                  borderColor: "rgba(223,195,158,0.5)",
                  color: "#fdf8f5",
                }
              : {
                  backgroundColor: "#ECFDF5",
                  borderColor: "#10B981",
                  color: "#064E3B",
                }
          }
          className="admin-light-keep flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-sm"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Move className="h-4 w-4 shrink-0 text-[#10B981] dark:text-[#dfc39e]" />
            <span className="truncate font-extrabold">
              {movingApt.customerName} ({movingApt.time}) taşınıyor — Yeni saate veya başka usta sütununa dokunun
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenReschedulePicker && (
              <button
                type="button"
                onClick={() => {
                  const target = movingApt;
                  setMovingApt(null);
                  onOpenReschedulePicker(target);
                }}
                style={
                  isDark
                    ? { backgroundColor: "#dfc39e", color: "#1a110b" }
                    : { backgroundColor: "#10B981", color: "#FFFFFF" }
                }
                className="admin-light-keep inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold cursor-pointer"
              >
                <Clock className="h-3 w-3" />
                <span>Saat Seç</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMovingApt(null)}
              style={
                isDark
                  ? { backgroundColor: "rgba(255,255,255,0.1)", color: "#fdf8f5" }
                  : { backgroundColor: "#FFFFFF", color: "#334155", borderColor: "#CBD5E1" }
              }
              className="admin-light-keep inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer"
            >
              <X className="h-3 w-3" />
              <span>Vazgeç</span>
            </button>
          </div>
        </div>
      )}

      {/* Birden fazla usta varsa mobilde yatay kaydırma bilgi şeridi */}
      {visibleBarbers.length > 1 && (
        <div
          style={
            isDark
              ? {
                  backgroundColor: "rgba(223,195,158,0.08)",
                  borderColor: "rgba(223,195,158,0.22)",
                  color: "#dfc39e",
                }
              : {
                  backgroundColor: "#EFF6FF",
                  borderColor: "#DBEAFE",
                  color: "#1E40AF",
                }
          }
          className="admin-light-keep flex sm:hidden items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          <span>⇆ Tabloyu sağa kaydırın • Taşımak için randevuya basılı tutun</span>
        </div>
      )}

      {/* Yatay Kaydırılabilir Çoklu-Usta Grid Konteyneri */}
      <div
        style={{
          backgroundColor: surfaceBg,
          borderColor,
          WebkitOverflowScrolling: "touch",
        }}
        className="admin-light-keep relative w-full overflow-x-auto overscroll-x-contain rounded-2xl border shadow-sm"
      >
        <div className="inline-flex min-w-full align-top">
          {/* SOL SABİT SAAT SÜTUNU (position: sticky; left: 0) */}
          <div
            style={{
              backgroundColor: surfaceBg,
              borderColor,
            }}
            className="admin-light-keep sticky left-0 z-20 w-[56px] sm:w-[68px] shrink-0 select-none border-r"
          >
            {/* Köşe Başlığı */}
            <div
              style={{
                height: 44,
                backgroundColor: stickyHeaderBg,
                borderColor,
                color: isDark ? "#a8a29e" : "#475569",
              }}
              className="admin-light-keep flex items-center justify-center border-b text-[11px] font-extrabold uppercase tracking-wide"
            >
              Saat
            </div>

            {/* 30 Dakikalık Saat Satırları */}
            {timeSlots.map((slotTime) => {
              const isNow = currentSlotTime === slotTime;
              const isHalfHour = slotTime.endsWith(":30");
              const isSlotPast =
                isPastDay ||
                (isSelectedDateToday && timeToMinutes(slotTime) + 30 <= nowMinutes);
              return (
                <div
                  key={`time-label-${slotTime}`}
                  style={{
                    height: SLOT_ROW_HEIGHT,
                    backgroundColor: isNow
                      ? isDark
                        ? "rgba(16,185,129,0.16)"
                        : "#ECFDF5"
                      : isSlotPast
                      ? pastCellBg
                      : surfaceBg,
                    borderColor,
                    color: isNow
                      ? isDark
                        ? "#34d399"
                        : "#059669"
                      : isSlotPast
                      ? isDark
                        ? "#57534e"
                        : "#94A3B8"
                      : isHalfHour
                      ? isDark
                        ? "#78716c"
                        : "#64748B"
                      : isDark
                      ? "#e7e5e4"
                      : "#0F172A",
                  }}
                  className="admin-light-keep relative flex items-center justify-center border-b font-mono text-[11px] sm:text-xs font-bold"
                >
                  {isNow && (
                    <span
                      style={{ backgroundColor: "#10B981" }}
                      className="absolute left-0 top-0 bottom-0 w-1"
                    />
                  )}
                  <span>{slotTime}</span>
                </div>
              );
            })}
          </div>

          {/* SAĞ PERSONEL SÜTUNLARI */}
          {visibleBarbers.map((barber, idx) => {
            const palettes = isDark ? BARBER_DARK_THEMES : BARBER_PASTEL_THEMES;
            const palette =
              barberPaletteMap.get(barber.id) ||
              palettes[idx % palettes.length];
            const blocks = blocksByBarberId.get(barber.id) || [];
            const isSingleVisible = visibleBarbers.length === 1;

            return (
              <div
                key={barber.id}
                style={{ borderColor, backgroundColor: surfaceBg }}
                className={`admin-light-keep relative flex-1 border-r last:border-r-0 ${
                  isSingleVisible
                    ? "min-w-[240px]"
                    : "min-w-[152px] sm:min-w-[195px]"
                }`}
              >
                {/* Usta Sütun Başlığı (Aydınlık Pastel / Gece VIP Koyu Tema) */}
                <div
                  style={{
                    height: 44,
                    backgroundColor: palette.headerBg,
                    borderColor: palette.headerBorder,
                    color: palette.headerText,
                  }}
                  className="admin-light-keep flex items-center justify-center border-b px-2 text-center"
                >
                  <span className="truncate text-xs sm:text-[13px] font-extrabold tracking-tight">
                    {barber.name.replace(/\s*\(.*?\)/, "")}
                  </span>
                </div>

                {/* Saat Hücreleri + Randevu Blokları Katmanı */}
                <div
                  className="relative w-full"
                  style={{ height: timeSlots.length * SLOT_ROW_HEIGHT }}
                >
                  {/* Boş Saat Hücreleri (Geçmiş saatler kilitlidir, tıklanamaz!) */}
                  {timeSlots.map((slotTime) => {
                    const isNow = currentSlotTime === slotTime;
                    const isSlotPast =
                      isPastDay ||
                      (isSelectedDateToday &&
                        timeToMinutes(slotTime) + 30 <= nowMinutes);
                    const cellKey = `${barber.id}:${slotTime}`;
                    const isDropHighlight = dragOverKey === cellKey;
                    const isMoveTargetReady = Boolean(movingApt) && !isSlotPast;

                    return (
                      <button
                        key={`empty-${cellKey}`}
                        type="button"
                        disabled={isSlotPast}
                        onClick={() => {
                          if (isSlotPast) return;
                          if (movingApt && onRequestMoveAppointment) {
                            const target = movingApt;
                            setMovingApt(null);
                            onRequestMoveAppointment(
                              target,
                              barber.id,
                              slotTime
                            );
                            return;
                          }
                          onSelectEmptySlot(barber.id, slotTime);
                        }}
                        onDragOver={(e) => {
                          if (isSlotPast || !draggedApt) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          if (dragOverKey !== cellKey) {
                            setDragOverKey(cellKey);
                          }
                        }}
                        onDragLeave={() => {
                          if (dragOverKey === cellKey) {
                            setDragOverKey(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragOverKey(null);
                          if (isSlotPast || !draggedApt) return;
                          const target = draggedApt;
                          setDraggedApt(null);
                          onRequestMoveAppointment?.(
                            target,
                            barber.id,
                            slotTime
                          );
                        }}
                        aria-label={
                          isSlotPast
                            ? `${barber.name} ${slotTime} geçmiş saat`
                            : movingApt
                            ? `${movingApt.customerName} randevusunu ${slotTime} saatine taşı`
                            : `${barber.name} ${slotTime} randevu ekle`
                        }
                        style={{
                          height: SLOT_ROW_HEIGHT,
                          borderColor,
                          backgroundColor: isDropHighlight
                            ? isDark
                              ? "rgba(16,185,129,0.22)"
                              : "#D1FAE5"
                            : isSlotPast
                            ? pastCellBg
                            : isNow
                            ? isDark
                              ? "rgba(16,185,129,0.08)"
                              : "#F0FDF4"
                            : surfaceBg,
                        }}
                        className={`admin-light-keep block w-full border-b text-left transition-colors ${
                          isSlotPast
                            ? "cursor-not-allowed opacity-60"
                            : isMoveTargetReady
                            ? "cursor-pointer hover:bg-emerald-500/15"
                            : "cursor-pointer hover:bg-[#F8FAFC] dark:hover:bg-white/[0.03] active:bg-emerald-500/10"
                        }`}
                      />
                    );
                  })}

                  {/* Dolu Randevu Blokları (Süreye göre 30 dk slotlarını kaplar) */}
                  {blocks.map(({ apt, topPx, heightPx, lane, lanes }) => {
                    const isBlocked = Boolean(apt.isBlockedSlot);
                    const isPending = apt.status === "pending";
                    const isCompleted = apt.status === "completed";
                    const isBeingMoved = movingApt?.id === apt.id;
                    const servicesLabel = isBlocked
                      ? apt.blockReason || "Saat Kapalı"
                      : (apt.services || []).map((s) => s.name).join(" + ") ||
                        "Randevu";

                    const leftCss =
                      lanes > 1
                        ? `calc(${(lane / lanes) * 100}% + 2px)`
                        : "3px";
                    const widthCss =
                      lanes > 1
                        ? `calc(${100 / lanes}% - 4px)`
                        : "calc(100% - 6px)";

                    return (
                      <button
                        key={`${barber.id}-${apt.id}`}
                        type="button"
                        draggable={!isBlocked}
                        onDragStart={(e) => {
                          if (isBlocked) return;
                          cancelLongPress();
                          e.dataTransfer.setData("text/plain", apt.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDraggedApt(apt);
                        }}
                        onDragEnd={() => {
                          setDraggedApt(null);
                          setDragOverKey(null);
                        }}
                        onTouchStart={(e) => {
                          const t = e.touches[0];
                          if (t) startLongPress(apt, t.clientX, t.clientY);
                        }}
                        onTouchMove={(e) => {
                          const t = e.touches[0];
                          if (t) handlePointerMoveCheck(t.clientX, t.clientY);
                        }}
                        onTouchEnd={cancelLongPress}
                        onTouchCancel={cancelLongPress}
                        onMouseDown={(e) => {
                          if (e.button === 0) {
                            startLongPress(apt, e.clientX, e.clientY);
                          }
                        }}
                        onMouseMove={(e) =>
                          handlePointerMoveCheck(e.clientX, e.clientY)
                        }
                        onMouseUp={cancelLongPress}
                        onMouseLeave={cancelLongPress}
                        onContextMenu={(e) => {
                          if (!isBlocked) e.preventDefault();
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          if (movingApt) {
                            if (movingApt.id === apt.id) {
                              setMovingApt(null);
                            }
                            return;
                          }
                          onSelectAppointment(apt);
                        }}
                        style={{
                          position: "absolute",
                          top: `${topPx + 2}px`,
                          height: `${Math.max(26, heightPx - 4)}px`,
                          left: leftCss,
                          width: widthCss,
                          zIndex: isBeingMoved ? 15 : 10,
                          backgroundColor: isBlocked
                            ? isDark
                              ? "#1c1c20"
                              : "#F1F5F9"
                            : palette.blockBg,
                          borderColor: isBeingMoved
                            ? "#10B981"
                            : isBlocked
                            ? isDark
                              ? "rgba(255,255,255,0.14)"
                              : "#CBD5E1"
                            : isPending
                            ? "#F59E0B"
                            : palette.blockBorder,
                          borderWidth: isBeingMoved ? "2px" : "1px",
                          borderLeftWidth: isPending ? "3.5px" : isBeingMoved ? "2px" : "1px",
                          boxShadow: isBeingMoved
                            ? "0 0 0 3px rgba(16,185,129,0.28)"
                            : "0 1px 2px rgba(15,23,42,0.06)",
                        }}
                        title={`${apt.customerName} — ${servicesLabel} (${apt.time}) • Taşımak için basılı tutun`}
                        className="admin-light-keep flex flex-col justify-center overflow-hidden rounded-lg px-2 py-1 text-left transition active:scale-[0.99] cursor-pointer"
                      >
                        {/* Satır 1: Kalın Müşteri Adı (+ Erken Gelebilir ⚡ İşareti) */}
                        <div
                          style={{
                            color: isBlocked
                              ? isDark
                                ? "#a8a29e"
                                : "#475569"
                              : palette.blockTitle,
                          }}
                          className="flex items-center gap-1 truncate text-[12px] sm:text-[13px] font-extrabold leading-tight"
                        >
                          {isBlocked && (
                            <Lock className="h-3 w-3 shrink-0 opacity-75" />
                          )}
                          {!isBlocked && apt.canComeEarly && (
                            <span
                              title="Erken saat boşalırsa gelebilir"
                              className="inline-flex shrink-0 items-center justify-center rounded bg-amber-400/25 p-0.5 text-amber-600 dark:text-amber-400"
                            >
                              <Zap className="h-2.5 w-2.5 fill-current" />
                            </span>
                          )}
                          <span className="truncate">
                            {isBlocked
                              ? "Kapalı / Mola"
                              : apt.customerName || "Misafir"}
                          </span>
                          {isCompleted && !isBlocked && (
                            <span className="ml-auto shrink-0 text-[10px] text-[#16A34A] dark:text-emerald-400">
                              ✓
                            </span>
                          )}
                        </div>

                        {/* Satır 2: Küçük Puntoda Hizmet Adı */}
                        <div
                          style={{
                            color: isBlocked
                              ? isDark
                                ? "#78716c"
                                : "#64748B"
                              : palette.blockSub,
                          }}
                          className="mt-0.5 truncate text-[10.5px] sm:text-[11px] font-medium leading-tight"
                        >
                          {servicesLabel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
