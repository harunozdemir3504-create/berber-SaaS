"use client";

import React, { useMemo } from "react";
import { ArrowLeftRight, Lock } from "lucide-react";
import type { Appointment, Barber, ShopSettings } from "@/data/mockData";

export interface BarberPastelPalette {
  headerBg: string;
  headerBorder: string;
  headerText: string;
  blockBg: string;
  blockBorder: string;
  blockTitle: string;
  blockSub: string;
}

// Her ustaya özel yumuşak pastel renk temaları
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

interface AdminHorizontalCalendarProps {
  allBarbers: Barber[];
  visibleBarbers: Barber[];
  shopSettings: ShopSettings;
  dayAppointments: Appointment[];
  customerSearchQuery: string;
  isSelectedDateToday: boolean;
  nowMinutes: number;
  onSelectAppointment: (apt: Appointment) => void;
  onSelectEmptySlot: (barberId: string, slotTime: string) => void;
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
  isSelectedDateToday,
  nowMinutes,
  onSelectAppointment,
  onSelectEmptySlot,
}: AdminHorizontalCalendarProps) {
  // Ustanın sabit renk indeksini bul (tek usta filtrelense bile kendi rengini korur)
  const barberPaletteMap = useMemo(() => {
    const map = new Map<string, BarberPastelPalette>();
    allBarbers.forEach((b, idx) => {
      map.set(b.id, BARBER_PASTEL_THEMES[idx % BARBER_PASTEL_THEMES.length]);
    });
    return map;
  }, [allBarbers]);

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

  // Dükkan ve ustaların çalışma saatlerine göre 30 dakikalık net satırlar (08:00, 08:30 ... 22:30)
  const { timeSlots, gridStartMinutes } = useMemo(() => {
    let minOpenM = timeToMinutes(shopSettings?.openTime || "09:00");
    let maxCloseM = timeToMinutes(shopSettings?.closeTime || "21:00");

    allBarbers.forEach((b) => {
      if (b.workingHours?.openTime) {
        minOpenM = Math.min(minOpenM, timeToMinutes(b.workingHours.openTime));
      }
      if (b.workingHours?.closeTime) {
        maxCloseM = Math.max(maxCloseM, timeToMinutes(b.workingHours.closeTime));
      }
    });

    // O gün çalışma saati dışında girilmiş randevu varsa tabloyu genişlet (hiçbir randevu kesilmesin)
    activeDayRecords.forEach((apt) => {
      const startM = timeToMinutes(apt.appointment_time || apt.time);
      const dur = Math.max(30, Number(apt.totalDuration) || 30);
      const slotSpan = Math.max(1, Math.ceil(dur / 30));
      const endM = startM + slotSpan * 30;
      if (startM < minOpenM) minOpenM = startM;
      if (endM > maxCloseM) maxCloseM = endM;
    });

    const alignedStart = Math.max(0, Math.floor(minOpenM / 30) * 30);
    const alignedEnd = Math.min(
      24 * 60,
      Math.max(alignedStart + 60, Math.ceil(maxCloseM / 30) * 30)
    );

    const slots: string[] = [];
    for (let m = alignedStart; m <= alignedEnd - 30; m += 30) {
      slots.push(minutesToTime(m));
    }

    return {
      timeSlots: slots,
      gridStartMinutes: alignedStart,
    };
  }, [shopSettings, allBarbers, activeDayRecords]);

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

  if (visibleBarbers.length === 0) {
    return (
      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 text-center text-xs font-semibold text-[#64748B]">
        Görüntülenecek aktif personel bulunamadı.
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {/* Birden fazla usta varsa mobilde yatay kaydırma bilgi şeridi */}
      {visibleBarbers.length > 1 && (
        <div
          style={{
            backgroundColor: "#EFF6FF",
            borderColor: "#DBEAFE",
            color: "#1E40AF",
          }}
          className="admin-light-keep flex sm:hidden items-center justify-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold"
        >
          <ArrowLeftRight className="h-3.5 w-3.5 shrink-0" />
          <span>⇆ Tabloyu sağa kaydırın</span>
        </div>
      )}

      {/* Yatay Kaydırılabilir Çoklu-Usta Grid Konteyneri */}
      <div
        style={{
          backgroundColor: "#FFFFFF",
          borderColor: "#E2E8F0",
          WebkitOverflowScrolling: "touch",
        }}
        className="admin-light-keep relative w-full overflow-x-auto overscroll-x-contain rounded-2xl border shadow-sm"
      >
        <div className="inline-flex min-w-full align-top">
          {/* SOL SABİT SAAT SÜTUNU (position: sticky; left: 0) */}
          <div
            style={{
              backgroundColor: "#FFFFFF",
              borderColor: "#E2E8F0",
            }}
            className="admin-light-keep sticky left-0 z-20 w-[56px] sm:w-[68px] shrink-0 select-none border-r"
          >
            {/* Köşe Başlığı */}
            <div
              style={{
                height: 44,
                backgroundColor: "#F8FAFC",
                borderColor: "#E2E8F0",
                color: "#475569",
              }}
              className="admin-light-keep flex items-center justify-center border-b text-[11px] font-extrabold uppercase tracking-wide"
            >
              Saat
            </div>

            {/* 30 Dakikalık Saat Satırları */}
            {timeSlots.map((slotTime) => {
              const isNow = currentSlotTime === slotTime;
              const isHalfHour = slotTime.endsWith(":30");
              return (
                <div
                  key={`time-label-${slotTime}`}
                  style={{
                    height: SLOT_ROW_HEIGHT,
                    backgroundColor: isNow ? "#ECFDF5" : "#FFFFFF",
                    borderColor: "#E2E8F0",
                    color: isNow
                      ? "#059669"
                      : isHalfHour
                      ? "#64748B"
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
            const palette =
              barberPaletteMap.get(barber.id) ||
              BARBER_PASTEL_THEMES[idx % BARBER_PASTEL_THEMES.length];
            const blocks = blocksByBarberId.get(barber.id) || [];
            const isSingleVisible = visibleBarbers.length === 1;

            return (
              <div
                key={barber.id}
                style={{ borderColor: "#E2E8F0", backgroundColor: "#FFFFFF" }}
                className={`admin-light-keep relative flex-1 border-r last:border-r-0 ${
                  isSingleVisible
                    ? "min-w-[240px]"
                    : "min-w-[152px] sm:min-w-[195px]"
                }`}
              >
                {/* Usta Sütun Başlığı (Pastel Tema) */}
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
                  {/* Boş Saat Hücreleri */}
                  {timeSlots.map((slotTime) => {
                    const isNow = currentSlotTime === slotTime;
                    return (
                      <button
                        key={`empty-${barber.id}-${slotTime}`}
                        type="button"
                        onClick={() => onSelectEmptySlot(barber.id, slotTime)}
                        aria-label={`${barber.name} ${slotTime} randevu ekle`}
                        style={{
                          height: SLOT_ROW_HEIGHT,
                          borderColor: "#E2E8F0",
                          backgroundColor: isNow ? "#F0FDF4" : "#FFFFFF",
                        }}
                        className="admin-light-keep block w-full border-b text-left transition-colors hover:bg-[#F8FAFC] active:bg-[#ECFDF5] cursor-pointer"
                      />
                    );
                  })}

                  {/* Dolu Randevu Blokları (Süreye göre 30 dk slotlarını kaplar) */}
                  {blocks.map(({ apt, topPx, heightPx, lane, lanes }) => {
                    const isBlocked = Boolean(apt.isBlockedSlot);
                    const isPending = apt.status === "pending";
                    const isCompleted = apt.status === "completed";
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
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectAppointment(apt);
                        }}
                        style={{
                          position: "absolute",
                          top: `${topPx + 2}px`,
                          height: `${Math.max(26, heightPx - 4)}px`,
                          left: leftCss,
                          width: widthCss,
                          zIndex: 10,
                          backgroundColor: isBlocked
                            ? "#F1F5F9"
                            : palette.blockBg,
                          borderColor: isBlocked
                            ? "#CBD5E1"
                            : isPending
                            ? "#F59E0B"
                            : palette.blockBorder,
                          borderLeftWidth: isPending ? "3.5px" : "1px",
                        }}
                        title={`${apt.customerName} — ${servicesLabel} (${apt.time})`}
                        className="admin-light-keep flex flex-col justify-center overflow-hidden rounded-lg border px-2 py-1 text-left shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:brightness-[0.98] active:scale-[0.99] cursor-pointer"
                      >
                        {/* Satır 1: Kalın Müşteri Adı */}
                        <div
                          style={{
                            color: isBlocked ? "#475569" : palette.blockTitle,
                          }}
                          className="flex items-center gap-1 truncate text-[12px] sm:text-[13px] font-extrabold leading-tight"
                        >
                          {isBlocked && (
                            <Lock className="h-3 w-3 shrink-0 text-[#64748B]" />
                          )}
                          <span className="truncate">
                            {isBlocked
                              ? "Kapalı / Mola"
                              : apt.customerName || "Misafir"}
                          </span>
                          {isCompleted && !isBlocked && (
                            <span className="ml-auto shrink-0 text-[10px] text-[#16A34A]">
                              ✓
                            </span>
                          )}
                        </div>

                        {/* Satır 2: Küçük Puntoda Hizmet Adı */}
                        <div
                          style={{
                            color: isBlocked ? "#64748B" : palette.blockSub,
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
