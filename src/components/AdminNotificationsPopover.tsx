"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bell,
  CalendarCheck2,
  CalendarX2,
  CheckCheck,
  Clock,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react";
import { useTheme } from "@/context/ThemeContext";
import type { AdminAlert, Appointment, Barber } from "@/data/mockData";

export interface NotificationFeedItem {
  id: string;
  kind: "new_booking" | "cancelled" | "reschedule";
  customerName: string;
  barberName: string;
  dateTimeLabel: string;
  whenLabel: string;
  sortTs: number;
  appointment?: Appointment;
  alertId?: string;
}

interface AdminNotificationsPopoverProps {
  shopSlug: string;
  adminAlerts: AdminAlert[];
  appointments: Appointment[];
  barbers: Barber[];
  onSelectAppointment: (apt: Appointment) => void;
  onClearAllAlerts: () => void;
}

const TR_SHORT_MONTHS = [
  "Oca",
  "Şub",
  "Mar",
  "Nis",
  "May",
  "Haz",
  "Tem",
  "Ağu",
  "Eyl",
  "Eki",
  "Kas",
  "Ara",
];

function formatShortIsoDate(iso?: string): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
    return `${d} ${TR_SHORT_MONTHS[m - 1]}`;
  }
  return iso;
}

function formatRelativeAge(tsMs: number, fallbackLabel?: string): string {
  if (!Number.isFinite(tsMs) || tsMs <= 0) {
    return fallbackLabel || "Az önce";
  }
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  if (diffSec < 60) return "Az önce";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours} sa önce`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} gün önce`;
  const dt = new Date(tsMs);
  return `${dt.getDate()} ${TR_SHORT_MONTHS[dt.getMonth()]}`;
}

