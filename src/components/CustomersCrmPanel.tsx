"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Users,
  Search,
  UserPlus,
  Phone,
  MessageCircle,
  CalendarPlus,
  StickyNote,
  AlertTriangle,
  Ban,
  X,
  Plus,
  Minus,
  Save,
  Clock,
  RefreshCw,
  CheckCircle2,
  CalendarDays,
  Scissors,
} from "lucide-react";
import {
  CustomerRecord,
  fetchShopCustomers,
  upsertCustomerForShop,
  updateShopCustomer,
  isGenericCustomerName,
  normalizeCustomerNameKey,
  normalizeCustomerPhone,
} from "@/lib/customers";
import { formatPhoneDisplay, formatPhoneForWhatsApp } from "@/lib/whatsapp";
import type { Appointment } from "@/data/mockData";

type CustomerFilter = "all" | "with_notes" | "flagged";

interface CustomersCrmPanelProps {
  shopId: string;
  shopName: string;
  appointments: Appointment[];
  onBookCustomer: (customer: { name: string; phone: string; isBlocked?: boolean }) => void;
  onNotify: (title: string, message: string, type?: "success" | "warning" | "info") => void;
  onCountChange?: (count: number) => void;
}

function formatVisitDateTr(iso?: string | null): string {
  if (!iso) return "Henüz ziyaret yok";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Henüz ziyaret yok";
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(d);
  } catch {
    return iso.slice(0, 10);
  }
}

function getStatusBadge(status: Appointment["status"]): {
  label: string;
  cls: string;
} {
  switch (status) {
    case "completed":
      return {
        label: "Tamamlandı",
        cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300",
      };
    case "confirmed":
    case "upcoming":
      return {
        label: "Onaylı",
        cls: "bg-sky-100 text-sky-800 dark:bg-sky-500/20 dark:text-sky-300",
      };
    case "pending":
      return {
        label: "Onay Bekliyor",
        cls: "bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300",
      };
    case "no_show":
      return {
        label: "Gelmedi",
        cls: "bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300",
      };
    case "cancelled":
      return {
        label: "İptal",
        cls: "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-stone-400",
      };
    default:
      return {
        label: status,
        cls: "bg-stone-200 text-stone-700 dark:bg-white/10 dark:text-stone-300",
      };
  }
}

