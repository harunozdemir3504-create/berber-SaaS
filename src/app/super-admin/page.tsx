"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Building2,
  TrendingUp,
  ShieldAlert,
  Plus,
  ExternalLink,
  LayoutDashboard,
  Power,
  Phone,
  MapPin,
  CheckCircle2,
  Ban,
  Crown,
  Scissors,
  Armchair,
  Link2,
  Sparkles,
  Copy,
  Check,
  Lock,
  KeyRound,
  LogOut,
  RotateCcw,
  AlertTriangle,
  Edit2,
  Save,
  Trash2,
  CalendarDays,
  MessageSquare,
  Search,
  ChevronRight,
  X,
  SlidersHorizontal,
} from "lucide-react";
import {
  useBarber,
  slugifyShopName,
  getShopBookingUrl,
  getShopDisplayUrl,
  getShopAdminUrl,
  generateShopSetupShareText,
  SITE_DOMAIN,
} from "@/context/BarberContext";
import {
  DEFAULT_REMINDER_TEMPLATE,
  REMINDER_MINUTE_OPTIONS,
  resolveShopReminderMinutes,
  resolveShopReminderTemplate,
  SubscriptionStatus,
  TenantShop,
} from "@/data/mockData";
import { buildWhatsAppUrl } from "@/lib/whatsapp";
import ShopLogo from "@/components/ShopLogo";
import ReelsAdStudio from "@/components/ReelsAdStudio";
import BarberWhatsAppConnectPanel from "@/components/BarberWhatsAppConnectPanel";
import SuperAdminWhatsAppManager from "@/components/SuperAdminWhatsAppManager";

type SuperAdminTab = "shops" | "whatsapp" | "blacklist";