function parseAlertTimestampMs(id: string): number {
  const match = /alert-(\d{10,15})/.exec(id);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export default function AdminNotificationsPopover({
  shopSlug,
  adminAlerts,
  appointments,
  barbers,
  onSelectAppointment,
  onClearAllAlerts,
}: AdminNotificationsPopoverProps) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [isOpen, setIsOpen] = useState(false);
  const [seenIds, setSeenIds] = useState<Set<string>>(() => new Set());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const storageKey = `vip_barber_seen_notifs_v1_${shopSlug || "default"}`;

  // Kayıtlı okunmuş bildirim ID'lerini yükle
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSeenIds(new Set(parsed.filter((x) => typeof x === "string")));
          return;
        }
      }
      setSeenIds(new Set());
    } catch {
      setSeenIds(new Set());
    }
  }, [storageKey]);

  const persistSeenIds = (nextSet: Set<string>) => {
    setSeenIds(nextSet);
    if (typeof window === "undefined") return;
    try {
      const trimmed = Array.from(nextSet).slice(-250);
      localStorage.setItem(storageKey, JSON.stringify(trimmed));
    } catch {
      // ignore quota error
    }
  };

  // Dışarı tıklanınca kapat
  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [isOpen]);

  const barberMap = useMemo(() => {
    const map = new Map<string, string>();
    barbers.forEach((b) => map.set(b.id, b.name));
    return map;
  }, [barbers]);

  // Hem adminAlerts hem de canlı randevu/iptal kayıtlarından birleşik bildirim akışı oluştur
  const feedItems = useMemo<NotificationFeedItem[]>(() => {
    const aptById = new Map<string, Appointment>();
    appointments.forEach((a) => {
      if (!a.isBlockedSlot) {
        aptById.set(a.id, a);
      }
    });

    const itemsByKey = new Map<string, NotificationFeedItem>();

    // 1. AdminAlerts kayıtları
    (adminAlerts || []).forEach((alert) => {
      const linkedApt = alert.appointmentId
        ? aptById.get(alert.appointmentId)
        : undefined;
      const isCancel =
        alert.type === "cancellation_waitlist" ||
        alert.type === "noshow_waitlist" ||
        alert.title.toLowerCase().includes("iptal");
      const isReschedule = alert.type === "reschedule";

      const kind: NotificationFeedItem["kind"] = isCancel
        ? "cancelled"
        : isReschedule
        ? "reschedule"
        : "new_booking";

      const alertTs =
        parseAlertTimestampMs(alert.id) ||
        linkedApt?.updatedAt ||
        linkedApt?.createdAtMs ||
        0;

      const customerName =
        alert.customerName ||
        linkedApt?.customerName ||
        alert.message.split("(")[0]?.trim() ||
        "Müşteri";

      const barberName =
        linkedApt?.barberName ||
        (linkedApt?.barberId ? barberMap.get(linkedApt.barberId) : "") ||
        "Personel";

      const rawDate =
        linkedApt?.appointment_date || linkedApt?.date || linkedApt?.dayId || "";
      const shortDate = rawDate
        ? formatShortIsoDate(rawDate)
        : alert.dateLabel || "";
      const timePart = alert.time || linkedApt?.time || "";
      const dateTimeLabel = [shortDate, timePart].filter(Boolean).join(" • ");

      const dedupeKey = alert.appointmentId
        ? `${kind}:${alert.appointmentId}`
        : `alert:${alert.id}`;

      itemsByKey.set(dedupeKey, {
        id: dedupeKey,
        kind,
        customerName,
        barberName: barberName.replace(/\s*\(.*?\)/, ""),
        dateTimeLabel: dateTimeLabel || "Randevu",
        whenLabel: formatRelativeAge(alertTs, alert.timestamp),
        sortTs: alertTs,
        appointment: linkedApt,
        alertId: alert.id,
      });
    });

    // 2. Canlı appointments dizisindeki son eklenen veya iptal edilen kayıtlar
    // (Online randevu veya diğer ortak tarafından eklenen/iptal edilen tüm işlemleri yakalar)
    const sortedRecentApts = [...appointments]
      .filter((a) => !a.isBlockedSlot)
      .sort((a, b) => {
        const tsB = Math.max(Number(b.updatedAt) || 0, Number(b.createdAtMs) || 0);
        const tsA = Math.max(Number(a.updatedAt) || 0, Number(a.createdAtMs) || 0);
        return tsB - tsA;
      })
      .slice(0, 25);

    sortedRecentApts.forEach((apt) => {
      const isCancelled =
        apt.status === "cancelled" || apt.status === "no_show";
      const kind: NotificationFeedItem["kind"] = isCancelled
        ? "cancelled"
        : "new_booking";
      const dedupeKey = `${kind}:${apt.id}`;
      if (itemsByKey.has(dedupeKey)) return;

      const ts = isCancelled
        ? Number(apt.updatedAt) || Number(apt.createdAtMs) || 0
        : Number(apt.createdAtMs) || Number(apt.updatedAt) || 0;

      // Zaman damgası olmayan çok eski demo kayıtlarını bildirim akışına doldurma
      if (!ts && !isCancelled && apt.status === "completed") return;

      const rawDate = apt.appointment_date || apt.date || apt.dayId || "";
      const shortDate = formatShortIsoDate(rawDate);
      const barberName =
        apt.barberName || barberMap.get(apt.barberId) || "Personel";

      itemsByKey.set(dedupeKey, {
        id: dedupeKey,
        kind,
        customerName: apt.customerName || "Misafir",
        barberName: barberName.replace(/\s*\(.*?\)/, ""),
        dateTimeLabel: [shortDate, apt.time].filter(Boolean).join(" • "),
        whenLabel: ts > 0 ? formatRelativeAge(ts) : apt.dateLabel || "Kayıtlı",
        sortTs: ts,
        appointment: apt,
      });
    });

    return Array.from(itemsByKey.values())
      .sort((a, b) => b.sortTs - a.sortTs)
      .slice(0, 20);
  }, [adminAlerts, appointments, barberMap]);

  const unreadCount = useMemo(
    () => feedItems.filter((item) => !seenIds.has(item.id)).length,
    [feedItems, seenIds]
  );

  const handleMarkAllRead = () => {
    const next = new Set(seenIds);
    feedItems.forEach((item) => next.add(item.id));
    persistSeenIds(next);
  };

  const handleClearFeed = () => {
    handleMarkAllRead();
    onClearAllAlerts();
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label="Son Bildirimler"
        title="Son Bildirimler"
        style={
          isDark
            ? isOpen
              ? {
                  backgroundColor: "rgba(223,195,158,0.18)",
                  borderColor: "#dfc39e",
                  color: "#dfc39e",
                }
              : {
                  backgroundColor: "#1a1816",
                  borderColor: "rgba(255,255,255,0.12)",
                  color: "#fdf8f5",
                }
            : isOpen
            ? {
                backgroundColor: "#ECFDF5",
                borderColor: "#10B981",
                color: "#059669",
              }
            : {
                backgroundColor: "#FFFFFF",
                borderColor: "#E2E8F0",
                color: "#334155",
              }
        }
        className="admin-light-keep relative flex h-10 w-10 items-center justify-center rounded-full border transition-all active:scale-95 cursor-pointer touch-manipulation"
      >
        <Bell className="pointer-events-none h-4 w-4 stroke-[2.2]" />
        {unreadCount > 0 && (
          <span
            style={{
              boxShadow: isDark ? "0 0 0 2px #141416" : "0 0 0 2px #FFFFFF",
            }}
            className="admin-light-keep pointer-events-none absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#EF4444] px-1 text-[10px] font-extrabold leading-none text-white"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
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
          className="admin-light-keep fixed left-3 right-3 top-[calc(3.75rem+env(safe-area-inset-top))] z-[120] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[370px] overflow-hidden rounded-2xl border shadow-2xl"
        >
          {/* Üst Başlık */}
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
            className="admin-light-keep flex items-center justify-between border-b px-3.5 py-2.5"
          >
            <div className="flex items-center gap-2">
              <span
                className={`text-xs font-extrabold tracking-tight ${
                  isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                }`}
              >
                Son Bildirimler
              </span>
              {unreadCount > 0 && (
                <span
                  style={
                    isDark
                      ? {
                          backgroundColor: "rgba(16,185,129,0.2)",
                          color: "#6ee7b7",
                        }
                      : { backgroundColor: "#DCFCE7", color: "#15803D" }
                  }
                  className="admin-light-keep rounded-full px-2 py-0.5 text-[10px] font-bold"
                >
                  {unreadCount} yeni
                </span>
              )}
            </div>

            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    isDark
                      ? "text-emerald-300 hover:bg-emerald-500/15"
                      : "text-[#059669] hover:bg-[#ECFDF5]"
                  }`}
                  title="Tümünü okundu işaretle"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  <span>Okundu</span>
                </button>
              )}
              {adminAlerts.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearFeed}
                  className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                    isDark
                      ? "text-stone-400 hover:bg-white/10 hover:text-white"
                      : "text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                  }`}
                  title="Uyarıları temizle"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className={`flex h-7 w-7 items-center justify-center rounded-lg transition cursor-pointer ${
                  isDark
                    ? "text-stone-400 hover:bg-white/10 hover:text-white"
                    : "text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]"
                }`}
                aria-label="Kapat"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Bildirim Listesi */}
          <div
            style={{ backgroundColor: isDark ? "#161519" : "#FFFFFF" }}
            className="max-h-[min(340px,calc(100dvh-8.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom)))] overflow-y-auto overscroll-contain divide-y divide-[#F1F5F9] dark:divide-white/5"
          >
            {feedItems.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="mx-auto h-7 w-7 text-[#94A3B8] dark:text-stone-500" />
                <p
                  className={`mt-2 text-xs font-bold ${
                    isDark ? "text-[#fdf8f5]" : "text-[#334155]"
                  }`}
                >
                  Henüz bildirim yok
                </p>
                <p
                  className={`mt-0.5 text-[11px] ${
                    isDark ? "text-stone-400" : "text-[#64748B]"
                  }`}
                >
                  Yeni randevular ve iptaller anlık olarak burada görünür.
                </p>
              </div>
            ) : (
              feedItems.map((item) => {
                const isUnread = !seenIds.has(item.id);
                const isCancelled = item.kind === "cancelled";
                const isReschedule = item.kind === "reschedule";

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const next = new Set(seenIds);
                      next.add(item.id);
                      persistSeenIds(next);
                      if (item.appointment) {
                        onSelectAppointment(item.appointment);
                      }
                      setIsOpen(false);
                    }}
                    style={{
                      backgroundColor: isDark
                        ? isUnread
                          ? "#1d1b20"
                          : "#161519"
                        : isUnread
                        ? "#F8FAFC"
                        : "#FFFFFF",
                    }}
                    className="admin-light-keep flex w-full items-start gap-3 px-3.5 py-2.5 text-left transition hover:brightness-95 cursor-pointer"
                  >
                    {/* Sol Durum İkonu (Yeşil = Yeni Randevu, Kırmızı = İptal) */}
                    <span
                      style={{
                        backgroundColor: isDark
                          ? isCancelled
                            ? "rgba(244,63,94,0.18)"
                            : isReschedule
                            ? "rgba(245,158,11,0.18)"
                            : "rgba(16,185,129,0.18)"
                          : isCancelled
                          ? "#FEE2E2"
                          : isReschedule
                          ? "#FEF3C7"
                          : "#DCFCE7",
                        color: isDark
                          ? isCancelled
                            ? "#fda4af"
                            : isReschedule
                            ? "#fcd34d"
                            : "#6ee7b7"
                          : isCancelled
                          ? "#DC2626"
                          : isReschedule
                          ? "#D97706"
                          : "#16A34A",
                      }}
                      className="admin-light-keep mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
                    >
                      {isCancelled ? (
                        <CalendarX2 className="h-4 w-4 stroke-[2.2]" />
                      ) : isReschedule ? (
                        <RefreshCw className="h-4 w-4 stroke-[2.2]" />
                      ) : (
                        <CalendarCheck2 className="h-4 w-4 stroke-[2.2]" />
                      )}
                    </span>

                    {/* Orta Bilgi Satırları */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`truncate text-xs font-extrabold ${
                            isDark ? "text-[#fdf8f5]" : "text-[#0F172A]"
                          }`}
                        >
                          {item.customerName}
                        </span>
                        <span
                          className={`shrink-0 flex items-center gap-1 text-[10px] font-medium ${
                            isDark ? "text-stone-400" : "text-[#64748B]"
                          }`}
                        >
                          {isUnread && (
                            <span
                              style={{ backgroundColor: "#10B981" }}
                              className="inline-block h-1.5 w-1.5 rounded-full"
                            />
                          )}
                          {item.whenLabel}
                        </span>
                      </div>

                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span
                          style={{
                            color: isDark
                              ? isCancelled
                                ? "#fda4af"
                                : isReschedule
                                ? "#fcd34d"
                                : "#6ee7b7"
                              : isCancelled
                              ? "#DC2626"
                              : isReschedule
                              ? "#B45309"
                              : "#15803D",
                          }}
                          className="font-bold"
                        >
                          {isCancelled
                            ? "İptal Edildi"
                            : isReschedule
                            ? "Saat Değişti"
                            : "Yeni Randevu"}
                        </span>
                        <span className="text-[#CBD5E1] dark:text-stone-600">
                          •
                        </span>
                        <span
                          className={`font-semibold truncate ${
                            isDark ? "text-[#dfc39e]" : "text-[#334155]"
                          }`}
                        >
                          {item.barberName}
                        </span>
                      </div>

                      <div
                        className={`mt-0.5 flex items-center gap-1 text-[11px] font-medium ${
                          isDark ? "text-stone-400" : "text-[#64748B]"
                        }`}
                      >
                        <Clock className="h-3 w-3 shrink-0 opacity-70" />
                        <span>{item.dateTimeLabel}</span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