export default function CustomersCrmPanel({
  shopId,
  shopName,
  appointments,
  onBookCustomer,
  onNotify,
  onCountChange,
}: CustomersCrmPanelProps) {
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataSource, setDataSource] = useState<"supabase" | "fallback">("supabase");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<CustomerFilter>("all");

  // Yeni Müşteri Ekleme Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [addError, setAddError] = useState("");

  // Müşteri Detay Modalı State
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerRecord | null>(null);
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [editNoShowCount, setEditNoShowCount] = useState(0);
  const [editIsBlocked, setEditIsBlocked] = useState(false);
  const [savingDetail, setSavingDetail] = useState(false);
  const [detailError, setDetailError] = useState("");

  const loadCustomers = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    const res = await fetchShopCustomers(shopId, {
      fallbackAppointments: appointments,
    });
    setCustomers(res.customers);
    setDataSource(res.source);
    onCountChange?.(res.customers.length);
    setLoading(false);
  }, [shopId, appointments, onCountChange]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  const counts = useMemo(() => {
    let withNotes = 0;
    let flagged = 0;
    for (const c of customers) {
      if (c.notes && c.notes.trim().length > 0) withNotes++;
      if (c.is_blocked || c.no_show_count > 0) flagged++;
    }
    return {
      all: customers.length,
      withNotes,
      flagged,
    };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const qDigits = searchQuery.replace(/\D/g, "");

    return customers.filter((c) => {
      if (filter === "with_notes" && !(c.notes && c.notes.trim().length > 0)) {
        return false;
      }
      if (filter === "flagged" && !c.is_blocked && c.no_show_count <= 0) {
        return false;
      }

      if (!q && !qDigits) return true;

      const nameMatch = c.name.toLocaleLowerCase("tr-TR").includes(q);
      const noteMatch = (c.notes || "").toLocaleLowerCase("tr-TR").includes(q);
      const phoneMatch =
        c.phone.toLocaleLowerCase("tr-TR").includes(q) ||
        (qDigits.length > 0 &&
          (c.normalized_phone.includes(qDigits) ||
            c.phone.replace(/\D/g, "").includes(qDigits)));

      return nameMatch || noteMatch || phoneMatch;
    });
  }, [customers, filter, searchQuery]);

  // Seçili müşterinin sadece aktif dükkandaki geçmiş randevuları (numara değişse bile isimden eşleşir)
  const selectedCustomerAppointments = useMemo(() => {
    if (!selectedCustomer) return [];
    const targetNorm = selectedCustomer.normalized_phone;
    const targetNameKey = isGenericCustomerName(selectedCustomer.name)
      ? ""
      : normalizeCustomerNameKey(selectedCustomer.name);
    return appointments
      .filter((apt) => {
        if (apt.isBlockedSlot) return false;
        const aptNorm = normalizeCustomerPhone(apt.customerPhone);
        if (aptNorm && aptNorm === targetNorm) return true;
        if (
          targetNameKey &&
          !isGenericCustomerName(apt.customerName) &&
          normalizeCustomerNameKey(apt.customerName) === targetNameKey
        ) {
          return true;
        }
        return false;
      })
      .sort((a, b) => {
        const dA = a.appointment_date || a.date || a.dayId || "";
        const dB = b.appointment_date || b.date || b.dayId || "";
        if (dA !== dB) return dB.localeCompare(dA);
        return (b.appointment_time || b.time || "").localeCompare(
          a.appointment_time || a.time || ""
        );
      });
  }, [selectedCustomer, appointments]);

  const openCustomerDetail = (customer: CustomerRecord) => {
    setSelectedCustomer(customer);
    setEditName(customer.name);
    setEditPhone(formatPhoneDisplay(customer.phone) || customer.phone);
    setEditNotes(customer.notes || "");
    setEditNoShowCount(customer.no_show_count || 0);
    setEditIsBlocked(Boolean(customer.is_blocked));
    setDetailError("");
  };

  const handleAddCustomerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddError("");

    const cleanName = newName.trim();
    const normPhone = normalizeCustomerPhone(newPhone);

    if (cleanName.length < 2) {
      setAddError("Lütfen müşteri adını en az 2 karakter olarak giriniz.");
      return;
    }
    if (!normPhone) {
      setAddError("Lütfen geçerli bir cep telefonu numarası giriniz (05XX XXX XX XX).");
      return;
    }

    setAddingCustomer(true);
    const ok = await upsertCustomerForShop({
      shopId,
      name: cleanName,
      phone: newPhone.trim(),
      notes: newNotes.trim(),
    });
    setAddingCustomer(false);

    if (!ok) {
      setAddError(
        "Müşteri kaydedilemedi. Lütfen Supabase'de customers tablosunun oluşturulduğundan emin olun."
      );
      return;
    }

    setNewName("");
    setNewPhone("");
    setNewNotes("");
    setIsAddModalOpen(false);
    onNotify(
      "Müşteri Rehbere Eklendi ✅",
      `${cleanName} (${formatPhoneDisplay(newPhone) || newPhone}) müşteri listenize kaydedildi.`,
      "success"
    );
    await loadCustomers();
  };

  const handleSaveCustomerDetail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomer) return;
    setDetailError("");

    if (selectedCustomer.id.startsWith("local-")) {
      // Fallback kaydıysa önce Supabase'e upsert yapmayı dene
      setSavingDetail(true);
      const createdOk = await upsertCustomerForShop({
        shopId,
        name: editName.trim(),
        phone: editPhone.trim(),
        notes: editNotes.trim(),
        lastVisitAt: selectedCustomer.last_visit_at || undefined,
      });
      setSavingDetail(false);
      if (!createdOk) {
        setDetailError(
          "Düzenleme kaydedilemedi. Önce Supabase SQL Editor'da customers_migration.sql dosyasını çalıştırın."
        );
        return;
      }
      setSelectedCustomer(null);
      onNotify("Müşteri Güncellendi ✅", `${editName.trim()} kaydı güncellendi.`, "success");
      await loadCustomers();
      return;
    }

    setSavingDetail(true);
    const res = await updateShopCustomer(shopId, selectedCustomer.id, {
      name: editName,
      phone: editPhone,
      notes: editNotes,
      no_show_count: editNoShowCount,
      is_blocked: editIsBlocked,
    });
    setSavingDetail(false);

    if (!res.ok || !res.data) {
      setDetailError(res.error || "Müşteri bilgileri güncellenemedi.");
      return;
    }

    const updated = res.data;
    setCustomers((prev) =>
      prev.map((c) => (c.id === updated.id ? updated : c))
    );
    setSelectedCustomer(updated);
    onNotify(
      "Müşteri Güncellendi ✅",
      `${updated.name} bilgileri ve notları kaydedildi.`,
      "success"
    );
    setSelectedCustomer(null);
  };

  return (
    <div className="space-y-3.5">
      {/* ÜST BAR: Başlık + Toplam Rozet + Yeni Müşteri Ekle */}
      <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-3.5 sm:p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#d4af7a] via-[#e5cbb0] to-[#b47b48] text-[#1a110b] shadow-sm">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black text-stone-900 dark:text-[#fdf8f5] truncate">
                  Müşteriler
                </h2>
                <span className="inline-flex items-center rounded-full border border-[#c88a53]/40 bg-amber-100 dark:bg-[#c88a53]/20 px-2.5 py-0.5 text-[11px] font-black text-amber-900 dark:text-[#e6ccb2]">
                  {customers.length} Kayıtlı
                </span>
              </div>
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate">
                {shopName} • Müşteri rehberi, berber notları ve ziyaret geçmişi
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadCustomers()}
              title="Listeyi Yenile"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#1c1613] text-stone-600 dark:text-stone-300 hover:border-[#c88a53]/50 transition cursor-pointer"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin text-[#c88a53]" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => {
                setAddError("");
                setIsAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-3.5 py-2 text-xs font-black text-[#1a110b] shadow-md shadow-[#c88a53]/20 transition hover:brightness-105 active:scale-95 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span>+ Yeni Müşteri Ekle</span>
            </button>
          </div>
        </div>

        {/* Arama Çubuğu */}
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c88a53]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="İsim, telefon son 4 hane veya berber notu ara..."
            className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#1b1613] pl-10 pr-9 text-xs sm:text-sm font-semibold text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none transition focus:border-[#c88a53] focus:ring-2 focus:ring-[#c88a53]/20"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 hover:text-stone-700 dark:hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Filtre Sekmeleri */}
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {[
            { id: "all" as CustomerFilter, label: "Tümü", count: counts.all },
            { id: "with_notes" as CustomerFilter, label: "Notu Olanlar", count: counts.withNotes },
            { id: "flagged" as CustomerFilter, label: "Gelmedi / Engelliler", count: counts.flagged },
          ].map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition cursor-pointer ${
                  active
                    ? "border-[#c88a53]/60 bg-[#dfc39e] text-[#1a110b] shadow-sm"
                    : "border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#1b1613] text-stone-700 dark:text-stone-300 hover:border-[#c88a53]/40"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    active
                      ? "bg-[#1a110b]/15 text-[#1a110b]"
                      : "bg-stone-200 dark:bg-white/10 text-stone-600 dark:text-stone-400"
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {dataSource === "fallback" && (
          <div className="mt-2.5 rounded-xl border border-amber-400/40 bg-amber-50 dark:bg-amber-500/10 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
            ℹ️ Şu an mevcut randevulardan geçici müşteri listesi gösteriliyor. Kalıcı not ve engelleme için Supabase&apos;de <code className="font-mono font-bold">customers_migration.sql</code> dosyasını çalıştırın.
          </div>
        )}
      </div>

      {/* MÜŞTERİ LİSTESİ */}
      {loading && customers.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] p-8 text-center">
          <RefreshCw className="mx-auto h-6 w-6 animate-spin text-[#c88a53]" />
          <p className="mt-2 text-xs font-bold text-stone-500 dark:text-stone-400">
            Müşteri listesi yükleniyor...
          </p>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 dark:border-white/15 bg-white dark:bg-[#141416] p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-stone-400 dark:text-stone-500" />
          <p className="mt-2 text-sm font-black text-stone-800 dark:text-[#fdf8f5]">
            {searchQuery || filter !== "all"
              ? "Aramanıza uygun müşteri bulunamadı"
              : "Henüz kayıtlı müşteri bulunmuyor"}
          </p>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400">
            {searchQuery || filter !== "all"
              ? "Farklı bir arama kelimesi deneyin veya filtreyi temizleyin."
              : "Yeni randevu eklendikçe müşteriler buraya otomatik kaydedilir veya üstten manuel ekleyebilirsiniz."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredCustomers.map((customer) => {
            const displayPhone = formatPhoneDisplay(customer.phone) || customer.phone;
            const waNumber = formatPhoneForWhatsApp(customer.phone, "");
            const telHref = waNumber ? `tel:+${waNumber}` : `tel:${customer.phone}`;
            const waHref = waNumber ? `https://wa.me/${waNumber}` : "#";

            return (
              <div
                key={customer.id}
                onClick={() => openCustomerDetail(customer)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openCustomerDetail(customer);
                  }
                }}
                className={`group rounded-2xl border p-3.5 transition-all cursor-pointer ${
                  customer.is_blocked
                    ? "border-rose-300 dark:border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/15 hover:border-rose-400"
                    : "border-stone-200 dark:border-white/10 bg-white dark:bg-[#141416] hover:border-[#c88a53]/60 dark:hover:border-[#dfc39e]/50"
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Sol: Bilgiler */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm sm:text-base font-black text-stone-900 dark:text-[#fdf8f5] truncate">
                        {customer.name}
                      </span>
                      {customer.is_blocked && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-500/25 border border-rose-300 dark:border-rose-500/40 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                          <Ban className="h-2.5 w-2.5" /> Engelli
                        </span>
                      )}
                      {customer.no_show_count > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-500/20 border border-amber-300 dark:border-amber-500/40 px-2 py-0.5 text-[10px] font-black text-amber-800 dark:text-amber-300">
                          <AlertTriangle className="h-2.5 w-2.5" /> Gelmedi ({customer.no_show_count})
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span className="font-bold text-emerald-700 dark:text-emerald-400">
                        {displayPhone}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-stone-500 dark:text-stone-400">
                        <Clock className="h-3 w-3 text-[#c88a53]" />
                        Son ziyaret: {formatVisitDateTr(customer.last_visit_at)}
                      </span>
                    </div>

                    {customer.notes && customer.notes.trim() !== "" && (
                      <div className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-stone-100 dark:bg-white/5 px-2.5 py-1 text-[11px] font-medium text-stone-700 dark:text-[#e6ccb2]/85">
                        <StickyNote className="h-3 w-3 shrink-0 text-[#c88a53]" />
                        <span className="truncate">{customer.notes}</span>
                      </div>
                    )}
                  </div>

                  {/* Sağ: 3 Hızlı Aksiyon Butonu */}
                  <div
                    className="flex items-center gap-1.5 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <a
                      href={telHref}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-100 dark:bg-white/5 px-2.5 py-2 text-xs font-bold text-stone-800 dark:text-stone-200 hover:bg-stone-200 dark:hover:bg-white/10 transition active:scale-95"
                      title="Telefonla Ara"
                    >
                      <Phone className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                      <span>Ara</span>
                    </a>

                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition active:scale-95"
                      title="WhatsApp Mesajı Gönder"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>WhatsApp</span>
                    </a>

                    <button
                      type="button"
                      onClick={() =>
                        onBookCustomer({
                          name: customer.name,
                          phone: displayPhone,
                          isBlocked: customer.is_blocked,
                        })
                      }
                      className="inline-flex items-center justify-center gap-1 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-2.5 py-2 text-xs font-black text-[#1a110b] shadow-sm hover:brightness-105 transition active:scale-95 cursor-pointer"
                      title="Bu müşteri için hızlı randevu oluştur"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>Randevu</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 1: YENİ MÜŞTERİ EKLE                                       */}
      {/* ================================================================ */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-[#c88a53]/40 bg-white dark:bg-[#191411] p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-[#c88a53]" />
                <h3 className="text-base font-black text-stone-900 dark:text-[#fdf8f5]">
                  Yeni Müşteri Ekle
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-stone-200 dark:border-white/10 text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomerSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                  Ad Soyad *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Örn: Ahmet Yılmaz"
                  className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] px-3.5 text-sm font-semibold text-stone-900 dark:text-white outline-none focus:border-[#c88a53]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                  Telefon Numarası *
                </label>
                <input
                  type="tel"
                  required
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="05XX XXX XX XX"
                  className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] px-3.5 text-sm font-semibold text-stone-900 dark:text-white outline-none focus:border-[#c88a53]"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                  Berber Notu (İsteğe Bağlı)
                </label>
                <textarea
                  rows={2}
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  placeholder="Örn: Yanlar 1 numara, üst makas, sakal doğal..."
                  className="w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] p-3 text-sm font-medium text-stone-900 dark:text-white outline-none focus:border-[#c88a53]"
                />
              </div>

              {addError && (
                <div className="rounded-xl border border-rose-400/40 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                  {addError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="rounded-xl border border-stone-200 dark:border-white/10 px-4 py-2.5 text-xs font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={addingCustomer}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-4 py-2.5 text-xs font-black text-[#1a110b] shadow-md disabled:opacity-60 cursor-pointer"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{addingCustomer ? "Kaydediliyor..." : "Müşteriyi Kaydet"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL 2: MÜŞTERİ DETAY & DÜZENLEME ÇEKMECESİ                     */}
      {/* ================================================================ */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-stone-200 dark:border-[#c88a53]/45 bg-white dark:bg-[#191411] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-stone-200 dark:border-white/10 px-5 py-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-black text-stone-900 dark:text-[#fdf8f5] truncate">
                    {selectedCustomer.name}
                  </h3>
                  {editIsBlocked && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-500/25 px-2 py-0.5 text-[10px] font-black text-rose-700 dark:text-rose-300">
                      <Ban className="h-2.5 w-2.5" /> Engelli
                    </span>
                  )}
                </div>
                <p className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                  Toplam Ziyaret: {selectedCustomerAppointments.length} • Son Ziyaret:{" "}
                  {formatVisitDateTr(selectedCustomer.last_visit_at)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-stone-200 dark:border-white/10 text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <form
                id="customer-detail-form"
                onSubmit={handleSaveCustomerDetail}
                className="space-y-4"
              >
                {/* Ad & Telefon */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                      Ad Soyad *
                    </label>
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] px-3 text-sm font-semibold text-stone-900 dark:text-white outline-none focus:border-[#c88a53]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                      Telefon Numarası *
                    </label>
                    <input
                      type="tel"
                      required
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] px-3 text-sm font-semibold text-stone-900 dark:text-white outline-none focus:border-[#c88a53]"
                    />
                  </div>
                </div>

                {/* Berber Notu */}
                <div>
                  <label className="mb-1 flex items-center gap-1.5 text-xs font-bold text-stone-700 dark:text-[#e6ccb2]">
                    <StickyNote className="h-3.5 w-3.5 text-[#c88a53]" />
                    Berber Notu (Özel Kesim / Tercih)
                  </label>
                  <textarea
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Örn: Yanlar 1 numara, üst makas, sakal doğal, kahve sade içer..."
                    className="w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] p-3 text-sm font-medium text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:border-[#c88a53]"
                  />
                </div>

                {/* Gelmedi Sayacı & Engelleme Anahtarı */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Gelmedi Sayacı */}
                  <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] p-3">
                    <div className="text-xs font-extrabold text-stone-700 dark:text-[#e6ccb2] flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                      Gelmedi Sayacı
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setEditNoShowCount((c) => Math.max(0, c - 1))}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1c1613] text-stone-800 dark:text-white hover:border-[#c88a53] active:scale-95 cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="text-lg font-black text-amber-600 dark:text-amber-400">
                        {editNoShowCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditNoShowCount((c) => c + 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-stone-200 dark:border-white/10 bg-white dark:bg-[#1c1613] text-stone-800 dark:text-white hover:border-[#c88a53] active:scale-95 cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Engelleme Toggle */}
                  <div className="rounded-2xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] p-3 flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-stone-700 dark:text-[#e6ccb2] flex items-center gap-1.5">
                        <Ban className="h-3.5 w-3.5 text-rose-500" />
                        Online Engelle
                      </span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={editIsBlocked}
                        onClick={() => setEditIsBlocked((v) => !v)}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
                          editIsBlocked
                            ? "bg-rose-500"
                            : "bg-stone-300 dark:bg-stone-700"
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            editIsBlocked ? "translate-x-6" : "translate-x-1"
                          }`}
                        />
                      </button>
                    </div>
                    <p className="mt-1.5 text-[10px] leading-snug text-stone-500 dark:text-stone-400">
                      {editIsBlocked
                        ? "Online randevu engellenir. Panelden manuel eklemede sadece uyarı görünür."
                        : "Müşteri online randevu alabilir."}
                    </p>
                  </div>
                </div>

                {detailError && (
                  <div className="rounded-xl border border-rose-400/40 bg-rose-50 dark:bg-rose-950/30 p-2.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                    {detailError}
                  </div>
                )}
              </form>

              {/* Geçmiş Randevular Özeti (Salt Okunur) */}
              <div className="border-t border-stone-200 dark:border-white/10 pt-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h4 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-stone-600 dark:text-[#e6ccb2]/80">
                    <CalendarDays className="h-3.5 w-3.5 text-[#c88a53]" />
                    Geçmiş Randevular Özeti
                  </h4>
                  <span className="rounded-full bg-stone-100 dark:bg-white/10 px-2 py-0.5 text-[10px] font-black text-stone-700 dark:text-stone-300">
                    {selectedCustomerAppointments.length} Ziyaret
                  </span>
                </div>

                {selectedCustomerAppointments.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-stone-200 dark:border-white/10 p-3 text-center text-xs text-stone-500 dark:text-stone-400">
                    Bu müşteriye ait kayıtlı randevu geçmişi bulunamadı.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                    {selectedCustomerAppointments.map((apt) => {
                      const badge = getStatusBadge(apt.status);
                      const servicesText =
                        apt.services?.map((s) => s.name).join(" + ") || "Hizmet";
                      return (
                        <div
                          key={apt.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#120e0c] px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-stone-900 dark:text-white">
                              {apt.dateLabel || apt.appointment_date || apt.dayId} •{" "}
                              {apt.appointment_time || apt.time}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] text-stone-500 dark:text-stone-400 truncate">
                              <Scissors className="h-3 w-3 shrink-0 text-[#c88a53]" />
                              <span className="truncate">{servicesText}</span>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#14100d] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  const target = selectedCustomer;
                  setSelectedCustomer(null);
                  onBookCustomer({
                    name: editName.trim() || target.name,
                    phone: editPhone.trim() || target.phone,
                    isBlocked: editIsBlocked,
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#c88a53]/40 bg-amber-50 dark:bg-[#c88a53]/15 px-3 py-2 text-xs font-black text-amber-900 dark:text-[#e6ccb2] hover:bg-amber-100 dark:hover:bg-[#c88a53]/25 transition cursor-pointer"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Randevu Ekle</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCustomer(null)}
                  className="rounded-xl border border-stone-200 dark:border-white/10 px-3.5 py-2 text-xs font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
                >
                  Kapat
                </button>
                <button
                  type="submit"
                  form="customer-detail-form"
                  disabled={savingDetail}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-4 py-2 text-xs font-black text-[#1a110b] shadow-md disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{savingDetail ? "Kaydediliyor..." : "Kaydet"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
