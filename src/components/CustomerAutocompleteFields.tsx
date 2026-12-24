"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  User,
  Phone,
  Loader2,
  AlertTriangle,
  StickyNote,
  CheckCircle2,
} from "lucide-react";
import {
  CustomerRecord,
  searchShopCustomers,
} from "@/lib/customers";
import { formatPhoneDisplay } from "@/lib/whatsapp";
import type { Appointment } from "@/data/mockData";

interface CustomerAutocompleteFieldsProps {
  shopId: string;
  fallbackAppointments?: Appointment[];
  nameValue: string;
  phoneValue: string;
  onNameChange: (val: string) => void;
  onPhoneChange: (val: string) => void;
  onSelectCustomer?: (customer: CustomerRecord) => void;
  variant?: "admin" | "modal";
}

type ActiveField = "name" | "phone" | null;

export default function CustomerAutocompleteFields({
  shopId,
  fallbackAppointments,
  nameValue,
  phoneValue,
  onNameChange,
  onPhoneChange,
  onSelectCustomer,
  variant = "admin",
}: CustomerAutocompleteFieldsProps) {
  const [activeField, setActiveField] = useState<ActiveField>(null);
  const [results, setResults] = useState<CustomerRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [justSelectedId, setJustSelectedId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const reqIdRef = useRef(0);
  const skipNextSearchRef = useRef(false);
  const fallbackAppointmentsRef = useRef(fallbackAppointments);
  fallbackAppointmentsRef.current = fallbackAppointments;

  const activeQuery =
    activeField === "name"
      ? nameValue.trim()
      : activeField === "phone"
      ? phoneValue.trim()
      : "";

  // Dışarı tıklanınca öneri listesini kapat
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setActiveField(null);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, []);

  // Debounced canlı arama (sadece aktif dükkanın shop_id'si ile izole)
  useEffect(() => {
    if (!activeField || !shopId) {
      setResults([]);
      setLoading(false);
      return;
    }

    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const minChars = activeField === "phone" ? 3 : 2;
    if (activeQuery.length < minChars) {
      setResults([]);
      setLoading(false);
      setHighlightedIndex(-1);
      return;
    }

    const currentReqId = ++reqIdRef.current;
    setLoading(true);

    const timer = setTimeout(async () => {
      const found = await searchShopCustomers(shopId, activeQuery, {
        limit: 7,
        fallbackAppointments: fallbackAppointmentsRef.current,
      });
      if (reqIdRef.current !== currentReqId) return;
      setResults(found);
      setHighlightedIndex(found.length > 0 ? 0 : -1);
      setLoading(false);
    }, 180);

    return () => clearTimeout(timer);
  }, [activeField, activeQuery, shopId]);

  const handleSelect = (customer: CustomerRecord) => {
    skipNextSearchRef.current = true;
    const formattedPhone =
      formatPhoneDisplay(customer.phone) || customer.phone || "";
    onNameChange(customer.name);
    onPhoneChange(formattedPhone);
    setJustSelectedId(customer.id);
    setResults([]);
    setActiveField(null);
    setHighlightedIndex(-1);
    onSelectCustomer?.(customer);
    setTimeout(() => setJustSelectedId(null), 1500);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!activeField || results.length === 0) {
      if (e.key === "Escape") setActiveField(null);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        prev <= 0 ? results.length - 1 : prev - 1
      );
    } else if (e.key === "Enter" && highlightedIndex >= 0) {
      e.preventDefault();
      handleSelect(results[highlightedIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setActiveField(null);
    }
  };

  const showDropdown =
    activeField !== null &&
    activeQuery.length >= (activeField === "phone" ? 3 : 2) &&
    (loading || results.length > 0);

  const isModal = variant === "modal";

  const renderDropdown = (field: "name" | "phone") => {
    if (!showDropdown || activeField !== field) return null;

    return (
      <div
        role="listbox"
        className={
          isModal
            ? "absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-[#c88a53]/45 bg-[#1b1410] p-1 shadow-2xl shadow-black/80"
            : "absolute left-0 right-0 top-full z-50 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-stone-200 dark:border-[#c88a53]/40 bg-white dark:bg-[#1c1613] p-1 shadow-xl shadow-black/25 dark:shadow-black/70"
        }
      >
        {loading && results.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-2.5 text-xs text-stone-500 dark:text-[#e6ccb2]/70">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#c88a53]" />
            <span>Kayıtlı müşteriler aranıyor...</span>
          </div>
        ) : (
          results.map((c, idx) => {
            const isHighlighted = idx === highlightedIndex;
            const displayPhone = formatPhoneDisplay(c.phone) || c.phone;

            return (
              <button
                key={`${c.id}-${c.normalized_phone}`}
                type="button"
                role="option"
                aria-selected={isHighlighted}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(c);
                }}
                onMouseEnter={() => setHighlightedIndex(idx)}
                className={`flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition ${
                  isModal
                    ? isHighlighted
                      ? "bg-[#c88a53]/25 text-[#fdf8f5]"
                      : "text-[#fdf8f5]/90 hover:bg-[#c88a53]/15"
                    : isHighlighted
                    ? "bg-amber-50 dark:bg-[#c88a53]/25 text-stone-900 dark:text-[#fdf8f5]"
                    : "text-stone-800 dark:text-[#fdf8f5]/90 hover:bg-stone-100 dark:hover:bg-[#c88a53]/15"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs font-extrabold">
                      {c.name}
                    </span>
                    {c.is_blocked && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-bold text-rose-500 dark:text-rose-300">
                        <AlertTriangle className="h-2.5 w-2.5" /> Engelli
                      </span>
                    )}
                    {!c.is_blocked && c.no_show_count > 0 && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[9px] font-bold text-amber-600 dark:text-amber-300">
                        <AlertTriangle className="h-2.5 w-2.5" /> {c.no_show_count} Gelmedi
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-2 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                    <span>{displayPhone}</span>
                  </div>
                  {c.notes && c.notes.trim() !== "" && (
                    <div className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-stone-500 dark:text-[#e6ccb2]/65">
                      <StickyNote className="h-2.5 w-2.5 shrink-0 text-[#c88a53]" />
                      <span className="truncate">{c.notes}</span>
                    </div>
                  )}
                </div>
                <span className="shrink-0 self-center rounded-md border border-[#c88a53]/35 bg-[#c88a53]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#9a6334] dark:text-[#e6ccb2]">
                  Seç
                </span>
              </button>
            );
          })
        )}
      </div>
    );
  };

  if (isModal) {
    const modalInputCls =
      "w-full rounded-xl border border-[#c88a53]/30 bg-[#14100d] px-3.5 py-2.5 text-sm text-[#fdf8f5] placeholder-[#e6ccb2]/40 outline-none focus:border-[#e6ccb2]/70";
    const modalLabelCls =
      "mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#e6ccb2]";

    return (
      <div
        ref={containerRef}
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
      >
        <div className="relative">
          <div className="flex items-center justify-between">
            <label className={modalLabelCls}>
              <User className="h-3.5 w-3.5 text-[#c88a53]" /> Müşteri Adı
            </label>
            <span className="text-[10px] text-[#e6ccb2]/50">
              {justSelectedId ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-400">
                  <CheckCircle2 className="h-3 w-3" /> Kayıtlı müşteri seçildi
                </span>
              ) : (
                <>İsteğe Bağlı (Boşsa &ldquo;Misafir&rdquo;)</>
              )}
            </span>
          </div>
          <input
            type="text"
            autoComplete="off"
            value={nameValue}
            onFocus={() => setActiveField("name")}
            onChange={(e) => {
              onNameChange(e.target.value);
              setActiveField("name");
            }}
            onKeyDown={handleKeyDown}
            placeholder="İsim yazın (kayıtlı müşteriler otomatik çıkar)"
            className={modalInputCls}
          />
          {renderDropdown("name")}
        </div>

        <div className="relative">
          <div className="flex items-center justify-between">
            <label className={modalLabelCls}>
              <Phone className="h-3.5 w-3.5 text-[#c88a53]" /> Telefon Numarası
            </label>
            <span className="text-[10px] text-[#e6ccb2]/50">İsteğe Bağlı</span>
          </div>
          <input
            type="tel"
            autoComplete="off"
            value={phoneValue}
            onFocus={() => setActiveField("phone")}
            onChange={(e) => {
              onPhoneChange(e.target.value);
              setActiveField("phone");
            }}
            onKeyDown={handleKeyDown}
            placeholder="05XX XXX XX XX (Opsiyonel)"
            className={modalInputCls}
          />
          {renderDropdown("phone")}
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div className="relative flex items-center">
        <div className="pointer-events-none absolute left-3 flex items-center text-[#dfc39e]">
          <User className="h-4 w-4" />
        </div>
        <input
          type="text"
          autoComplete="off"
          value={nameValue}
          onFocus={() => setActiveField("name")}
          onChange={(e) => {
            onNameChange(e.target.value);
            setActiveField("name");
          }}
          onKeyDown={handleKeyDown}
          placeholder="Müşteri Adı (Yazdıkça kayıtlılar çıkar)"
          className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] pl-9 pr-3 text-xs sm:text-sm font-semibold text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none transition-all focus:border-[#dfc39e] focus:ring-2 focus:ring-[#dfc39e]/20"
        />
        {renderDropdown("name")}
      </div>

      <div className="relative flex items-center">
        <div className="pointer-events-none absolute left-3 flex items-center text-emerald-500">
          <Phone className="h-4 w-4" />
        </div>
        <input
          type="tel"
          autoComplete="off"
          value={phoneValue}
          onFocus={() => setActiveField("phone")}
          onChange={(e) => {
            onPhoneChange(e.target.value);
            setActiveField("phone");
          }}
          onKeyDown={handleKeyDown}
          placeholder="Telefon (İsteğe Bağlı: 05XX...)"
          className="h-10 w-full rounded-xl border border-stone-200 dark:border-white/10 bg-stone-50 dark:bg-[#181411] pl-9 pr-3 text-xs sm:text-sm font-semibold text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none transition-all focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
        />
        {renderDropdown("phone")}
      </div>
    </div>
  );
}