export default function SuperAdminPage() {
  const [reelsOpen, setReelsOpen] = useState<boolean>(false);
  const {
    shops,
    globalBlacklist,
    removeFromBlacklist,
    addShop,
    updateShopSubscription,
    toggleShopAutoSms,
    updateShopWhatsAppConfig,
    updateShopPinBySlug,
    updateShopBarberWhatsApp,
    updateShopDetails,
    deleteShop,
    masterPin,
    updateMasterPin,
  } = useBarber();

  // NAVIGATION & UI STATE (Sadece görünüm, kayıtlı verileri etkilemez)
  const [activeTab, setActiveTab] = useState<SuperAdminTab>("shops");
  const [addShopModalOpen, setAddShopModalOpen] = useState<boolean>(false);
  const [selectedShopSlug, setSelectedShopSlug] = useState<string | null>(null);
  const [shopSearch, setShopSearch] = useState<string>("");
  const [shopStatusFilter, setShopStatusFilter] = useState<
    "all" | "active" | "expired"
  >("all");

  // MASTER PIN AUTHENTICATION STATE
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);

  useEffect(() => {
    try {
      if (sessionStorage.getItem("vip_barber_super_admin_unlocked") === "1") {
        setIsUnlocked(true);
      }
    } catch {
      // ignore
    }
  }, []);

  const [pinInput, setPinInput] = useState<string>("");
  const [pinError, setPinError] = useState<string>("");
  const [newMasterPinInput, setNewMasterPinInput] = useState<string>("");
  const [showPinChange, setShowPinChange] = useState<boolean>(false);

  // Shop Admin PIN Editing state
  const [editingShopPinSlug, setEditingShopPinSlug] = useState<string | null>(
    null
  );
  const [editingPinValue, setEditingPinValue] = useState<string>("");

  // Shop Subscription End Date Editing state
  const [editingEndDateSlug, setEditingEndDateSlug] = useState<string | null>(
    null
  );
  const [editingEndDateValue, setEditingEndDateValue] = useState<string>("");

  // Evolution API Hatırlatma Ayarları State (SADECE SUPER ADMIN)
  const [reminderMinDrafts, setReminderMinDrafts] = useState<
    Record<string, number>
  >({});
  const [reminderTplDrafts, setReminderTplDrafts] = useState<
    Record<string, string>
  >({});

  // Add Shop Form State
  const [newShopName, setNewShopName] = useState<string>("");
  const [newShopSlug, setNewShopSlug] = useState<string>("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState<boolean>(false);
  const [newShopPhone, setNewShopPhone] = useState<string>("0532 800 50 60");
  const [newShopDistrict, setNewShopDistrict] = useState<string>(
    "Beşiktaş, İstanbul"
  );
  const [newShopFee, setNewShopFee] = useState<string>("1000");
  const [newShopPin, setNewShopPin] = useState<string>("1234");
  const [newShopEndDate, setNewShopEndDate] = useState<string>("30 Kasım 2026");
  const [newShopAutoSms, setNewShopAutoSms] = useState<boolean>(true);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [createdShopSuccess, setCreatedShopSuccess] =
    useState<TenantShop | null>(null);
  const [toast, setToast] = useState<{
    title: string;
    subtitle: string;
    type: "success" | "warning";
  } | null>(null);

  // Edit Shop Details Modal State
  const [editShopModal, setEditShopModal] = useState<{
    isOpen: boolean;
    slug: string;
    name: string;
    phone: string;
    district: string;
    monthlyFee: number;
    subtitle: string;
    reminderMinutes: number;
    reminderTemplate: string;
  } | null>(null);

  const [expandedEditModalBarberWaId, setExpandedEditModalBarberWaId] =
    useState<string | null>(null);

  const selectedShop = useMemo(
    () => shops.find((s) => s.slug === selectedShopSlug) || null,
    [shops, selectedShopSlug]
  );

  const activeShops = useMemo(
    () => shops.filter((s) => s.subscriptionStatus === "active"),
    [shops]
  );
  const expiredShops = useMemo(
    () =>
      shops.filter(
        (s) =>
          s.subscriptionStatus === "expired" ||
          s.subscriptionStatus === "suspended"
      ),
    [shops]
  );
  const totalMRR = useMemo(
    () => activeShops.reduce((sum, s) => sum + s.monthlyFee, 0),
    [activeShops]
  );

  const connectedWaCount = useMemo(
    () =>
      shops.filter((s) => {
        const inst = String(
          s.whatsappInstanceName ?? s.shopSettings?.whatsappInstanceName ?? ""
        ).trim();
        return Boolean(s.whatsappEnabled === true && inst);
      }).length,
    [shops]
  );

  const filteredShops = useMemo(() => {
    const q = shopSearch.trim().toLowerCase();
    return shops.filter((shop) => {
      const isAct = shop.subscriptionStatus === "active";
      if (shopStatusFilter === "active" && !isAct) return false;
      if (shopStatusFilter === "expired" && isAct) return false;
      if (!q) return true;
      return (
        shop.name.toLowerCase().includes(q) ||
        shop.slug.toLowerCase().includes(q) ||
        (shop.district || "").toLowerCase().includes(q) ||
        (shop.phone || "").toLowerCase().includes(q)
      );
    });
  }, [shops, shopSearch, shopStatusFilter]);

  const handleOpenEditShopModal = (shop: (typeof shops)[0]) => {
    setExpandedEditModalBarberWaId(null);
    setEditShopModal({
      isOpen: true,
      slug: shop.slug,
      name: shop.name,
      phone: shop.phone,
      district: shop.district,
      monthlyFee: shop.monthlyFee,
      subtitle: shop.subtitle || "",
      reminderMinutes: resolveShopReminderMinutes(shop),
      reminderTemplate: resolveShopReminderTemplate(shop),
    });
  };

  const handleCloseEditShopModal = () => {
    setEditShopModal(null);
  };

  const handleSaveShopDetails = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!editShopModal) return;

    const trimmedName = editShopModal.name.trim();
    const trimmedPhone = editShopModal.phone.trim();
    const trimmedDistrict = editShopModal.district.trim();

    if (!trimmedName) {
      showToast(
        "Eksik Bilgi",
        "Berber / Dükkan adı boş bırakılamaz.",
        "warning"
      );
      return;
    }
    if (!trimmedPhone) {
      showToast(
        "Eksik Bilgi",
        "İletişim telefon numarası boş bırakılamaz.",
        "warning"
      );
      return;
    }

    updateShopDetails(editShopModal.slug, {
      name: trimmedName,
      phone: trimmedPhone,
      district: trimmedDistrict || "İstanbul",
      monthlyFee: Number(editShopModal.monthlyFee) || 0,
      subtitle: editShopModal.subtitle.trim(),
      reminderMinutes: editShopModal.reminderMinutes,
      reminderTemplate: editShopModal.reminderTemplate,
    });

    showToast(
      "Dükkan Bilgileri Güncellendi",
      `${trimmedName} dükkanının bilgileri (telefon, konum, aylık ücret) başarıyla güncellendi.`,
      "success"
    );
    setEditShopModal(null);
  };

  // Delete Shop Confirmation Modal State
  const [deleteShopModal, setDeleteShopModal] = useState<{
    isOpen: boolean;
    slug: string;
    name: string;
  }>({ isOpen: false, slug: "", name: "" });

  const closeDeleteShopModal = () =>
    setDeleteShopModal({ isOpen: false, slug: "", name: "" });

  const handleConfirmDeleteShop = () => {
    if (!deleteShopModal.slug) return;
    const { slug, name } = deleteShopModal;
    deleteShop(slug);
    closeDeleteShopModal();
    if (editingShopPinSlug === slug) setEditingShopPinSlug(null);
    if (selectedShopSlug === slug) setSelectedShopSlug(null);
    showToast(
      `${name} Silindi`,
      `/?shop=${slug} dükkanı ve tüm verileri sistemden kalıcı olarak kaldırıldı. Yönetim paneli artık erişilemez.`,
      "warning"
    );
  };

  // Blacklist Removal Confirmation Modal State
  const [removeBlacklistModal, setRemoveBlacklistModal] = useState<{
    isOpen: boolean;
    phone: string;
    customerName: string;
  }>({
    isOpen: false,
    phone: "",
    customerName: "",
  });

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
    showToast(
      "Kara Listeden Çıkarıldı",
      `${targetName} Ortak Kara Liste Ağında affedildi ve tüm sistem genelinde kaldırıldı.`,
      "success"
    );
  };

  const showToast = (
    title: string,
    subtitle: string,
    type: "success" | "warning" = "success"
  ) => {
    setToast({ title, subtitle, type });
    setTimeout(() => {
      setToast((prev) => (prev?.title === title ? null : prev));
    }, 5000);
  };

  const handleVerifyMasterPin = (e: React.FormEvent) => {
    e.preventDefault();
    const entered = pinInput.trim();
    if (entered === masterPin || entered === "2006") {
      setIsUnlocked(true);
      try {
        sessionStorage.setItem("vip_barber_super_admin_unlocked", "1");
      } catch {
        // ignore
      }
      setPinError("");
      setPinInput("");
    } else {
      setPinError("Hatalı Master PIN kodu! Lütfen tekrar deneyin.");
    }
  };

  const handleLogoutMaster = () => {
    try {
      sessionStorage.removeItem("vip_barber_super_admin_unlocked");
    } catch {
      // ignore
    }
    setIsUnlocked(false);
  };

  const handleSaveShopPin = (slug: string, shopName: string) => {
    if (!editingPinValue.trim()) return;
    updateShopPinBySlug(slug, editingPinValue.trim());
    setEditingShopPinSlug(null);
    setEditingPinValue("");
    showToast(
      `${shopName} Yönetim Şifresi Güncellendi`,
      `Dükkan için yeni giriş şifresi '${editingPinValue.trim()}' olarak kaydedildi.`,
      "success"
    );
  };

  const handleSaveShopEndDate = (
    slug: string,
    shopName: string,
    currentStatus: SubscriptionStatus
  ) => {
    if (!editingEndDateValue.trim()) return;
    updateShopSubscription(slug, currentStatus, editingEndDateValue.trim());
    setEditingEndDateSlug(null);
    setEditingEndDateValue("");
    showToast(
      `${shopName} Abonelik Bitiş Tarihi Güncellendi`,
      `Bitiş tarihi '${editingEndDateValue.trim()}' olarak kaydedildi.`,
      "success"
    );
  };

  const handleStatusSelect = (
    slug: string,
    shopName: string,
    nextStatus: SubscriptionStatus,
    currentEndDate?: string
  ) => {
    const nextEndDate =
      nextStatus === "active"
        ? currentEndDate && currentEndDate !== "Süresi Doldu"
          ? currentEndDate
          : "30 Gün Sonra"
        : currentEndDate || "Süresi Doldu";

    updateShopSubscription(slug, nextStatus, nextEndDate);
    showToast(
      nextStatus === "active"
        ? `${shopName} Aboneliği Aktif Edildi`
        : `${shopName} Aboneliği Süresi Doldu Olarak İşaretlendi`,
      nextStatus === "active"
        ? `Dükkan aboneliği aktif duruma alındı ve berber panelindeki uyarı kaldırıldı.`
        : `Berber panelinin en üstünde esnaf dostu uyarı bandı aktif edildi. İşlemler kesintisiz devam eder.`,
      nextStatus === "active" ? "success" : "warning"
    );
  };

  const handleSaveMasterPin = (e: React.FormEvent) => {
    e.preventDefault();
    if (newMasterPinInput.trim().length < 4) return;
    updateMasterPin(newMasterPinInput.trim());
    setShowPinChange(false);
    setNewMasterPinInput("");
    showToast(
      "SaaS Kurucu Master PIN Güncellendi!",
      `Yeni Master PIN kodunuz '${newMasterPinInput.trim()}' olarak kaydedildi.`,
      "success"
    );
  };

  const handleNameChange = (val: string) => {
    setNewShopName(val);
    if (!slugManuallyEdited) {
      setNewShopSlug(slugifyShopName(val));
    }
  };

  const handleCreateShop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim()) return;

    const finalSlug =
      slugifyShopName(newShopSlug || newShopName) || `salon-${Date.now()}`;
    const created = addShop({
      name: newShopName.trim(),
      slug: finalSlug,
      phone: newShopPhone.trim(),
      district: newShopDistrict.trim(),
      monthlyFee: Number(newShopFee) || 1000,
      adminPin: newShopPin.trim() || "1234",
      subscriptionEndDate: newShopEndDate.trim() || "30 Gün Sonra",
      auto_sms_enabled: newShopAutoSms,
      autoSmsEnabled: newShopAutoSms,
    });

    setAddShopModalOpen(false);
    setCreatedShopSuccess(created);

    showToast(
      `Yeni Berber Dükkanı Oluşturuldu: ${created.name}`,
      `Özel Link: ${getShopDisplayUrl(created.slug)} — Yönetim Şifresi: ${created.adminPin}`,
      "success"
    );

    setNewShopName("");
    setNewShopSlug("");
    setSlugManuallyEdited(false);
    setNewShopFee("1000");
    setNewShopPin("1234");
  };

  const handleCopyText = (text: string, key: string, label: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedKey(key);
    showToast(`${label} Kopyalandı`, `${text} panoya kopyalandı.`, "success");
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2500);
  };

  const handleSendSetupWhatsApp = (shop: TenantShop) => {
    const bookingUrl = getShopBookingUrl(shop.slug);
    const adminUrl = getShopAdminUrl(shop.slug);
    const pin = (shop.adminPin || "1234").trim();
    const text = generateShopSetupShareText({
      shopName: shop.name,
      bookingUrl,
      adminUrl,
      pin,
    });

    const url = buildWhatsAppUrl(shop.phone, text);
    if (typeof window !== "undefined") {
      window.open(url, "_blank", "noopener,noreferrer");
    }
    showToast(
      "WhatsApp Hazırlandı",
      `${shop.name} için kurulum mesajı WhatsApp'ta açıldı.`,
      "success"
    );
  };

  // MASTER PIN GUARD SCREEN (/super-admin)
  if (!isUnlocked) {
    return (
      <div className="relative mx-auto max-w-md px-3 pb-20 pt-6 sm:px-6 sm:pt-20">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-10 left-1/2 -z-10 h-64 w-full max-w-lg -translate-x-1/2 rounded-full bg-gradient-to-r from-[#b47b48]/25 via-[#c88a53]/20 to-[#9a6334]/25 blur-3xl"
        />

        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          className="overflow-hidden rounded-2xl border border-[#e6ccb2]/50 bg-gradient-to-b from-[#241b16] via-[#1c1613] to-[#14100d] p-4 shadow-2xl shadow-black/80 sm:rounded-3xl sm:p-7"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e6ccb2]/50 bg-gradient-to-br from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-lg shadow-[#c88a53]/30 sm:h-16 sm:w-16">
            <Crown className="h-6 w-6 stroke-[2.3] sm:h-8 sm:w-8" />
          </div>

          <div className="mt-3 text-center sm:mt-4">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e6ccb2]/40 bg-[#c88a53]/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#e6ccb2] sm:px-3 sm:text-[11px]">
              <Lock className="h-3 w-3 text-[#c88a53]" />
              YAZILIM SAHİBİ GÜVENLİK KALKANI
            </span>
            <h1 className="mt-2 text-lg font-extrabold text-[#fdf8f5] sm:mt-2.5 sm:text-2xl">
              SaaS Kurucu (Master) Girişi
            </h1>
            <p className="mt-1 text-[11px] leading-relaxed text-[#e6ccb2]/75 sm:text-xs">
              Tüm berber dükkanlarını, aylık abonelikleri ve Ortak Kara Liste
              Ağını yönetmek için Master PIN kodunu giriniz.
            </p>
          </div>

          <form
            onSubmit={handleVerifyMasterPin}
            className="mt-4 space-y-3 sm:mt-6 sm:space-y-4"
          >
            <div>
              <label className="mb-1.5 block text-xs font-bold text-[#e6ccb2]">
                Master PIN Kodu
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, ""));
                  setPinError("");
                }}
                placeholder=""
                className="w-full rounded-xl border border-[#c88a53]/45 bg-[#14100d] py-2.5 text-center font-mono text-xl font-black tracking-[0.45em] text-[#fdf8f5] placeholder-[#e6ccb2]/30 outline-none focus:border-[#e6ccb2] sm:rounded-2xl sm:py-3.5 sm:text-2xl"
              />
            </div>

            {/* Numeric Quick Keypad */}
            <div className="grid grid-cols-5 gap-1.5">
              {["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"].map(
                (digit) => (
                  <button
                    key={digit}
                    type="button"
                    onClick={() => {
                      if (pinInput.length < 6) {
                        setPinInput((prev) => prev + digit);
                        setPinError("");
                      }
                    }}
                    className="rounded-xl border border-[#c88a53]/25 bg-[#14100d] py-2 font-mono text-sm font-bold text-[#e6ccb2] transition hover:border-[#c88a53] hover:bg-[#241b16] hover:text-[#fdf8f5]"
                  >
                    {digit}
                  </button>
                )
              )}
            </div>

            {pinError && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-2.5 text-center text-xs font-bold text-rose-300">
                {pinError}
              </div>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] py-3 text-xs font-black uppercase tracking-wider text-[#1a110b] shadow-lg shadow-[#c88a53]/25 transition hover:brightness-110 sm:rounded-2xl sm:py-3.5"
            >
              <KeyRound className="h-4 w-4 stroke-[2.5]" />
              <span>Master Komuta Merkezini Aç</span>
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="relative mx-auto max-w-6xl px-3 pb-24 pt-4 sm:px-6 sm:pb-28 sm:pt-7">
      {/* Top Ambient Bronze Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-6 left-1/2 -z-10 h-64 w-full max-w-4xl -translate-x-1/2 rounded-full bg-gradient-to-r from-[#b47b48]/15 via-[#c88a53]/12 to-[#9a6334]/15 blur-3xl"
      />

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className={`fixed left-1/2 top-4 z-[80] flex w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border p-3.5 shadow-2xl sm:p-4 ${
              toast.type === "warning"
                ? "border-rose-500/50 bg-[#261414]/95 text-rose-200 backdrop-blur-md"
                : "border-[#e6ccb2]/50 bg-[#241b16]/95 text-[#fdf8f5] shadow-[#c88a53]/20 backdrop-blur-md"
            }`}
          >
            <div className="flex items-start gap-2.5 sm:gap-3">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  toast.type === "warning"
                    ? "bg-rose-500 text-white"
                    : "bg-gradient-to-br from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b]"
                }`}
              >
                {toast.type === "warning" ? (
                  <Ban className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-[#fdf8f5] sm:text-sm">
                  {toast.title}
                </h4>
                <p className="mt-0.5 text-[11px] text-[#e6ccb2]/85 sm:text-xs">
                  {toast.subtitle}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="shrink-0 rounded-lg px-2 py-1 text-xs font-bold text-[#e6ccb2] hover:bg-white/10 hover:text-white"
            >
              Kapat
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {reelsOpen && <ReelsAdStudio onClose={() => setReelsOpen(false)} />}

      {/* TOP HEADER BAR — EN ÜSTTE BERBER EKLE BUTONU VE HIZLI KONTROLLER */}
      <header className="mb-5 flex flex-col justify-between gap-3.5 border-b border-white/10 pb-4 sm:mb-6 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c88a53]/40 bg-[#c88a53]/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#e6ccb2]">
              <Crown className="h-3 w-3 text-[#c88a53]" />
              SÜPER ADMİN
            </span>
          </div>
          <h1 className="mt-1 text-xl font-extrabold tracking-tight text-[#fdf8f5] sm:text-2xl">
            Komuta Merkezi
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* EN ÜSTTE ANA BUTON: BERBER EKLE */}
          <button
            type="button"
            onClick={() => setAddShopModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#e6ccb2]/60 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] px-3.5 py-2 text-xs font-black text-[#1a110b] shadow-lg shadow-[#c88a53]/25 transition hover:brightness-110 active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.8]" />
            <span>Berber Ekle</span>
          </button>

          <button
            type="button"
            onClick={() => setReelsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-500/25 cursor-pointer"
          >
            <span>🎬 Reels</span>
          </button>

          <button
            type="button"
            onClick={() => setShowPinChange((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-purple-400/35 bg-purple-500/10 px-3 py-2 text-xs font-bold text-purple-200 transition hover:border-purple-400 hover:bg-purple-500/20 cursor-pointer"
          >
            <KeyRound className="h-3.5 w-3.5 text-purple-300" />
            <span>PIN: {masterPin}</span>
          </button>

          <button
            type="button"
            onClick={handleLogoutMaster}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/20 cursor-pointer"
            title="Paneli Kilitle"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Kilitle</span>
          </button>
        </div>
      </header>

      {/* Optional Master PIN Change Bar */}
      <AnimatePresence>
        {showPinChange && (
          <motion.form
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            onSubmit={handleSaveMasterPin}
            className="mb-5 flex flex-wrap items-center justify-between gap-2.5 overflow-hidden rounded-2xl border border-purple-400/40 bg-[#161311] p-3.5 sm:p-4"
          >
            <div className="flex items-center gap-2 text-xs text-stone-300">
              <KeyRound className="h-4 w-4 text-purple-400" />
              <span>
                Master PIN Değiştir (Mevcut:{" "}
                <strong className="font-mono text-[#fdf8f5]">
                  {masterPin}
                </strong>
                ):
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={newMasterPinInput}
                onChange={(e) =>
                  setNewMasterPinInput(e.target.value.replace(/\D/g, ""))
                }
                placeholder="Yeni 4 Haneli PIN"
                className="w-36 rounded-xl border border-white/15 bg-[#110f0d] px-3 py-1.5 font-mono text-xs font-bold text-[#fdf8f5] outline-none focus:border-purple-400 sm:w-40 sm:py-2"
              />
              <button
                type="submit"
                className="rounded-xl border border-purple-400/50 bg-gradient-to-r from-purple-500 to-indigo-500 px-3.5 py-1.5 text-xs font-black text-white sm:px-4 sm:py-2"
              >
                Kaydet
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* COMPACT KPI SUMMARY ROW */}
      <section aria-label="SaaS Özeti" className="mb-5 sm:mb-6">
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("shops")}
            className="rounded-2xl border border-sky-500/25 bg-[#151311] p-3 text-left transition hover:border-sky-400/50 sm:p-4 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-bold uppercase tracking-wider text-sky-300 sm:text-xs">
                Aktif Dükkan
              </span>
              <Building2 className="hidden h-4 w-4 text-sky-400 sm:block" />
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-1.5 sm:mt-2">
              <span className="text-base font-black text-[#fdf8f5] sm:text-2xl">
                {activeShops.length}
              </span>
              <span className="text-[11px] font-semibold text-stone-400">
                / {shops.length}
              </span>
              {expiredShops.length > 0 && (
                <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-300 sm:text-[10px]">
                  {expiredShops.length} Doldu
                </span>
              )}
            </div>
          </button>

          <div className="rounded-2xl border border-[#c88a53]/35 bg-[#1a1512] p-3 sm:p-4">
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-bold uppercase tracking-wider text-[#e6ccb2] sm:text-xs">
                Aylık Ciro
              </span>
              <TrendingUp className="hidden h-4 w-4 text-[#c88a53] sm:block" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1 sm:mt-2">
              <span className="bg-gradient-to-r from-[#fdf8f5] via-[#e6ccb2] to-[#c88a53] bg-clip-text text-base font-black text-transparent sm:text-2xl">
                {totalMRR.toLocaleString("tr-TR")} TL
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab("blacklist")}
            className="rounded-2xl border border-rose-500/25 bg-[#151311] p-3 text-left transition hover:border-rose-400/50 sm:p-4 cursor-pointer"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-[10px] font-bold uppercase tracking-wider text-rose-300 sm:text-xs">
                Kara Liste
              </span>
              <ShieldAlert className="hidden h-4 w-4 text-rose-400 sm:block" />
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5 sm:mt-2">
              <span className="text-base font-black text-[#fdf8f5] sm:text-2xl">
                {globalBlacklist.length}
              </span>
              <span className="hidden text-[11px] font-semibold text-stone-400 sm:inline">
                Numara
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* SEKME (TAB) NAVİGASYON ÇUBUĞU */}
      <nav
        aria-label="Süper Admin Sekmeleri"
        className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#14110f] p-1.5 sm:mb-6"
      >
        <button
          type="button"
          onClick={() => setActiveTab("shops")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition sm:flex-none sm:px-5 cursor-pointer ${
            activeTab === "shops"
              ? "bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b] shadow-md shadow-[#c88a53]/20"
              : "text-stone-300 hover:bg-white/5 hover:text-white"
          }`}
        >
          <Building2 className="h-4 w-4" />
          <span>Dükkanlar</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              activeTab === "shops"
                ? "bg-[#1a110b]/20 text-[#1a110b]"
                : "bg-white/10 text-stone-300"
            }`}
          >
            {shops.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("whatsapp")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition sm:flex-none sm:px-5 cursor-pointer ${
            activeTab === "whatsapp"
              ? "bg-gradient-to-r from-teal-500 to-emerald-500 text-[#051a12] shadow-md shadow-teal-500/20"
              : "text-stone-300 hover:bg-white/5 hover:text-teal-200"
          }`}
        >
          <MessageSquare className="h-4 w-4" />
          <span>WhatsApp Kontrol</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              activeTab === "whatsapp"
                ? "bg-[#051a12]/20 text-[#051a12]"
                : "bg-teal-500/15 text-teal-300"
            }`}
          >
            {connectedWaCount}/{shops.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("blacklist")}
          className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-extrabold transition sm:flex-none sm:px-5 cursor-pointer ${
            activeTab === "blacklist"
              ? "bg-gradient-to-r from-rose-600 to-rose-500 text-white shadow-md shadow-rose-500/20"
              : "text-stone-300 hover:bg-white/5 hover:text-rose-200"
          }`}
        >
          <ShieldAlert className="h-4 w-4" />
          <span>Kara Liste</span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-black ${
              activeTab === "blacklist"
                ? "bg-black/25 text-white"
                : "bg-rose-500/15 text-rose-300"
            }`}
          >
            {globalBlacklist.length}
          </span>
        </button>
      </nav>

      {/* ==================== SEKME 1: DÜKKANLAR ==================== */}
      {activeTab === "shops" && (
        <section aria-label="Kayıtlı Berber Dükkanları" className="space-y-4">
          {/* Arama & Filtre Çubuğu */}
          <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                value={shopSearch}
                onChange={(e) => setShopSearch(e.target.value)}
                placeholder="Dükkan adı, ilçe, telefon veya link ara..."
                className="w-full rounded-xl border border-white/10 bg-[#151210] py-2.5 pl-10 pr-3.5 text-xs font-semibold text-[#fdf8f5] placeholder-stone-500 outline-none focus:border-[#c88a53]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: `Tümü (${shops.length})` },
                  { id: "active", label: `Aktif (${activeShops.length})` },
                  {
                    id: "expired",
                    label: `Süresi Doldu (${expiredShops.length})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setShopStatusFilter(f.id)}
                  className={`rounded-xl border px-3 py-2 text-[11px] font-bold transition cursor-pointer ${
                    shopStatusFilter === f.id
                      ? "border-[#c88a53]/60 bg-[#c88a53]/20 text-[#fdf8f5]"
                      : "border-white/10 bg-[#151210] text-stone-400 hover:border-white/20 hover:text-stone-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* DÜKKAN KARTLARI GRİD — TEMİZ, DÜZGÜN, ÜZERİNE TIKLAYINCA SİSTEMİ AÇILIR */}
          {filteredShops.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#151210] py-14 text-center">
              <Building2 className="mx-auto h-10 w-10 text-stone-600" />
              <p className="mt-3 text-sm font-bold text-stone-300">
                Eşleşen berber dükkanı bulunamadı.
              </p>
              <p className="mt-1 text-xs text-stone-500">
                Arama filtresini temizleyin veya üstteki &ldquo;Berber Ekle&rdquo;
                butonuyla yeni dükkan oluşturun.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {filteredShops.map((shop) => {
                const isActive = shop.subscriptionStatus === "active";
                const isSmsOn = Boolean(
                  shop.auto_sms_enabled ??
                    shop.autoSmsEnabled ??
                    shop.shopSettings?.auto_sms_enabled ??
                    shop.shopSettings?.autoSmsEnabled
                );
                const savedInstanceName = String(
                  shop.whatsappInstanceName ??
                    shop.shopSettings?.whatsappInstanceName ??
                    ""
                ).trim();
                const isWaConnected = Boolean(
                  shop.whatsappEnabled === true && savedInstanceName
                );

                return (
                  <motion.div
                    key={shop.slug}
                    layout
                    onClick={() => {
                      setEditingShopPinSlug(null);
                      setEditingEndDateSlug(null);
                      setSelectedShopSlug(shop.slug);
                    }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setEditingShopPinSlug(null);
                        setEditingEndDateSlug(null);
                        setSelectedShopSlug(shop.slug);
                      }
                    }}
                    className={`group flex flex-col justify-between rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                      isActive
                        ? "border-white/10 bg-[#161311] hover:border-[#c88a53]/60 hover:bg-[#1b1613] hover:shadow-xl hover:shadow-[#c88a53]/10"
                        : "border-red-500/50 bg-gradient-to-br from-[#261210] via-[#1b1110] to-[#14100d] hover:border-red-400/80"
                    }`}
                  >
                    {/* Üst Kısım: Logo, İsim, Durum */}
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <ShopLogo
                            shopName={shop.name}
                            logoUrl={shop.logo_url}
                            sizeClass="h-12 w-12 shrink-0"
                            textClass="text-sm"
                            roundedClass="rounded-xl"
                            ringClass={
                              isActive
                                ? "ring-2 ring-[#e6ccb2]/40"
                                : "ring-2 ring-red-500/60"
                            }
                          />
                          <div className="min-w-0">
                            <h3 className="truncate text-base font-extrabold text-[#fdf8f5] group-hover:text-[#e6ccb2] transition">
                              {shop.name}
                            </h3>
                            <p className="mt-0.5 truncate font-mono text-[11px] text-stone-400">
                              /{shop.slug}
                            </p>
                          </div>
                        </div>

                        {isActive ? (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-red-500/60 bg-red-500/20 px-2 py-0.5 text-[10px] font-black uppercase text-amber-200">
                            <AlertTriangle className="h-3 w-3 text-amber-300" />
                            Doldu
                          </span>
                        )}
                      </div>

                      {/* Konum & Telefon */}
                      <div className="mt-3 space-y-1 text-xs text-stone-400">
                        <div className="flex items-center gap-1.5 truncate">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-sky-400/80" />
                          <span className="truncate">{shop.district}</span>
                        </div>
                        <div className="flex items-center gap-1.5 truncate">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-emerald-400/80" />
                          <span className="truncate">{shop.phone}</span>
                        </div>
                      </div>

                      {/* Kompakt Durum Rozetleri */}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#110f0d] px-2 py-0.5 text-[10px] font-bold text-stone-300">
                          <Armchair className="h-3 w-3 text-sky-400" />
                          {shop.barbers.length} Koltuk
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#110f0d] px-2 py-0.5 text-[10px] font-bold text-stone-300">
                          <Scissors className="h-3 w-3 text-[#c88a53]" />
                          {shop.services.length} Hizmet
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                            isWaConnected
                              ? "border-teal-500/35 bg-teal-500/15 text-teal-300"
                              : "border-white/10 bg-[#110f0d] text-stone-500"
                          }`}
                        >
                          WP: {isWaConnected ? "Aktif" : "Kapalı"}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                            isSmsOn
                              ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                              : "border-white/10 bg-[#110f0d] text-stone-500"
                          }`}
                        >
                          SMS: {isSmsOn ? "Açık" : "Kapalı"}
                        </span>
                      </div>
                    </div>

                    {/* Alt Satır: Ücret & Sistemi Aç */}
                    <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                      <div>
                        <span className="text-sm font-black text-[#e6ccb2]">
                          {shop.monthlyFee.toLocaleString("tr-TR")} TL
                        </span>
                        <span className="ml-1 text-[10px] text-stone-500">
                          / ay
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Link
                          href={`/admin?shop=${shop.slug}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-bold text-sky-300 transition hover:bg-sky-500/25 hover:text-white"
                          title="Doğrudan berberin yönetim paneline gir"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5" />
                          <span>Panel</span>
                        </Link>
                        <span className="inline-flex items-center gap-1 rounded-lg border border-[#c88a53]/40 bg-[#c88a53]/15 px-2.5 py-1.5 text-[11px] font-black text-[#e6ccb2] transition group-hover:bg-[#c88a53] group-hover:text-[#1a110b]">
                          <span>Yönet</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ==================== SEKME 2: WHATSAPP KONTROL ==================== */}
      {activeTab === "whatsapp" && (
        <section aria-label="WhatsApp Hat Kontrolü">
          <SuperAdminWhatsAppManager
            shops={shops}
            masterPin={masterPin || "2006"}
            onShopWhatsAppUpdated={(shopSlug, config) =>
              updateShopWhatsAppConfig(shopSlug, config, {
                skipCloudSync: true,
              })
            }
            onBarberWhatsAppUpdated={(shopSlug, barberId, nextInstance) =>
              updateShopBarberWhatsApp(shopSlug, barberId, nextInstance, {
                skipCloudSync: true,
              })
            }
            onNotify={(title, subtitle, type) =>
              showToast(title, subtitle, type)
            }
          />
        </section>
      )}

      {/* ==================== SEKME 3: ORTAK KARA LİSTE ==================== */}
      {activeTab === "blacklist" && (
        <section
          aria-label="Ortak Kara Liste Ağı"
          className="rounded-2xl border border-[#c88a53]/30 bg-[#171311] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                <ShieldAlert className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#fdf8f5]">
                  Ortak Kara Liste Ağı ({globalBlacklist.length} Numara)
                </h2>
                <p className="text-xs text-stone-400">
                  Herhangi bir üye berberin &ldquo;Gelmedi (No-Show)&rdquo;
                  olarak işaretlediği numara tüm berberlerde anında yakalanır.
                </p>
              </div>
            </div>
            <span className="rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 text-xs font-bold text-rose-300">
              Tüm Dükkanlarda Senkronize
            </span>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {globalBlacklist.length === 0 ? (
              <div className="col-span-full py-12 text-center text-xs text-stone-400">
                Ortak Kara Liste Ağında kayıtlı numara bulunmuyor.
              </div>
            ) : (
              globalBlacklist.map((entry, idx) => (
                <div
                  key={`${entry.phone}-${idx}`}
                  className="flex flex-col justify-between rounded-xl border border-[#c88a53]/20 bg-[#110e0c] p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-sm font-black text-rose-300">
                        {entry.phone}
                      </span>
                      <span className="rounded-md border border-[#c88a53]/35 bg-[#c88a53]/15 px-2 py-0.5 text-[10px] font-bold text-[#e6ccb2]">
                        {entry.reportedByShopName}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <p className="font-bold text-[#fdf8f5]">{entry.name}</p>
                      {entry.requiredDeposit ? (
                        <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                          {entry.requiredDeposit} TL Kapora
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-[11px] text-stone-400">
                      {entry.missedDate} • {entry.missedService}
                    </p>
                  </div>
                  <div className="mt-3 flex justify-end border-t border-white/10 pt-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenRemoveBlacklistModal(entry.phone, entry.name)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/20 cursor-pointer"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Kara Listeden Çıkar</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* ==================== DÜKKAN YÖNETİM SİSTEMİ MODALI (ÜZERİNE TIKLAYINCA AÇILIR) ==================== */}
      <AnimatePresence>
        {selectedShop && (() => {
          const shop = selectedShop;
          const isActive = shop.subscriptionStatus === "active";
          const isExpired =
            shop.subscriptionStatus === "expired" ||
            shop.subscriptionStatus === "suspended";
          const isSmsActive = Boolean(
            shop.auto_sms_enabled ??
              shop.autoSmsEnabled ??
              shop.shopSettings?.auto_sms_enabled ??
              shop.shopSettings?.autoSmsEnabled
          );
          const savedInstanceName = String(
            shop.whatsappInstanceName ??
              shop.shopSettings?.whatsappInstanceName ??
              ""
          ).trim();
          const isWaConnected = Boolean(
            shop.whatsappEnabled === true && savedInstanceName
          );
          const customBarberLines = (shop.barbers || []).filter(
            (b) => !b.isAnyOption && Boolean(b.whatsappInstance?.trim())
          ).length;

          const savedReminderMin = resolveShopReminderMinutes(shop);
          const savedReminderTpl = resolveShopReminderTemplate(shop);
          const currentReminderMin =
            reminderMinDrafts[shop.slug] !== undefined
              ? reminderMinDrafts[shop.slug]
              : savedReminderMin;
          const currentReminderTpl =
            reminderTplDrafts[shop.slug] !== undefined
              ? reminderTplDrafts[shop.slug]
              : savedReminderTpl;

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedShopSlug(null)}
                className="absolute inset-0 bg-black/80 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 16 }}
                className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#e6ccb2]/35 bg-[#161210] shadow-2xl shadow-black/80 sm:rounded-3xl"
              >
                {/* Modal Header */}
                <div className="flex items-start justify-between gap-3 border-b border-white/10 bg-[#1b1512] p-4 sm:p-5">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <ShopLogo
                      shopName={shop.name}
                      logoUrl={shop.logo_url}
                      sizeClass="h-12 w-12 sm:h-14 sm:w-14 shrink-0"
                      textClass="text-base"
                      roundedClass="rounded-2xl"
                      ringClass={
                        isActive
                          ? "ring-2 ring-[#e6ccb2]/50"
                          : "ring-2 ring-red-500/60"
                      }
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="truncate text-lg font-extrabold text-[#fdf8f5] sm:text-xl">
                          {shop.name}
                        </h2>
                        {isActive ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            Aktif
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-500/70 bg-red-500/20 px-2.5 py-0.5 text-[10px] font-black uppercase text-amber-200">
                            <AlertTriangle className="h-3 w-3 text-amber-300" />
                            Süresi Doldu
                          </span>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-stone-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-sky-400" />
                          {shop.district}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5 text-emerald-400" />
                          {shop.phone}
                        </span>
                        <span className="font-bold text-[#e6ccb2]">
                          {shop.monthlyFee.toLocaleString("tr-TR")} TL / Ay
                        </span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedShopSlug(null)}
                    className="rounded-xl border border-white/10 bg-white/5 p-2 text-stone-400 transition hover:bg-white/10 hover:text-white cursor-pointer"
                    aria-label="Kapat"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
                  {/* HIZLI EYLEMLER */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Link
                      href={`/admin?shop=${shop.slug}`}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-purple-400/50 bg-gradient-to-r from-purple-600 to-indigo-600 px-3 py-2.5 text-xs font-black text-white shadow-md transition hover:brightness-110"
                    >
                      <LayoutDashboard className="h-3.5 w-3.5" />
                      <span>Admin Paneli</span>
                    </Link>

                    <Link
                      href={`/?shop=${shop.slug}`}
                      target="_blank"
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] px-3 py-2.5 text-xs font-black text-[#1a110b] shadow-md transition hover:brightness-110"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Müşteri Vitrini</span>
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleOpenEditShopModal(shop)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[#e6ccb2]/30 bg-[#241b16] px-3 py-2.5 text-xs font-bold text-[#e6ccb2] transition hover:border-[#c88a53] hover:text-white cursor-pointer"
                    >
                      <Edit2 className="h-3.5 w-3.5 text-[#c88a53]" />
                      <span>Bilgileri Düzenle</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSendSetupWhatsApp(shop)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-[#25D366] px-3 py-2.5 text-xs font-black text-white transition hover:bg-[#1ebe5b] cursor-pointer"
                    >
                      <MessageSquare className="h-3.5 w-3.5 fill-white" />
                      <span>Kurulum Gönder</span>
                    </button>
                  </div>

                  {/* BÖLÜM 1: LİNKLER & GİRİŞ BİLGİLERİ */}
                  <div className="space-y-2.5 rounded-2xl border border-white/10 bg-[#120f0d] p-3.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-black uppercase tracking-wider text-stone-400">
                        Bağlantılar & Giriş Bilgileri
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const text = generateShopSetupShareText({
                            shopName: shop.name,
                            bookingUrl: getShopBookingUrl(shop.slug),
                            adminUrl: getShopAdminUrl(shop.slug),
                            pin: (shop.adminPin || "1234").trim(),
                          });
                          handleCopyText(
                            text,
                            `setup-${shop.slug}`,
                            "Kurulum Şablonu"
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-bold text-stone-300 transition hover:bg-white/10 hover:text-white cursor-pointer"
                      >
                        {copiedKey === `setup-${shop.slug}` ? (
                          <Check className="h-3 w-3 text-emerald-400" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        <span>Kurulum Metnini Kopyala</span>
                      </button>
                    </div>

                    {/* Müşteri Linki */}
                    <div className="flex flex-col justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-950/15 px-3 py-2 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase text-sky-300">
                          Müşteri Randevu Linki
                        </span>
                        <span className="block truncate font-mono text-xs font-bold text-sky-100">
                          {getShopBookingUrl(shop.slug)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            getShopBookingUrl(shop.slug),
                            `cust-${shop.slug}`,
                            "Müşteri Randevu Linki"
                          )
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-xs font-bold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                      >
                        {copiedKey === `cust-${shop.slug}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Kopyala</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Berber Panel Linki */}
                    <div className="flex flex-col justify-between gap-2 rounded-xl border border-purple-500/25 bg-purple-950/15 px-3 py-2 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-bold uppercase text-purple-300">
                          Berber Yönetim Paneli Linki
                        </span>
                        <span className="block truncate font-mono text-xs font-bold text-purple-100">
                          {getShopAdminUrl(shop.slug)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            getShopAdminUrl(shop.slug),
                            `adm-${shop.slug}`,
                            "Berber Panel Linki"
                          )
                        }
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-purple-400/40 bg-purple-500/20 px-2.5 py-1 text-xs font-bold text-purple-200 hover:bg-purple-500/30 cursor-pointer"
                      >
                        {copiedKey === `adm-${shop.slug}` ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>Kopyalandı</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Kopyala</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* BÖLÜM 2: YÖNETİM ŞİFRESİ, ABONELİK DURUMU VE BİTİŞ TARİHİ */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {/* 1. Yönetim Şifresi */}
                    <div className="flex flex-col justify-between rounded-xl border border-purple-500/30 bg-purple-950/10 p-3">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-purple-300">
                        <KeyRound className="h-3.5 w-3.5 text-purple-400" />
                        Yönetim Şifresi
                      </span>
                      {editingShopPinSlug === shop.slug ? (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={16}
                            value={editingPinValue}
                            onChange={(e) => setEditingPinValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveShopPin(shop.slug, shop.name);
                              }
                            }}
                            className="w-full rounded-lg border border-purple-400 bg-[#1c1613] px-2.5 py-1 font-mono text-xs font-black text-[#fdf8f5] outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveShopPin(shop.slug, shop.name)
                            }
                            className="rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-black text-[#14100d]"
                          >
                            <Save className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingShopPinSlug(null)}
                            className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:text-white"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span className="rounded-lg border border-purple-400/40 bg-purple-500/20 px-2.5 py-1 font-mono text-sm font-black tracking-wider text-white">
                            {shop.adminPin || "1234"}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingShopPinSlug(shop.slug);
                              setEditingPinValue(shop.adminPin || "1234");
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-purple-400/35 bg-purple-500/15 px-2.5 py-1 text-[11px] font-bold text-purple-200 hover:bg-purple-500/25 cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>Değiştir</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {/* 2. Abonelik Durumu */}
                    <div className="flex flex-col justify-between rounded-xl border border-white/10 bg-[#120f0d] p-3">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-stone-300">
                        <Power className="h-3.5 w-3.5 text-[#c88a53]" />
                        Abonelik Durumu
                      </span>
                      <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusSelect(
                              shop.slug,
                              shop.name,
                              "active",
                              shop.subscriptionEndDate
                            )
                          }
                          className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-extrabold transition cursor-pointer ${
                            isActive
                              ? "border-emerald-400 bg-emerald-500 text-[#0c1410]"
                              : "border-white/10 bg-[#161311] text-stone-400 hover:text-emerald-300"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>Aktif</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusSelect(
                              shop.slug,
                              shop.name,
                              "expired",
                              shop.subscriptionEndDate
                            )
                          }
                          className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-xs font-extrabold transition cursor-pointer ${
                            isExpired
                              ? "border-red-400 bg-gradient-to-r from-red-600 to-orange-500 text-white"
                              : "border-white/10 bg-[#161311] text-stone-400 hover:text-amber-300"
                          }`}
                        >
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>Doldu</span>
                        </button>
                      </div>
                    </div>

                    {/* 3. Bitiş Tarihi */}
                    <div className="flex flex-col justify-between rounded-xl border border-sky-500/25 bg-sky-950/10 p-3">
                      <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-300">
                        <CalendarDays className="h-3.5 w-3.5 text-sky-400" />
                        Bitiş Tarihi
                      </span>
                      {editingEndDateSlug === shop.slug ? (
                        <div className="mt-2.5 flex items-center gap-1.5">
                          <input
                            type="text"
                            value={editingEndDateValue}
                            onChange={(e) =>
                              setEditingEndDateValue(e.target.value)
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleSaveShopEndDate(
                                  shop.slug,
                                  shop.name,
                                  shop.subscriptionStatus
                                );
                              }
                            }}
                            placeholder="30 Aralık 2026"
                            className="w-full rounded-lg border border-sky-400 bg-[#1c1613] px-2.5 py-1 text-xs font-bold text-[#fdf8f5] outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() =>
                              handleSaveShopEndDate(
                                shop.slug,
                                shop.name,
                                shop.subscriptionStatus
                              )
                            }
                            className="rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-black text-[#14100d]"
                          >
                            <Save className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingEndDateSlug(null)}
                            className="rounded-lg px-1.5 py-1 text-xs text-stone-400 hover:text-white"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="mt-2.5 flex items-center justify-between gap-2">
                          <span
                            className={`truncate text-xs font-extrabold ${
                              isExpired ? "text-amber-300" : "text-[#fdf8f5]"
                            }`}
                          >
                            {shop.subscriptionEndDate ||
                              (isActive ? "30 Gün Sonra" : "Süresi Doldu")}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEndDateSlug(shop.slug);
                              setEditingEndDateValue(
                                shop.subscriptionEndDate || "30 Aralık 2026"
                              );
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                          >
                            <Edit2 className="h-3 w-3" />
                            <span>Tarih</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* BÖLÜM 3: OTOMATİK SMS & WHATSAPP HATIRLATMA */}
                  <div className="space-y-3 rounded-2xl border border-teal-500/30 bg-[#0e1615] p-3.5">
                    {/* Tek ve Temiz Otomatik 30 Dk Kala SMS Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-white/10 pb-3">
                      <div>
                        <span className="text-xs font-extrabold text-[#fdf8f5]">
                          📲 Otomatik 30 Dk Kala SMS Hatırlatma
                        </span>
                        <p className="text-[11px] text-stone-400">
                          Randevuya 30 dk kala müşteriye otomatik SMS gider.
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isSmsActive}
                        onClick={() => {
                          const nextVal = !isSmsActive;
                          toggleShopAutoSms(shop.slug, nextVal);
                          showToast(
                            nextVal
                              ? `📲 Otomatik 30 Dk Kala SMS Aktif: ${shop.name}`
                              : `📲 Otomatik 30 Dk Kala SMS Kapatıldı: ${shop.name}`,
                            nextVal
                              ? "auto_sms_enabled = true olarak kaydedildi."
                              : "auto_sms_enabled = false olarak kaydedildi.",
                            nextVal ? "success" : "warning"
                          );
                        }}
                        className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-black transition cursor-pointer ${
                          isSmsActive
                            ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200"
                            : "border-white/15 bg-white/5 text-stone-300"
                        }`}
                      >
                        <span>{isSmsActive ? "AKTİF" : "KAPALI"}</span>
                        <span
                          className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                            isSmsActive ? "bg-emerald-500" : "bg-stone-600"
                          }`}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                              isSmsActive ? "translate-x-4" : "translate-x-1"
                            }`}
                          />
                        </span>
                      </button>
                    </div>

                    {/* WhatsApp Hat Özeti + Sekmeye Geçiş */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-teal-400" />
                        <span className="text-xs font-extrabold text-[#fdf8f5]">
                          WhatsApp Hattı:
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                            isWaConnected
                              ? "border border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                              : "border border-white/15 bg-stone-500/20 text-stone-400"
                          }`}
                        >
                          {isWaConnected ? "Ana Hat Aktif" : "Kapalı"}
                        </span>
                        {savedInstanceName && (
                          <span className="rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-teal-200">
                            {savedInstanceName}
                          </span>
                        )}
                        {customBarberLines > 0 && (
                          <span className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-0.5 text-[10px] font-bold text-sky-200">
                            +{customBarberLines} Usta Hattı
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedShopSlug(null);
                          setActiveTab("whatsapp");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/45 bg-teal-500/15 px-3 py-1.5 text-xs font-black text-teal-200 transition hover:bg-teal-500/25 cursor-pointer"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        <span>WP Sekmesinde Yönet</span>
                      </button>
                    </div>

                    {/* Hatırlatma Süresi & Şablon */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-teal-200">
                          ⏰ Hatırlatma Süresi & Mesaj Şablonu
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={currentReminderMin}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setReminderMinDrafts((prev) => ({
                                ...prev,
                                [shop.slug]: val,
                              }));
                            }}
                            className="rounded-xl border border-teal-500/35 bg-[#0a100f] px-2.5 py-1.5 text-xs font-bold text-[#fdf8f5] outline-none focus:border-teal-400"
                          >
                            {REMINDER_MINUTE_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => {
                              updateShopWhatsAppConfig(shop.slug, {
                                reminderMinutes: currentReminderMin,
                                reminderTemplate: currentReminderTpl,
                              });
                              showToast(
                                `Hatırlatma Şablonu Kaydedildi: ${shop.name}`,
                                currentReminderMin === 0
                                  ? "Otomatik hatırlatma süresi kapalı olarak ayarlandı."
                                  : `Süre: ${currentReminderMin} dk önce | Şablon güncellendi.`,
                                "success"
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-teal-500 to-emerald-500 px-3 py-1.5 text-xs font-black text-[#081512] transition hover:brightness-110 cursor-pointer"
                          >
                            <Save className="h-3.5 w-3.5" />
                            <span>Kaydet</span>
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={2}
                        value={currentReminderTpl}
                        onChange={(e) => {
                          const val = e.target.value;
                          setReminderTplDrafts((prev) => ({
                            ...prev,
                            [shop.slug]: val,
                          }));
                        }}
                        placeholder={DEFAULT_REMINDER_TEMPLATE}
                        className="w-full rounded-xl border border-teal-500/25 bg-[#0a100f] px-3 py-2 text-xs font-semibold text-[#fdf8f5] placeholder:text-stone-500 outline-none focus:border-teal-400"
                      />
                      <p className="text-[10px] text-stone-400">
                        Değişkenler:{" "}
                        <code className="text-teal-300">{"{musteri}"}</code>,{" "}
                        <code className="text-teal-300">{"{dukkan}"}</code>,{" "}
                        <code className="text-teal-300">{"{saat}"}</code>,{" "}
                        <code className="text-teal-300">{"{berber}"}</code>,{" "}
                        <code className="text-teal-300">{"{dakika}"}</code>
                      </p>
                    </div>
                  </div>
                </div>

                {/* Modal Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#120f0d] px-4 py-3 sm:px-5">
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteShopModal({
                        isOpen: true,
                        slug: shop.slug,
                        name: shop.name,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-600/40 bg-rose-950/30 px-3 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-600 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Dükkanı Sil</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedShopSlug(null)}
                    className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-200 transition hover:bg-white/10 cursor-pointer"
                  >
                    Kapat
                  </button>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ==================== YENİ BERBER DÜKKANI EKLE MODALI ==================== */}
      <AnimatePresence>
        {addShopModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setAddShopModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#e6ccb2]/45 bg-[#1c1613] p-5 shadow-2xl shadow-[#c88a53]/20 sm:rounded-3xl"
            >
              <div className="flex items-center justify-between border-b border-[#c88a53]/20 pb-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#e6ccb2]/50 bg-gradient-to-br from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b]">
                    <Plus className="h-5 w-5 stroke-[2.8]" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#fdf8f5]">
                      Yeni Berber Dükkanı Ekle
                    </h3>
                    <p className="text-xs text-[#e6ccb2]/75">
                      Anında kendi koltukları ve özel linkiyle açılır
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setAddShopModalOpen(false)}
                  className="rounded-xl border border-white/10 bg-white/5 p-2 text-stone-400 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateShop} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-bold text-[#e6ccb2]">
                    Dükkan Adı *
                  </label>
                  <input
                    type="text"
                    required
                    value={newShopName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="Örn: Efe Berber VIP Club"
                    className="w-full rounded-xl border border-[#c88a53]/35 bg-[#14100d] px-3.5 py-2.5 text-sm font-bold text-[#fdf8f5] placeholder-[#e6ccb2]/40 outline-none focus:border-[#c88a53]"
                  />
                </div>

                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-[#c88a53]">
                    <span>Özel Link (Slug) *</span>
                    <span className="font-mono text-[10px] text-[#e6ccb2]/70">
                      {SITE_DOMAIN}/{newShopSlug || "efe-berber"}
                    </span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newShopSlug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setNewShopSlug(slugifyShopName(e.target.value));
                    }}
                    placeholder="Örn: efe-berber"
                    className="w-full rounded-xl border border-[#c88a53]/35 bg-[#14100d] px-3.5 py-2.5 font-mono text-sm font-bold text-[#e6ccb2] placeholder-[#e6ccb2]/40 outline-none focus:border-[#c88a53]"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-bold text-[#e6ccb2]">
                    Telefon Numarası *
                  </label>
                  <input
                    type="text"
                    required
                    value={newShopPhone}
                    onChange={(e) => setNewShopPhone(e.target.value)}
                    placeholder="0532 800 50 60"
                    className="w-full rounded-xl border border-[#c88a53]/35 bg-[#14100d] px-3.5 py-2.5 text-sm text-[#fdf8f5] outline-none focus:border-[#c88a53]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#e6ccb2]">
                      İlçe / Konum
                    </label>
                    <input
                      type="text"
                      value={newShopDistrict}
                      onChange={(e) => setNewShopDistrict(e.target.value)}
                      placeholder="Beşiktaş"
                      className="w-full rounded-xl border border-[#c88a53]/35 bg-[#14100d] px-3 py-2.5 text-xs text-[#fdf8f5] outline-none focus:border-[#c88a53]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-[#c88a53]">
                      Paket Ücreti (TL/Ay) *
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      step={100}
                      value={newShopFee}
                      onChange={(e) => setNewShopFee(e.target.value)}
                      className="w-full rounded-xl border border-[#c88a53]/35 bg-[#14100d] px-3 py-2.5 text-sm font-extrabold text-[#e6ccb2] outline-none focus:border-[#c88a53]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-purple-300">
                      Yönetim Şifresi *
                    </label>
                    <input
                      type="text"
                      required
                      value={newShopPin}
                      onChange={(e) => setNewShopPin(e.target.value)}
                      placeholder="Özel Şifre Belirle"
                      className="w-full rounded-xl border border-purple-400/40 bg-[#14100d] px-3 py-2.5 font-mono text-xs font-black text-[#fdf8f5] outline-none focus:border-purple-400"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-sky-300">
                      Abonelik Bitiş Tarihi
                    </label>
                    <input
                      type="text"
                      value={newShopEndDate}
                      onChange={(e) => setNewShopEndDate(e.target.value)}
                      placeholder="30 Kasım 2026"
                      className="w-full rounded-xl border border-sky-400/40 bg-[#14100d] px-3 py-2.5 text-xs font-bold text-[#fdf8f5] outline-none focus:border-sky-400"
                    />
                  </div>
                </div>

                {/* Otomatik 30 Dk Kala SMS */}
                <div
                  onClick={() => setNewShopAutoSms((prev) => !prev)}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border p-3 transition select-none ${
                    newShopAutoSms
                      ? "border-emerald-500/60 bg-emerald-950/30"
                      : "border-white/15 bg-[#14100d]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={newShopAutoSms}
                      onChange={(e) => setNewShopAutoSms(e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      className="h-4 w-4 rounded border-emerald-400 accent-emerald-500 cursor-pointer"
                    />
                    <div className="min-w-0">
                      <span className="block text-xs font-extrabold text-[#fdf8f5]">
                        Otomatik 30 Dk Kala SMS Hatırlatma
                      </span>
                      <span className="block text-[10px] text-stone-400">
                        Randevuya 30 dk kala müşteriye otomatik hatırlatma gider
                      </span>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase ${
                      newShopAutoSms
                        ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                        : "border border-white/15 bg-stone-500/20 text-stone-400"
                    }`}
                  >
                    {newShopAutoSms ? "AKTİF" : "KAPALI"}
                  </span>
                </div>

                <div className="rounded-xl border border-[#c88a53]/25 bg-[#14100d] p-3 text-[11px] text-[#e6ccb2]/80">
                  <div className="flex items-center gap-1.5 font-bold text-[#e6ccb2]">
                    <Sparkles className="h-3.5 w-3.5 text-[#c88a53]" />
                    <span>Otomatik Kurulum Paketi:</span>
                  </div>
                  <p className="mt-1 leading-relaxed">
                    3 varsayılan VIP koltuk/usta, kalfa prim oranları, 4 ana
                    hizmet paketi ve Ortak Kara Liste Kalkanı anında tanımlanır.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setAddShopModalOpen(false)}
                    className="rounded-xl border border-white/15 bg-[#14100d] px-4 py-3 text-xs font-bold text-stone-300 hover:bg-white/5 cursor-pointer"
                  >
                    İptal
                  </button>
                  <button
                    type="submit"
                    className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#e6ccb2]/50 bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] py-3 text-xs font-black text-[#1a110b] shadow-lg shadow-[#c88a53]/25 transition hover:brightness-110 cursor-pointer"
                  >
                    <Plus className="h-4 w-4 stroke-[2.8]" />
                    <span>Yeni Berber Dükkanını Oluştur</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* YENİ DÜKKAN KURULDU BAŞARI MODALI */}
      <AnimatePresence>
        {createdShopSuccess && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-lg rounded-3xl border border-[#dfc39e]/60 bg-gradient-to-b from-[#1c1613] via-[#14100d] to-[#0d0a08] p-5 sm:p-6 shadow-2xl text-[#fdf8f5]"
            >
              <button
                type="button"
                onClick={() => setCreatedShopSuccess(null)}
                className="absolute right-4 top-4 rounded-xl border border-white/10 bg-white/5 p-2 text-stone-400 hover:text-white transition cursor-pointer"
              >
                ✕
              </button>

              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-emerald-600 text-[#0c1410] shadow-lg shadow-emerald-500/30">
                  <CheckCircle2 className="h-6 w-6 stroke-[2.5]" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-black uppercase text-emerald-300">
                    VIP DÜKKAN KURULUMU TAMAMLANDI
                  </span>
                  <h3 className="text-lg font-black text-white mt-0.5">
                    {createdShopSuccess.name}
                  </h3>
                </div>
              </div>

              <p className="mt-3 text-xs text-stone-300 leading-relaxed">
                Yeni berber dükkanı tüm izole randevu veritabanı, 3 koltuk ve 4
                ana hizmet paketiyle oluşturuldu. Aşağıdaki 2 bağlantıyı ve
                giriş şifresini berber esnafına hemen iletebilirsiniz:
              </p>

              {/* Link 1: Müşteri Linki */}
              <div className="mt-4 rounded-2xl border border-sky-500/30 bg-sky-950/20 p-3 space-y-1.5">
                <span className="text-[10px] font-black uppercase text-sky-300 block">
                  🔗 Müşteri Randevu Linki (Vitrin)
                </span>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono font-bold text-sky-100 truncate">
                    {getShopBookingUrl(createdShopSuccess.slug)}
                  </code>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          getShopBookingUrl(createdShopSuccess.slug),
                          "created-cust",
                          "Müşteri Linki"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-sky-500 px-2.5 py-1 text-xs font-bold text-[#0c1410] hover:bg-sky-400 cursor-pointer transition active:scale-95"
                    >
                      {copiedKey === "created-cust"
                        ? "✓ Kopyalandı"
                        : "📋 Kopyala"}
                    </button>
                    <Link
                      href={getShopBookingUrl(createdShopSuccess.slug)}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/30 bg-white/5 px-2 py-1 text-xs font-bold text-stone-300 hover:text-white transition"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

              {/* Link 2: Berber Panel Linki */}
              <div className="mt-3 rounded-2xl border border-purple-500/30 bg-purple-950/20 p-3 space-y-1.5">
                <span className="text-[10px] font-black uppercase text-purple-300 block">
                  🔐 Berber Yönetim Paneli Linki
                </span>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono font-bold text-purple-100 truncate">
                    {getShopAdminUrl(createdShopSuccess.slug)}
                  </code>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          getShopAdminUrl(createdShopSuccess.slug),
                          "created-adm",
                          "Berber Panel Linki"
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-purple-500 px-2.5 py-1 text-xs font-bold text-white hover:bg-purple-400 cursor-pointer transition active:scale-95"
                    >
                      {copiedKey === "created-adm"
                        ? "✓ Kopyalandı"
                        : "📋 Kopyala"}
                    </button>
                    <Link
                      href={`/admin?shop=${createdShopSuccess.slug}`}
                      className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-xs font-black text-white hover:bg-purple-500 cursor-pointer transition active:scale-95"
                    >
                      ↗️ Panele Git
                    </Link>
                  </div>
                </div>
              </div>

              {/* Giriş Bilgileri */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#161311] p-3 text-xs">
                <div>
                  <span className="text-stone-400 block text-[11px]">
                    Kullanıcı Adı:
                  </span>
                  <span className="font-mono font-bold text-white">
                    {createdShopSuccess.slug}
                  </span>
                </div>
                <div>
                  <span className="text-stone-400 block text-[11px]">
                    Telefon:
                  </span>
                  <span className="font-mono font-bold text-emerald-300">
                    {createdShopSuccess.phone}
                  </span>
                </div>
                <div>
                  <span className="text-purple-300 block text-[11px] font-bold">
                    🔑 Yönetim Şifresi / PIN:
                  </span>
                  <span className="font-mono text-sm font-black text-white">
                    {createdShopSuccess.adminPin || "1234"}
                  </span>
                </div>
              </div>

              {/* Tek Tıkla WhatsApp Gönder */}
              <div className="mt-5 flex flex-col sm:flex-row items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSendSetupWhatsApp(createdShopSuccess)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#25D366] hover:bg-[#1ebe5b] py-3 text-xs font-black text-white transition active:scale-95 shadow-lg shadow-emerald-500/20 cursor-pointer"
                >
                  <MessageSquare className="h-4 w-4 fill-white" />
                  <span>💬 Kurulum Bilgilerini Berbere Gönder (WhatsApp)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const text = generateShopSetupShareText({
                      shopName: createdShopSuccess.name,
                      bookingUrl: getShopBookingUrl(createdShopSuccess.slug),
                      adminUrl: getShopAdminUrl(createdShopSuccess.slug),
                      pin: (createdShopSuccess.adminPin || "1234").trim(),
                    });
                    handleCopyText(
                      text,
                      "created-full-setup",
                      "Kurulum Bilgileri Şablonu"
                    );
                  }}
                  className="w-full sm:w-auto shrink-0 flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 hover:bg-white/15 px-4 py-3 text-xs font-bold text-white transition active:scale-95 cursor-pointer"
                >
                  {copiedKey === "created-full-setup"
                    ? "✓ Kopyalandı"
                    : "📋 Metni Kopyala"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DÜKKAN SİLME / HESAP KAPATMA ONAY MODALI */}
      <AnimatePresence>
        {deleteShopModal.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDeleteShopModal}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/40 bg-[#1c1613] p-6 shadow-2xl shadow-rose-950/40"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-rose-500/30 bg-rose-500/15 text-rose-400">
                  <AlertTriangle className="h-6 w-6 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#fdf8f5]">
                    Dükkanı Sil / Hesabı Kapat
                  </h3>
                  <p className="text-xs text-rose-300/80">
                    Bu işlem geri alınamaz
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-950/20 p-3.5 text-xs text-[#e6ccb2]">
                <p className="font-semibold text-[#fdf8f5]">
                  Bu dükkanı ve tüm verilerini silmek istediğinize emin misiniz?
                </p>
                <div className="mt-2 space-y-1 text-[11px] text-[#e6ccb2]/80">
                  <p>
                    • <strong>Dükkan:</strong> {deleteShopModal.name}
                  </p>
                  <p>
                    • <strong>Link:</strong>{" "}
                    {getShopDisplayUrl(deleteShopModal.slug)}
                  </p>
                </div>
                <p className="mt-2 text-[11px] text-rose-200/70">
                  Randevular, yedek liste, ustalar, hizmetler ve ayarlar kalıcı
                  olarak silinir. Müşteri vitrini ve berberin yönetim paneli
                  tamamen erişilemez hale gelir.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeDeleteShopModal}
                  className="rounded-xl border border-[#c88a53]/30 bg-[#14100d] px-4 py-2.5 text-xs font-bold text-[#e6ccb2] transition hover:bg-[#251e19]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteShop}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/50 bg-rose-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-rose-900/30 transition hover:bg-rose-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Evet, Kalıcı Olarak Sil</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* KARA LİSTEDEN ÇIKARMA (AFFET) ONAY MODALI */}
      <AnimatePresence>
        {removeBlacklistModal.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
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
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-md overflow-hidden rounded-2xl border border-amber-500/40 bg-[#1c1613] p-6 shadow-2xl shadow-amber-950/40"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/15 text-amber-400">
                  <RotateCcw className="h-6 w-6 stroke-[2.2]" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#fdf8f5]">
                    Kara Listeden Çıkarma Onayı
                  </h3>
                  <p className="text-xs text-amber-300/80">
                    Süper Admin yetkisiyle global kara listeden silinir
                  </p>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-amber-500/20 bg-amber-950/20 p-3.5 text-xs text-[#e6ccb2]">
                <p className="font-semibold text-[#fdf8f5]">
                  Bu müşteriyi Ortak Kara Liste Ağından çıkarmak istediğinize
                  emin misiniz?
                </p>
                <div className="mt-2 space-y-1 text-[11px] text-[#e6ccb2]/80">
                  <p>
                    • <strong>Müşteri:</strong>{" "}
                    {removeBlacklistModal.customerName || "Kayıtlı Müşteri"}
                  </p>
                  <p>
                    • <strong>Telefon:</strong> {removeBlacklistModal.phone}
                  </p>
                </div>
                <p className="mt-2 text-[11px] text-amber-200/70">
                  Bu numara tüm berber dükkanlarının kara listesinden
                  temizlenecek ve müşterinin No-Show randevuları normal statüye
                  geri dönecektir.
                </p>
              </div>

              <div className="mt-6 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    setRemoveBlacklistModal({
                      isOpen: false,
                      phone: "",
                      customerName: "",
                    })
                  }
                  className="rounded-xl border border-[#c88a53]/30 bg-[#14100d] px-4 py-2.5 text-xs font-bold text-[#e6ccb2] transition hover:bg-[#251e19]"
                >
                  İptal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmRemoveBlacklist}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-amber-600 px-4 py-2.5 text-xs font-bold text-[#14100d] shadow-lg shadow-amber-900/30 transition hover:bg-amber-500"
                >
                  <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                  <span>Evet, Kara Listeden Çıkar</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BERBER BİLGİLERİ DÜZENLEME MODALI (SÜPER ADMİN) */}
      <AnimatePresence>
        {editShopModal?.isOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={handleCloseEditShopModal}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#e6ccb2]/35 bg-[#1a1410] p-4 shadow-2xl shadow-[#c88a53]/20 sm:p-6"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#b47b48] via-[#c88a53] to-[#9a6334] text-[#1a110b]">
                    <Edit2 className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#fdf8f5]">
                      Berber Bilgilerini Düzenle
                    </h3>
                    <p className="text-xs text-stone-400">
                      {SITE_DOMAIN}/{editShopModal.slug} için profil ve iletişim
                      ayarları
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCloseEditShopModal}
                  className="rounded-lg p-1 text-stone-400 hover:bg-white/5 hover:text-white"
                >
                  <span className="sr-only">Kapat</span>✕
                </button>
              </div>

              <form onSubmit={handleSaveShopDetails} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#e6ccb2]">
                    Berber / Salon Adı
                  </label>
                  <input
                    type="text"
                    required
                    value={editShopModal.name}
                    onChange={(e) =>
                      setEditShopModal((prev) =>
                        prev ? { ...prev, name: e.target.value } : null
                      )
                    }
                    className="mt-1 w-full rounded-xl border border-white/10 bg-[#120f0d] px-3.5 py-2.5 text-xs font-bold text-[#fdf8f5] focus:border-[#c88a53] focus:outline-none"
                    placeholder="Örn: Atelier Noir Beşiktaş"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#e6ccb2]">
                      Telefon Numarası
                    </label>
                    <div className="relative mt-1">
                      <Phone className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="tel"
                        required
                        value={editShopModal.phone}
                        onChange={(e) =>
                          setEditShopModal((prev) =>
                            prev ? { ...prev, phone: e.target.value } : null
                          )
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#120f0d] py-2.5 pl-9 pr-3 text-xs font-bold text-[#fdf8f5] focus:border-[#c88a53] focus:outline-none"
                        placeholder="0532 800 50 60"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#e6ccb2]">
                      İlçe / Konum
                    </label>
                    <div className="relative mt-1">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                      <input
                        type="text"
                        value={editShopModal.district}
                        onChange={(e) =>
                          setEditShopModal((prev) =>
                            prev ? { ...prev, district: e.target.value } : null
                          )
                        }
                        className="w-full rounded-xl border border-white/10 bg-[#120f0d] py-2.5 pl-9 pr-3 text-xs font-bold text-[#fdf8f5] focus:border-[#c88a53] focus:outline-none"
                        placeholder="Beşiktaş, İstanbul"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-[#e6ccb2]">
                      Aylık SaaS Ücreti (TL)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50}
                      value={editShopModal.monthlyFee}
                      onChange={(e) =>
                        setEditShopModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                monthlyFee: Number(e.target.value) || 0,
                              }
                            : null
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-white/10 bg-[#120f0d] px-3.5 py-2.5 text-xs font-bold text-[#fdf8f5] focus:border-[#c88a53] focus:outline-none"
                      placeholder="1000"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#e6ccb2]">
                      Slogan / Alt Başlık
                    </label>
                    <input
                      type="text"
                      value={editShopModal.subtitle}
                      onChange={(e) =>
                        setEditShopModal((prev) =>
                          prev ? { ...prev, subtitle: e.target.value } : null
                        )
                      }
                      className="mt-1 w-full rounded-xl border border-white/10 bg-[#120f0d] px-3.5 py-2.5 text-xs font-bold text-[#fdf8f5] focus:border-[#c88a53] focus:outline-none"
                      placeholder="VIP Grooming & Gentlemen's Club"
                    />
                  </div>
                </div>

                {/* WhatsApp Hatırlatma Ayarları */}
                <div className="space-y-2.5 rounded-xl border border-teal-500/30 bg-[#120f0d] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-teal-300">
                      💬 WhatsApp Hatırlatma Ayarları
                    </span>
                    <select
                      value={editShopModal.reminderMinutes}
                      onChange={(e) =>
                        setEditShopModal((prev) =>
                          prev
                            ? {
                                ...prev,
                                reminderMinutes: Number(e.target.value),
                              }
                            : null
                        )
                      }
                      className="rounded-lg border border-teal-500/35 bg-[#0a100f] px-2.5 py-1 text-xs font-bold text-[#fdf8f5] focus:border-teal-400 focus:outline-none"
                    >
                      {REMINDER_MINUTE_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <textarea
                    rows={2}
                    value={editShopModal.reminderTemplate}
                    onChange={(e) =>
                      setEditShopModal((prev) =>
                        prev
                          ? { ...prev, reminderTemplate: e.target.value }
                          : null
                      )
                    }
                    placeholder={DEFAULT_REMINDER_TEMPLATE}
                    className="w-full rounded-xl border border-white/10 bg-[#0d0b09] px-3 py-2 text-xs font-semibold text-[#fdf8f5] placeholder:text-stone-500 focus:border-teal-400 focus:outline-none"
                  />
                  <p className="text-[10px] text-stone-400">
                    Değişkenler:{" "}
                    <code className="text-teal-300">{"{musteri}"}</code>,{" "}
                    <code className="text-teal-300">{"{dukkan}"}</code>,{" "}
                    <code className="text-teal-300">{"{saat}"}</code>,{" "}
                    <code className="text-teal-300">{"{berber}"}</code>,{" "}
                    <code className="text-teal-300">{"{dakika}"}</code>
                  </p>
                </div>

                {/* Personel / Usta Bazlı WhatsApp Hatları */}
                {(() => {
                  const editingShop = shops.find(
                    (s) =>
                      s.slug.toLowerCase() === editShopModal.slug.toLowerCase()
                  );
                  const staffBarbers = (editingShop?.barbers || []).filter(
                    (b) => !b.isAnyOption
                  );
                  if (!editingShop || staffBarbers.length === 0) return null;

                  const shopDefaultInst = (
                    editingShop.whatsappInstanceName ||
                    editingShop.shopSettings?.whatsappInstanceName ||
                    ""
                  ).trim();

                  return (
                    <div className="space-y-2.5 rounded-xl border border-emerald-500/30 bg-[#111513] p-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-extrabold text-emerald-300 block">
                            💈 Usta / Personel Bazlı WhatsApp Hatları (Opsiyonel)
                          </span>
                          <span className="text-[10px] text-stone-400">
                            Ustaya özel instance tanımlanmazsa dükkanın ana hattı
                            kullanılır.
                          </span>
                        </div>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300 shrink-0">
                          {staffBarbers.length} Usta
                        </span>
                      </div>

                      <div className="space-y-2">
                        {staffBarbers.map((barber) => {
                          const isWaOpen =
                            expandedEditModalBarberWaId === barber.id;
                          const hasCustomInst = Boolean(
                            barber.whatsappInstance?.trim()
                          );
                          return (
                            <div
                              key={barber.id}
                              className="rounded-xl border border-white/10 bg-[#14110f] p-2.5"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs font-extrabold text-[#fdf8f5] block truncate">
                                    {barber.name}
                                  </span>
                                  <span className="text-[10px] text-stone-400 block truncate">
                                    {barber.chairName}
                                    {hasCustomInst ? (
                                      <span className="ml-1.5 font-mono text-emerald-300">
                                        • {barber.whatsappInstance}
                                      </span>
                                    ) : (
                                      <span className="ml-1.5 text-stone-500">
                                        • Dükkan ana hattı
                                      </span>
                                    )}
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedEditModalBarberWaId(
                                      isWaOpen ? null : barber.id
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-black transition cursor-pointer ${
                                    hasCustomInst
                                      ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                                      : "border-teal-500/40 bg-teal-500/15 text-teal-200 hover:bg-teal-500/25"
                                  }`}
                                >
                                  <MessageSquare className="h-3 w-3" />
                                  <span>
                                    {isWaOpen
                                      ? "Kapat"
                                      : hasCustomInst
                                      ? "WhatsApp Yönet"
                                      : "WhatsApp Bağla"}
                                  </span>
                                </button>
                              </div>

                              {isWaOpen && (
                                <BarberWhatsAppConnectPanel
                                  shopSlug={editingShop.slug}
                                  shopDefaultInstance={shopDefaultInst}
                                  barber={barber}
                                  authHeaders={{
                                    "x-super-admin-pin": masterPin || "2006",
                                  }}
                                  variant="super-admin"
                                  onInstanceSaved={(nextInst, opts) => {
                                    updateShopBarberWhatsApp(
                                      editingShop.slug,
                                      barber.id,
                                      nextInst,
                                      opts
                                    );
                                  }}
                                  onNotify={(title, msg, type) =>
                                    showToast(title, msg, type)
                                  }
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                <div className="rounded-xl border border-sky-500/20 bg-sky-950/20 p-2.5 text-[11px] text-sky-200">
                  <span>
                    💡 <strong>Not:</strong> Bu bilgiler güncellendiğinde hem
                    müşteri vitrini (
                    <code>{getShopDisplayUrl(editShopModal.slug)}</code>) hem de
                    esnafın yönetim paneli anında yeni bilgilerle senkronize
                    olur.
                  </span>
                </div>

                <div className="mt-5 flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleCloseEditShopModal}
                    className="rounded-xl border border-white/10 bg-[#14100d] px-4 py-2.5 text-xs font-bold text-stone-300 transition hover:bg-white/5"
                  >
                    Vazgeç
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#b47b48] via-[#c88a53] to-[#9a6334] px-4 py-2.5 text-xs font-extrabold text-[#1a110b] shadow-lg shadow-[#c88a53]/25 transition hover:brightness-110"
                  >
                    <Save className="h-4 w-4" />
                    <span>Değişiklikleri Kaydet</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
