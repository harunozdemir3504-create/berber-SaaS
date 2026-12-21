"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  KeyRound,
  MessageSquare,
  Phone,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  UserCheck,
  Wifi,
  WifiOff,
  Clock,
  X,
} from "lucide-react";
import type { Barber, TenantShop } from "@/data/mockData";

function sanitizeInstanceName(raw: string): string {
  const trMap: Record<string, string> = {
    ç: "c",
    Ç: "c",
    ğ: "g",
    Ğ: "g",
    ı: "i",
    İ: "i",
    ö: "o",
    Ö: "o",
    ş: "s",
    Ş: "s",
    ü: "u",
    Ü: "u",
  };
  return String(raw || "")
    .trim()
    .split("")
    .map((ch) => trMap[ch] || ch)
    .join("")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

function suggestShopInstance(shop: TenantShop): string {
  const existing = (
    shop.whatsappInstanceName ||
    shop.shopSettings?.whatsappInstanceName ||
    ""
  ).trim();
  if (existing) return existing;
  const base = sanitizeInstanceName(shop.slug || shop.id || shop.name || "shop");
  return base.startsWith("shop-") ? base : `shop-${base}`;
}

function suggestBarberInstance(shop: TenantShop, barber: Barber): string {
  const existing = (barber.whatsappInstance || "").trim();
  if (existing) return existing;
  const shopBase = sanitizeInstanceName(shop.slug || shop.id || "shop");
  const barberPart = sanitizeInstanceName(barber.name || barber.id || "usta") || "usta";
  const prefix = shopBase.startsWith("shop-") ? shopBase : `shop-${shopBase}`;
  return `${prefix}-${barberPart}`.slice(0, 64);
}

type LineLiveStatus = {
  checked: boolean;
  connected: boolean;
  state: string;
  error?: string;
  checkedAt?: number;
};

interface LineRowItem {
  rowKey: string;
  shop: TenantShop;
  barber?: Barber;
  isMain: boolean;
  label: string;
  subLabel: string;
  instanceName: string;
  phone: string;
  savedEnabled: boolean;
}

export interface SuperAdminWhatsAppManagerProps {
  shops: TenantShop[];
  masterPin: string;
  onShopWhatsAppUpdated: (
    shopSlug: string,
    config: {
      whatsappEnabled?: boolean;
      whatsappInstanceName?: string;
      whatsappPhone?: string;
    }
  ) => void;
  onBarberWhatsAppUpdated: (
    shopSlug: string,
    barberId: string,
    nextInstance: string | undefined
  ) => void;
  onNotify: (title: string, subtitle: string, type?: "success" | "warning") => void;
}

export default function SuperAdminWhatsAppManager({
  shops,
  masterPin,
  onShopWhatsAppUpdated,
  onBarberWhatsAppUpdated,
  onNotify,
}: SuperAdminWhatsAppManagerProps) {
  const [selectedShopFilter, setSelectedShopFilter] = useState<string>("all");
  const [liveStatusMap, setLiveStatusMap] = useState<Record<string, LineLiveStatus>>({});
  const [refreshingKey, setRefreshingKey] = useState<string | null>(null);
  const [refreshingAll, setRefreshingAll] = useState<boolean>(false);

  // Adım Adım Bağlama Modalı State
  const [wizardOpen, setWizardOpen] = useState<boolean>(false);
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [wizardShopSlug, setWizardShopSlug] = useState<string>("");
  const [wizardTargetType, setWizardTargetType] = useState<"main" | string>("main");
  const [wizardInstanceDraft, setWizardInstanceDraft] = useState<string>("");
  const [wizardMode, setWizardMode] = useState<"qr" | "pairing">("qr");
  const [wizardPhoneDraft, setWizardPhoneDraft] = useState<string>("");
  const [wizardLoading, setWizardLoading] = useState<boolean>(false);
  const [wizardQrBase64, setWizardQrBase64] = useState<string | null>(null);
  const [wizardPairingCode, setWizardPairingCode] = useState<string | null>(null);
  const [wizardConnected, setWizardConnected] = useState<boolean>(false);
  const [wizardError, setWizardError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);

  // Bağlantı Kesme Onay Modalı State
  const [disconnectModal, setDisconnectModal] = useState<{
    row: LineRowItem;
    confirmed: boolean;
    clearBarberInstance: boolean;
    loading: boolean;
  } | null>(null);

  const authHeaders = useMemo(
    () => ({
      "x-super-admin-pin": masterPin || "2006",
    }),
    [masterPin]
  );

  // Tüm dükkanlar için Ana Hat + Usta Hatları düz listesi
  const allRows = useMemo<LineRowItem[]>(() => {
    const list: LineRowItem[] = [];
    for (const shop of shops) {
      const mainInst = String(
        shop.whatsappInstanceName || shop.shopSettings?.whatsappInstanceName || ""
      ).trim();
      const mainPhone = String(
        shop.whatsappPhone || shop.shopSettings?.whatsappPhone || shop.phone || ""
      ).trim();
      const mainEnabled = Boolean(
        shop.whatsappEnabled ??
          shop.whatsapp_enabled ??
          shop.shopSettings?.whatsappEnabled ??
          shop.shopSettings?.whatsapp_enabled
      );

      list.push({
        rowKey: `${shop.slug}::main`,
        shop,
        isMain: true,
        label: "Ana Hat",
        subLabel: "Dükkan Varsayılan Hattı",
        instanceName: mainInst,
        phone: mainPhone,
        savedEnabled: mainEnabled && Boolean(mainInst),
      });

      const barbers = (shop.barbers || []).filter((b) => b && !b.isAnyOption);
      for (const barber of barbers) {
        const bInst = String(barber.whatsappInstance || "").trim();
        list.push({
          rowKey: `${shop.slug}::barber::${barber.id}`,
          shop,
          barber,
          isMain: false,
          label: barber.name,
          subLabel: barber.chairName || "Usta / Personel",
          instanceName: bInst,
          phone: String(barber.phone || "").trim(),
          savedEnabled: Boolean(bInst),
        });
      }
    }
    return list;
  }, [shops]);

  const filteredShops = useMemo(() => {
    if (selectedShopFilter === "all") return shops;
    return shops.filter((s) => s.slug === selectedShopFilter);
  }, [shops, selectedShopFilter]);

  const getBadgeInfo = (row: LineRowItem): {
    kind: "connected" | "disconnected" | "pending";
    text: string;
    detail: string;
  } => {
    const live = liveStatusMap[row.rowKey];
    if (!row.instanceName) {
      return {
        kind: "pending",
        text: "Bekliyor",
        detail: row.isMain ? "Instance tanımlı değil" : "Dükkan ana hattını kullanır",
      };
    }
    if (live?.checked) {
      if (live.connected || live.state === "open") {
        return { kind: "connected", text: "Bağlı", detail: "open" };
      }
      if (live.state === "connecting") {
        return { kind: "pending", text: "Bekliyor", detail: "connecting" };
      }
      return {
        kind: "disconnected",
        text: "Kopuk",
        detail: live.state || "close",
      };
    }
    // Henüz canlı sorgu yapılmadıysa kayıtlı duruma göre güvenli özet göster
    if (row.isMain && row.savedEnabled) {
      return { kind: "connected", text: "Bağlı (Kayıtlı)", detail: "Doğrulamak için yenile" };
    }
    return {
      kind: "pending",
      text: "Bekliyor",
      detail: "Durumu yenileyin",
    };
  };

  const summaryCounts = useMemo(() => {
    let configured = 0;
    let connected = 0;
    let disconnected = 0;
    for (const row of allRows) {
      if (row.instanceName) configured++;
      const badge = getBadgeInfo(row);
      if (badge.kind === "connected") connected++;
      else if (badge.kind === "disconnected") disconnected++;
    }
    return { total: allRows.length, configured, connected, disconnected };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRows, liveStatusMap]);

  // SADECE GET /api/admin/whatsapp/status çağırır — ASLA connect / QR isteği atmaz!
  const checkSingleRowStatus = async (
    row: LineRowItem,
    silent = false
  ): Promise<LineLiveStatus | null> => {
    if (!row.instanceName) {
      if (!silent) {
        onNotify(
          "Instance Tanımlı Değil",
          `${row.shop.name} — ${row.label} için henüz WhatsApp instance tanımlanmamış.`,
          "warning"
        );
      }
      return null;
    }

    setRefreshingKey(row.rowKey);
    try {
      const qs = new URLSearchParams({
        shopId: row.shop.slug,
        instanceName: row.instanceName,
      });
      if (row.barber) {
        qs.set("barberId", row.barber.id);
      }

      const res = await fetch(`/api/admin/whatsapp/status?${qs.toString()}`, {
        method: "GET",
        headers: authHeaders,
      });
      const data = await res.json();
      const isConn = Boolean(data.connected);
      const nextStatus: LineLiveStatus = {
        checked: true,
        connected: isConn,
        state: data.state || (isConn ? "open" : "close"),
        error: data.error,
        checkedAt: Date.now(),
      };
      setLiveStatusMap((prev) => ({ ...prev, [row.rowKey]: nextStatus }));

      if (row.isMain && isConn) {
        onShopWhatsAppUpdated(row.shop.slug, {
          whatsappEnabled: true,
          whatsappInstanceName: data.whatsappInstanceName || row.instanceName,
        });
      }

      if (!silent) {
        if (isConn) {
          onNotify(
            `Bağlı ✅ — ${row.shop.name} (${row.label})`,
            `${row.instanceName} oturumu aktif (open).`,
            "success"
          );
        } else {
          onNotify(
            `Kopuk / Bağlı Değil — ${row.shop.name} (${row.label})`,
            `Durum: ${nextStatus.state}${data.error ? ` (${data.error})` : ""}`,
            "warning"
          );
        }
      }
      return nextStatus;
    } catch (err) {
      const errStatus: LineLiveStatus = {
        checked: true,
        connected: false,
        state: "error",
        error: (err as Error)?.message || "Durum sorgulanamadı",
        checkedAt: Date.now(),
      };
      setLiveStatusMap((prev) => ({ ...prev, [row.rowKey]: errStatus }));
      if (!silent) {
        onNotify(
          "Durum Sorgulanamadı",
          (err as Error)?.message || "Sunucuya ulaşılamadı.",
          "warning"
        );
      }
      return errStatus;
    } finally {
      setRefreshingKey((prev) => (prev === row.rowKey ? null : prev));
    }
  };

  const handleRefreshAll = async () => {
    const targets = allRows.filter(
      (r) =>
        Boolean(r.instanceName) &&
        (selectedShopFilter === "all" || r.shop.slug === selectedShopFilter)
    );
    if (targets.length === 0) {
      onNotify(
        "Tanımlı Hat Yok",
        "Durumu sorgulanacak yapılandırılmış bir WhatsApp instance bulunamadı.",
        "warning"
      );
      return;
    }
    setRefreshingAll(true);
    let okCount = 0;
    for (const row of targets) {
      const st = await checkSingleRowStatus(row, true);
      if (st?.connected) okCount++;
    }
    setRefreshingAll(false);
    onNotify(
      "Tüm Hatlar Kontrol Edildi",
      `${targets.length} tanımlı hattan ${okCount} tanesi aktif (Bağlı) durumda.`,
      okCount === targets.length ? "success" : "warning"
    );
  };

  // Adım Adım Bağlama Modalını Aç
  const openConnectWizard = (prefillRow?: LineRowItem) => {
    if (prefillRow) {
      const live = liveStatusMap[prefillRow.rowKey];
      if (live?.checked && live.connected) {
        onNotify(
          "Aktif Oturum Koruması",
          `${prefillRow.shop.name} (${prefillRow.label}) şu an bağlı (open). Yeniden bağlamak için önce 'Bağlantıyı Kes' ile oturumu sonlandırın.`,
          "warning"
        );
        return;
      }
    }

    const defaultShop =
      prefillRow?.shop ||
      (selectedShopFilter !== "all"
        ? shops.find((s) => s.slug === selectedShopFilter)
        : shops[0]) ||
      shops[0];

    if (!defaultShop) {
      onNotify("Dükkan Bulunamadı", "Önce bir berber dükkanı oluşturun.", "warning");
      return;
    }

    const targetType = prefillRow?.barber ? prefillRow.barber.id : "main";
    const suggested = prefillRow?.barber
      ? suggestBarberInstance(defaultShop, prefillRow.barber)
      : suggestShopInstance(defaultShop);
    const defaultPhone = prefillRow?.barber
      ? prefillRow.barber.phone || ""
      : defaultShop.whatsappPhone ||
        defaultShop.shopSettings?.whatsappPhone ||
        defaultShop.phone ||
        "";

    setWizardShopSlug(defaultShop.slug);
    setWizardTargetType(targetType);
    setWizardInstanceDraft(suggested);
    setWizardPhoneDraft(defaultPhone);
    setWizardMode("qr");
    setWizardQrBase64(null);
    setWizardPairingCode(null);
    setWizardConnected(false);
    setWizardError(null);
    setWizardStep(prefillRow ? 2 : 1);
    setWizardOpen(true);
  };

  const wizardShop = useMemo(
    () => shops.find((s) => s.slug === wizardShopSlug) || null,
    [shops, wizardShopSlug]
  );

  const wizardBarber = useMemo(() => {
    if (!wizardShop || wizardTargetType === "main") return undefined;
    return (wizardShop.barbers || []).find(
      (b) => b.id === wizardTargetType && !b.isAnyOption
    );
  }, [wizardShop, wizardTargetType]);

  const wizardRowKey = wizardShop
    ? wizardBarber
      ? `${wizardShop.slug}::barber::${wizardBarber.id}`
      : `${wizardShop.slug}::main`
    : "";

  const wizardTargetIsCurrentlyOpen = Boolean(
    wizardRowKey && liveStatusMap[wizardRowKey]?.checked && liveStatusMap[wizardRowKey]?.connected
  );

  const handleWizardTargetChange = (nextShopSlug: string, nextTarget: "main" | string) => {
    setWizardShopSlug(nextShopSlug);
    setWizardTargetType(nextTarget);
    const s = shops.find((x) => x.slug === nextShopSlug);
    if (!s) return;
    if (nextTarget === "main") {
      setWizardInstanceDraft(suggestShopInstance(s));
      setWizardPhoneDraft(
        s.whatsappPhone || s.shopSettings?.whatsappPhone || s.phone || ""
      );
    } else {
      const b = (s.barbers || []).find((x) => x.id === nextTarget);
      if (b) {
        setWizardInstanceDraft(suggestBarberInstance(s, b));
        setWizardPhoneDraft(b.phone || "");
      }
    }
    setWizardQrBase64(null);
    setWizardPairingCode(null);
    setWizardConnected(false);
    setWizardError(null);
  };

  const cleanWizardInstance = sanitizeInstanceName(wizardInstanceDraft);

  // Adım 3 -> Kullanıcı açıkça "Bağla" butonuna bastığında çalışır
  const handleWizardConnect = async () => {
    if (!wizardShop) return;
    if (!cleanWizardInstance) {
      setWizardError("Geçerli bir instance adı girin (harf/rakam).");
      return;
    }
    if (wizardMode === "pairing" && !wizardPhoneDraft.trim()) {
      setWizardError("8 haneli kod için telefon numarası girin (örn: 905XXXXXXXXX).");
      return;
    }

    setWizardLoading(true);
    setWizardError(null);
    setWizardQrBase64(null);
    setWizardPairingCode(null);

    try {
      const bodyPayload: Record<string, unknown> = {
        shopId: wizardShop.slug,
        instanceName: cleanWizardInstance,
        mode: wizardMode,
      };
      if (wizardBarber) {
        bodyPayload.barberId = wizardBarber.id;
      }
      if (wizardMode === "pairing") {
        bodyPayload.phone = wizardPhoneDraft.trim();
      }

      const res = await fetch("/api/admin/whatsapp/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setWizardError(data.error || "Evolution API bağlantısı başarısız oldu.");
        return;
      }

      const savedInst =
        data.whatsappInstance || data.whatsappInstanceName || cleanWizardInstance;
      setWizardInstanceDraft(savedInst);

      // Sunucu CAS kilidiyle kaydetti; yerel context'i skipCloudSync ile güncelle
      if (wizardBarber) {
        onBarberWhatsAppUpdated(wizardShop.slug, wizardBarber.id, savedInst);
      } else {
        onShopWhatsAppUpdated(wizardShop.slug, {
          whatsappInstanceName: savedInst,
          whatsappEnabled: Boolean(data.alreadyConnected || data.whatsappEnabled),
          ...(data.whatsappPhone ? { whatsappPhone: data.whatsappPhone } : {}),
        });
      }

      if (data.alreadyConnected) {
        setWizardConnected(true);
        setLiveStatusMap((prev) => ({
          ...prev,
          [wizardRowKey]: {
            checked: true,
            connected: true,
            state: "open",
            checkedAt: Date.now(),
          },
        }));
        setWizardStep(4);
        onNotify(
          "Hat Zaten Bağlı ✅",
          `${savedInst} oturumu zaten aktif (open); mevcut oturum korundu.`,
          "success"
        );
        return;
      }

      if (data.qrCodeBase64) {
        setWizardQrBase64(data.qrCodeBase64);
      }
      if (data.formattedPairingCode || data.pairingCode) {
        setWizardPairingCode(data.formattedPairingCode || data.pairingCode);
      }

      setLiveStatusMap((prev) => ({
        ...prev,
        [wizardRowKey]: {
          checked: true,
          connected: false,
          state: "connecting",
          checkedAt: Date.now(),
        },
      }));
      setWizardStep(4);
    } catch (err) {
      setWizardError((err as Error)?.message || "Bağlantı isteği başarısız oldu.");
    } finally {
      setWizardLoading(false);
    }
  };

  // Adım 4 -> Canlı Durum Doğrulama (sadece GET /api/admin/whatsapp/status)
  const handleWizardVerifyLive = async () => {
    if (!wizardShop || !cleanWizardInstance) return;
    setWizardLoading(true);
    setWizardError(null);
    try {
      const qs = new URLSearchParams({
        shopId: wizardShop.slug,
        instanceName: cleanWizardInstance,
      });
      if (wizardBarber) {
        qs.set("barberId", wizardBarber.id);
      }
      const res = await fetch(`/api/admin/whatsapp/status?${qs.toString()}`, {
        method: "GET",
        headers: authHeaders,
      });
      const data = await res.json();
      const isConn = Boolean(data.connected);

      setLiveStatusMap((prev) => ({
        ...prev,
        [wizardRowKey]: {
          checked: true,
          connected: isConn,
          state: data.state || (isConn ? "open" : "close"),
          error: data.error,
          checkedAt: Date.now(),
        },
      }));

      if (isConn) {
        setWizardConnected(true);
        setWizardQrBase64(null);
        setWizardPairingCode(null);
        if (!wizardBarber) {
          onShopWhatsAppUpdated(wizardShop.slug, {
            whatsappEnabled: true,
            whatsappInstanceName: cleanWizardInstance,
          });
        }
        onNotify(
          "Bağlantı Doğrulandı ✅",
          `${wizardShop.name} (${wizardBarber ? wizardBarber.name : "Ana Hat"}) aktif durumda.`,
          "success"
        );
      } else {
        setWizardError(
          `Henüz bağlanmadı (durum: ${data.state || "bekliyor"}). Telefonda onayladıktan sonra tekrar doğrulayın.`
        );
      }
    } catch (err) {
      setWizardError((err as Error)?.message || "Durum doğrulanamadı.");
    } finally {
      setWizardLoading(false);
    }
  };

  // Onaylı Bağlantı Kesme
  const handleConfirmDisconnect = async () => {
    if (!disconnectModal || !disconnectModal.confirmed) return;
    const { row, clearBarberInstance } = disconnectModal;

    setDisconnectModal((prev) => (prev ? { ...prev, loading: true } : null));
    try {
      const bodyPayload: Record<string, unknown> = {
        shopId: row.shop.slug,
        instanceName: row.instanceName,
      };
      if (row.barber) {
        bodyPayload.barberId = row.barber.id;
        bodyPayload.clearInstance = clearBarberInstance;
      }

      const res = await fetch("/api/admin/whatsapp/disconnect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify(bodyPayload),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        onNotify(
          "Bağlantı Kesilemedi",
          data.error || "Oturum kapatılırken bir hata oluştu.",
          "warning"
        );
        setDisconnectModal((prev) => (prev ? { ...prev, loading: false } : null));
        return;
      }

      if (row.barber) {
        if (clearBarberInstance) {
          onBarberWhatsAppUpdated(row.shop.slug, row.barber.id, undefined);
        }
      } else {
        onShopWhatsAppUpdated(row.shop.slug, {
          whatsappEnabled: false,
        });
      }

      setLiveStatusMap((prev) => ({
        ...prev,
        [row.rowKey]: {
          checked: true,
          connected: false,
          state: row.barber && clearBarberInstance ? "unconfigured" : "close",
          checkedAt: Date.now(),
        },
      }));

      onNotify(
        `Bağlantı Kesildi — ${row.shop.name} (${row.label})`,
        row.barber && clearBarberInstance
          ? "Özel usta hattı kapatıldı ve dükkan ana hattına dönüldü."
          : `${row.instanceName} oturumu güvenli şekilde sonlandırıldı.`,
        "warning"
      );
      setDisconnectModal(null);
    } catch (err) {
      onNotify(
        "Sunucu Hatası",
        (err as Error)?.message || "Bağlantı kesme isteği başarısız oldu.",
        "warning"
      );
      setDisconnectModal((prev) => (prev ? { ...prev, loading: false } : null));
    }
  };

  return (
    <section
      id="super-admin-whatsapp-hub"
      className="mb-6 rounded-2xl border border-teal-500/35 bg-gradient-to-b from-[#0f1918] via-[#0d1413] to-[#0b100f] p-4 shadow-xl shadow-black/40 sm:p-5"
    >
      {/* Üst Başlık ve Kontroller */}
      <div className="flex flex-col justify-between gap-3 border-b border-teal-500/20 pb-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-teal-400/40 bg-teal-500/15 text-teal-300">
            <MessageSquare className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-[#fdf8f5] sm:text-lg">
                WhatsApp Hat Yönetimi (Evolution API)
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300">
                <ShieldCheck className="h-3 w-3" />
                Aktif Oturum Korumalı
              </span>
            </div>
            <p className="mt-0.5 text-xs text-stone-400">
              Her dükkanın <strong>Ana Hattı</strong> ve <strong>Usta Hatları</strong> ayrı satırlarda izlenir. Durum kontrolü aktif oturumu asla kesmez.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedShopFilter}
            onChange={(e) => setSelectedShopFilter(e.target.value)}
            className="rounded-xl border border-teal-500/35 bg-[#08100f] px-3 py-2 text-xs font-bold text-[#fdf8f5] outline-none focus:border-teal-400"
          >
            <option value="all">Tüm Dükkanlar ({shops.length})</option>
            {shops.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={refreshingAll}
            onClick={handleRefreshAll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-teal-400/40 bg-teal-500/15 px-3 py-2 text-xs font-black text-teal-200 transition hover:bg-teal-500/25 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingAll ? "animate-spin" : ""}`} />
            <span>{refreshingAll ? "Yenileniyor..." : "Tüm Durumları Yenile"}</span>
          </button>

          <button
            type="button"
            onClick={() => openConnectWizard()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-3.5 py-2 text-xs font-black text-[#051a12] shadow-md shadow-emerald-500/20 transition hover:brightness-110 active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.6]" />
            <span>Yeni Hat / Instance Bağla</span>
          </button>
        </div>
      </div>

      {/* Özet İstatistik Barı */}
      <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#111918] px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-stone-400">
            Toplam Slot
          </span>
          <span className="mt-0.5 block text-lg font-black text-[#fdf8f5]">
            {summaryCounts.total}
          </span>
        </div>
        <div className="rounded-xl border border-teal-500/25 bg-teal-950/20 px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-teal-300">
            Tanımlı Instance
          </span>
          <span className="mt-0.5 block text-lg font-black text-teal-200">
            {summaryCounts.configured}
          </span>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Bağlı (Aktif)
          </span>
          <span className="mt-0.5 block text-lg font-black text-emerald-300">
            {summaryCounts.connected}
          </span>
        </div>
        <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 px-3 py-2">
          <span className="block text-[10px] font-bold uppercase tracking-wider text-rose-300">
            Kopuk / Sorunlu
          </span>
          <span className="mt-0.5 block text-lg font-black text-rose-300">
            {summaryCounts.disconnected}
          </span>
        </div>
      </div>

      {/* Dükkan Bazlı Hat Kartları / Tablosu */}
      <div className="mt-4 space-y-3.5">
        {filteredShops.map((shop) => {
          const shopRows = allRows.filter((r) => r.shop.slug === shop.slug);
          return (
            <div
              key={shop.slug}
              className="overflow-hidden rounded-xl border border-white/10 bg-[#101615]"
            >
              {/* Dükkan Başlık Şeridi */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#141d1b] px-3.5 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Building2 className="h-4 w-4 text-teal-400 shrink-0" />
                  <span className="text-sm font-extrabold text-[#fdf8f5] truncate">
                    {shop.name}
                  </span>
                  <span className="rounded-md border border-white/10 bg-black/30 px-2 py-0.5 font-mono text-[10px] text-stone-400">
                    /{shop.slug}
                  </span>
                </div>
                <span className="text-[11px] font-bold text-stone-400">
                  1 Ana Hat • {Math.max(0, shopRows.length - 1)} Usta
                </span>
              </div>

              {/* Hat Satırları */}
              <div className="divide-y divide-white/5">
                {shopRows.map((row) => {
                  const badge = getBadgeInfo(row);
                  const live = liveStatusMap[row.rowKey];
                  const isBusy = refreshingKey === row.rowKey;
                  const isLiveOpen = Boolean(live?.checked && live.connected);

                  return (
                    <div
                      key={row.rowKey}
                      className="flex flex-col gap-3 px-3.5 py-3 transition hover:bg-white/[0.02] lg:flex-row lg:items-center lg:justify-between"
                    >
                      {/* Sol: Hat Tipi, Usta/Ana Hat, Instance ve Numara */}
                      <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                        {/* Hat / Usta Adı */}
                        <div className="flex items-center gap-2 sm:col-span-4 min-w-0">
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-black uppercase tracking-wider ${
                              row.isMain
                                ? "border border-amber-400/40 bg-amber-500/15 text-amber-300"
                                : "border border-sky-400/35 bg-sky-500/15 text-sky-300"
                            }`}
                          >
                            {row.isMain ? (
                              <Smartphone className="h-3 w-3" />
                            ) : (
                              <UserCheck className="h-3 w-3" />
                            )}
                            {row.isMain ? "Ana Hat" : "Usta"}
                          </span>
                          <div className="min-w-0">
                            <span className="block truncate text-xs font-extrabold text-[#fdf8f5]">
                              {row.isMain ? shop.name : row.label}
                            </span>
                            <span className="block truncate text-[10px] text-stone-400">
                              {row.subLabel}
                            </span>
                          </div>
                        </div>

                        {/* Instance Adı */}
                        <div className="sm:col-span-3 min-w-0">
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-stone-500 sm:hidden">
                            Instance Adı
                          </span>
                          {row.instanceName ? (
                            <span className="inline-block max-w-full truncate rounded-md border border-teal-500/30 bg-teal-500/10 px-2 py-0.5 font-mono text-[11px] font-bold text-teal-200">
                              {row.instanceName}
                            </span>
                          ) : (
                            <span className="text-[11px] italic text-stone-500">
                              {row.isMain ? "Tanımlı değil" : "Ana hattı kullanır"}
                            </span>
                          )}
                        </div>

                        {/* Bağlı Numara */}
                        <div className="sm:col-span-2 min-w-0">
                          <span className="block text-[9px] font-bold uppercase tracking-wider text-stone-500 sm:hidden">
                            Numara
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-stone-300 truncate">
                            <Phone className="h-3 w-3 text-stone-500 shrink-0" />
                            {row.phone || "-"}
                          </span>
                        </div>

                        {/* Anlık Durum Rozeti */}
                        <div className="sm:col-span-3 flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                              badge.kind === "connected"
                                ? "border border-emerald-400/50 bg-emerald-500/20 text-emerald-300"
                                : badge.kind === "disconnected"
                                ? "border border-rose-500/50 bg-rose-500/20 text-rose-300"
                                : "border border-amber-400/40 bg-amber-500/15 text-amber-200"
                            }`}
                          >
                            {badge.kind === "connected" ? (
                              <Wifi className="h-3 w-3" />
                            ) : badge.kind === "disconnected" ? (
                              <WifiOff className="h-3 w-3" />
                            ) : (
                              <Clock className="h-3 w-3" />
                            )}
                            <span>{badge.text}</span>
                          </span>
                          <span className="text-[10px] text-stone-500 truncate">
                            {badge.detail}
                          </span>
                        </div>
                      </div>

                      {/* Sağ: Satır Aksiyonları */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy || !row.instanceName}
                          onClick={() => checkSingleRowStatus(row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-500/35 bg-teal-500/15 px-2.5 py-1.5 text-[11px] font-bold text-teal-200 transition hover:bg-teal-500/25 disabled:opacity-40 cursor-pointer"
                          title="Yalnızca anlık durumu sorgular, oturumu bozmaz"
                        >
                          <RefreshCw className={`h-3 w-3 ${isBusy ? "animate-spin" : ""}`} />
                          <span>Durumu Yenile</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openConnectWizard(row)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition cursor-pointer ${
                            isLiveOpen
                              ? "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300/80 hover:bg-emerald-500/15"
                              : "bg-gradient-to-r from-amber-400 to-amber-500 text-[#1a110b] hover:brightness-110"
                          }`}
                          title={
                            isLiveOpen
                              ? "Hat zaten bağlı (open). Yeniden bağlamak için önce bağlantıyı kesin."
                              : "QR Kod veya 8 Haneli Kod ile bağla"
                          }
                        >
                          <QrCode className="h-3 w-3" />
                          <span>
                            {isLiveOpen
                              ? "Bağlı"
                              : row.instanceName
                              ? "Yeniden Bağla"
                              : "Bağla"}
                          </span>
                        </button>

                        {row.instanceName && (
                          <button
                            type="button"
                            onClick={() =>
                              setDisconnectModal({
                                row,
                                confirmed: false,
                                clearBarberInstance: false,
                                loading: false,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 transition hover:bg-rose-500/30 cursor-pointer"
                            title="Onay alarak WhatsApp oturumunu kapat"
                          >
                            <Power className="h-3 w-3" />
                            <span>Bağlantıyı Kes</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* ADIM ADIM YENİ HAT / INSTANCE BAĞLAMA MODALI */}
      <AnimatePresence>
        {wizardOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !wizardLoading && setWizardOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl border border-teal-500/40 bg-[#101817] p-5 shadow-2xl"
            >
              {/* Modal Başlık */}
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-500/20 text-teal-300">
                    <MessageSquare className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#fdf8f5] sm:text-base">
                      WhatsApp Hattı Bağlama Sihirbazı
                    </h3>
                    <p className="text-[11px] text-stone-400">
                      Adım {wizardStep} / 4 • CAS Kilitli Güvenli Kayıt
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={wizardLoading}
                  onClick={() => setWizardOpen(false)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Adım Göstergesi */}
              <div className="mt-3.5 grid grid-cols-4 gap-1.5">
                {[
                  { step: 1, label: "1. Dükkan/Hat" },
                  { step: 2, label: "2. Instance" },
                  { step: 3, label: "3. Bağlantı" },
                  { step: 4, label: "4. Doğrulama" },
                ].map((item) => (
                  <div
                    key={item.step}
                    className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-black ${
                      wizardStep === item.step
                        ? "border-teal-400 bg-teal-500/25 text-teal-200"
                        : wizardStep > item.step
                        ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                        : "border-white/10 bg-white/5 text-stone-500"
                    }`}
                  >
                    {item.label}
                  </div>
                ))}
              </div>

              {/* Hata Kutusu */}
              {wizardError && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400 mt-0.5" />
                  <span>{wizardError}</span>
                </div>
              )}

              {/* ADIM 1: Dükkan & Ana Hat / Usta Seçimi */}
              {wizardStep === 1 && (
                <div className="mt-4 space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-teal-200">
                      Dükkan Seçin
                    </label>
                    <select
                      value={wizardShopSlug}
                      onChange={(e) => handleWizardTargetChange(e.target.value, "main")}
                      className="w-full rounded-xl border border-teal-500/35 bg-[#09100f] px-3 py-2.5 text-xs font-bold text-[#fdf8f5] outline-none focus:border-teal-400"
                    >
                      {shops.map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.name} (/{s.slug})
                        </option>
                      ))}
                    </select>
                  </div>

                  {wizardShop && (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-teal-200">
                        Hat Türü / Usta Seçin
                      </label>
                      <select
                        value={wizardTargetType}
                        onChange={(e) =>
                          handleWizardTargetChange(wizardShop.slug, e.target.value)
                        }
                        className="w-full rounded-xl border border-teal-500/35 bg-[#09100f] px-3 py-2.5 text-xs font-bold text-[#fdf8f5] outline-none focus:border-teal-400"
                      >
                        <option value="main">
                          🏢 Dükkan Ana Hattı ({wizardShop.name})
                        </option>
                        {(wizardShop.barbers || [])
                          .filter((b) => !b.isAnyOption)
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              💈 Usta: {b.name} ({b.chairName})
                              {b.whatsappInstance ? ` — [${b.whatsappInstance}]` : ""}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {wizardTargetIsCurrentlyOpen && (
                    <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-xs text-amber-200">
                      <strong>⚠️ Aktif Oturum Koruması:</strong> Seçtiğiniz hat şu an <strong>Bağlı (open)</strong> görünüyor. Mevcut oturumu bozmamak için önce tablodan <strong>Bağlantıyı Kes</strong> işlemini onaylayarak yapmalısınız.
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setWizardOpen(false)}
                      className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
                    >
                      İptal
                    </button>
                    <button
                      type="button"
                      disabled={!wizardShop || wizardTargetIsCurrentlyOpen}
                      onClick={() => {
                        setWizardError(null);
                        setWizardStep(2);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-500 px-4 py-2 text-xs font-black text-[#051a12] hover:bg-teal-400 disabled:opacity-40 cursor-pointer"
                    >
                      <span>Devam Et</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ADIM 2: Instance Adı Önerisi & Doğrulama */}
              {wizardStep === 2 && wizardShop && (
                <div className="mt-4 space-y-3.5">
                  <div className="rounded-xl border border-white/10 bg-[#0b1211] p-3 text-xs text-stone-300">
                    <div>
                      <strong>Dükkan:</strong> {wizardShop.name}
                    </div>
                    <div className="mt-0.5">
                      <strong>Hedef Hat:</strong>{" "}
                      {wizardBarber ? `Usta: ${wizardBarber.name}` : "Dükkan Ana Hattı"}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-bold text-teal-200">
                        Evolution API Instance Adı
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          setWizardInstanceDraft(
                            wizardBarber
                              ? suggestBarberInstance(wizardShop, wizardBarber)
                              : suggestShopInstance(wizardShop)
                          )
                        }
                        className="text-[11px] font-bold text-teal-300 hover:underline cursor-pointer"
                      >
                        Otomatik Öneriyi Uygula
                      </button>
                    </div>
                    <input
                      type="text"
                      value={wizardInstanceDraft}
                      onChange={(e) => setWizardInstanceDraft(e.target.value)}
                      placeholder="shop-dukkan-adi"
                      className="w-full rounded-xl border border-teal-500/35 bg-[#09100f] px-3 py-2.5 font-mono text-xs font-bold text-[#fdf8f5] outline-none focus:border-teal-400"
                    />
                    <p className="mt-1 text-[11px] text-stone-400">
                      Kaydedilecek temiz ad:{" "}
                      <code className="rounded bg-teal-500/15 px-1.5 py-0.5 font-mono text-teal-300">
                        {cleanWizardInstance || "(geçersiz)"}
                      </code>
                    </p>
                  </div>

                  <div className="flex justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWizardError(null);
                        setWizardStep(1);
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
                    >
                      Geri
                    </button>
                    <button
                      type="button"
                      disabled={!cleanWizardInstance}
                      onClick={() => {
                        setWizardError(null);
                        setWizardStep(3);
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-teal-500 px-4 py-2 text-xs font-black text-[#051a12] hover:bg-teal-400 disabled:opacity-40 cursor-pointer"
                    >
                      <span>Bağlantı Yöntemine Geç</span>
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* ADIM 3: QR Kod veya 8 Haneli Kod ile Bağlama */}
              {wizardStep === 3 && wizardShop && (
                <div className="mt-4 space-y-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setWizardMode("qr");
                        setWizardError(null);
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-black transition cursor-pointer ${
                        wizardMode === "qr"
                          ? "border-emerald-400 bg-emerald-500/20 text-emerald-200"
                          : "border-white/10 bg-white/5 text-stone-400 hover:text-white"
                      }`}
                    >
                      <QrCode className="h-4 w-4" />
                      <span>QR Kod ile Bağla</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setWizardMode("pairing");
                        setWizardError(null);
                      }}
                      className={`flex items-center justify-center gap-2 rounded-xl border py-3 text-xs font-black transition cursor-pointer ${
                        wizardMode === "pairing"
                          ? "border-amber-400 bg-amber-500/20 text-amber-200"
                          : "border-white/10 bg-white/5 text-stone-400 hover:text-white"
                      }`}
                    >
                      <KeyRound className="h-4 w-4" />
                      <span>8 Haneli Kod</span>
                    </button>
                  </div>

                  {wizardMode === "pairing" ? (
                    <div>
                      <label className="mb-1 block text-xs font-bold text-amber-200">
                        WhatsApp Telefon Numarası (Örn: 905XXXXXXXXX)
                      </label>
                      <input
                        type="tel"
                        value={wizardPhoneDraft}
                        onChange={(e) => setWizardPhoneDraft(e.target.value)}
                        placeholder="905XXXXXXXXX"
                        className="w-full rounded-xl border border-amber-400/40 bg-[#09100f] px-3 py-2.5 font-mono text-xs font-bold text-[#fdf8f5] outline-none focus:border-amber-400"
                      />
                      <p className="mt-1 text-[11px] text-stone-400">
                        Üretilen 8 haneli kodu telefonda <strong>WhatsApp &gt; Bağlı Cihazlar &gt; Telefon numarasıyla bağla</strong> bölümüne girin.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3 text-xs text-emerald-100/90">
                      Telefonda <strong>WhatsApp &gt; Bağlı Cihazlar &gt; Cihaz Bağla</strong> ekranından ekrana gelecek QR kodu okutmanız yeterlidir. Instance zaten bağlıysa (open) yeni QR üretilmeden mevcut oturum korunur.
                    </div>
                  )}

                  <div className="flex justify-between gap-2 pt-2">
                    <button
                      type="button"
                      disabled={wizardLoading}
                      onClick={() => {
                        setWizardError(null);
                        setWizardStep(2);
                      }}
                      className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
                    >
                      Geri
                    </button>
                    <button
                      type="button"
                      disabled={wizardLoading}
                      onClick={handleWizardConnect}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2.5 text-xs font-black text-[#051a12] shadow-md transition hover:brightness-110 disabled:opacity-60 cursor-pointer"
                    >
                      {wizardLoading ? (
                        <RefreshCw className="h-4 w-4 animate-spin" />
                      ) : wizardMode === "qr" ? (
                        <QrCode className="h-4 w-4" />
                      ) : (
                        <KeyRound className="h-4 w-4" />
                      )}
                      <span>
                        {wizardLoading
                          ? "Bağlantı Hazırlanıyor..."
                          : wizardMode === "qr"
                          ? "QR Kod Üret"
                          : "8 Haneli Kod Üret"}
                      </span>
                    </button>
                  </div>
                </div>
              )}

              {/* ADIM 4: Canlı Durum Doğrulama */}
              {wizardStep === 4 && wizardShop && (
                <div className="mt-4 space-y-4">
                  {wizardConnected ? (
                    <div className="rounded-2xl border border-emerald-400/50 bg-emerald-950/30 p-5 text-center">
                      <CheckCircle2 className="mx-auto h-11 w-11 text-emerald-400" />
                      <h4 className="mt-2 text-base font-black text-emerald-200">
                        WhatsApp Hattı Aktif ve Bağlı ✅
                      </h4>
                      <p className="mt-1 text-xs text-stone-300">
                        <strong>{wizardShop.name}</strong> —{" "}
                        <strong>{wizardBarber ? wizardBarber.name : "Ana Hat"}</strong>{" "}
                        (<code className="font-mono text-teal-300">{cleanWizardInstance}</code>) başarıyla doğrulandı.
                      </p>
                    </div>
                  ) : (
                    <>
                      {wizardQrBase64 && (
                        <div className="flex flex-col items-center gap-3 rounded-2xl border border-emerald-500/40 bg-[#0b1311] p-4 sm:flex-row">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={wizardQrBase64}
                            alt="WhatsApp QR Kod"
                            className="h-48 w-48 shrink-0 rounded-xl border border-stone-200 bg-white p-2 object-contain"
                          />
                          <div className="space-y-1.5 text-xs text-stone-300">
                            <p className="font-black text-emerald-300">
                              📱 QR Kodu Okutun ({cleanWizardInstance})
                            </p>
                            <p className="text-[11px] leading-relaxed">
                              1. Telefonda WhatsApp&apos;ı açın.<br />
                              2. <strong>Bağlı Cihazlar &gt; Cihaz Bağla</strong> ekranından QR kodu okutun.<br />
                              3. Okuttuktan sonra aşağıdaki <strong>Canlı Durumu Doğrula</strong> butonuna basın.
                            </p>
                          </div>
                        </div>
                      )}

                      {wizardPairingCode && (
                        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-amber-400/50 bg-amber-500/10 p-4 sm:flex-row sm:items-center">
                          <div>
                            <span className="block text-[10px] font-black uppercase tracking-widest text-amber-300">
                              8 Haneli Eşleştirme Kodu
                            </span>
                            <span className="mt-0.5 block font-mono text-2xl font-black tracking-[0.2em] text-[#fdf8f5]">
                              {wizardPairingCode}
                            </span>
                            <span className="mt-1 block text-[11px] text-stone-300">
                              Telefonda onayladıktan sonra <strong>Canlı Durumu Doğrula</strong> butonuna basın.
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                wizardPairingCode.replace(/-/g, "")
                              );
                              setCopiedCode(true);
                              setTimeout(() => setCopiedCode(false), 2000);
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-amber-300/50 bg-amber-400/20 px-3 py-2 text-xs font-black text-amber-200 hover:bg-amber-400/30 cursor-pointer"
                          >
                            {copiedCode ? (
                              <>
                                <Check className="h-4 w-4" />
                                <span>Kopyalandı</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-4 w-4" />
                                <span>Kopyala</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {!wizardConnected ? (
                      <button
                        type="button"
                        disabled={wizardLoading}
                        onClick={() => {
                          setWizardError(null);
                          setWizardStep(3);
                        }}
                        className="rounded-xl border border-white/15 bg-white/5 px-3.5 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
                      >
                        Yöntem Değiştir
                      </button>
                    ) : (
                      <div />
                    )}

                    <div className="flex items-center gap-2">
                      {!wizardConnected && (
                        <button
                          type="button"
                          disabled={wizardLoading}
                          onClick={handleWizardVerifyLive}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500 px-4 py-2 text-xs font-black text-[#051a12] hover:bg-teal-400 disabled:opacity-60 cursor-pointer"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${wizardLoading ? "animate-spin" : ""}`}
                          />
                          <span>
                            {wizardLoading ? "Doğrulanıyor..." : "Canlı Durumu Doğrula"}
                          </span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setWizardOpen(false)}
                        className="rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/15 cursor-pointer"
                      >
                        {wizardConnected ? "Tamamlandı, Kapat" : "Kapat"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* BAĞLANTIYI KESME ONAY MODALI (YANLIŞLIKLA SİLME/KESME KORUMASI) */}
      <AnimatePresence>
        {disconnectModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !disconnectModal.loading && setDisconnectModal(null)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              className="relative w-full max-w-md rounded-2xl border border-rose-500/45 bg-[#181111] p-5 shadow-2xl"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-rose-500/40 bg-rose-500/15 text-rose-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-[#fdf8f5] sm:text-base">
                    WhatsApp Bağlantısını Kes
                  </h3>
                  <p className="text-xs text-rose-300/80">
                    Aktif oturum Evolution API&apos;den kapatılacak
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 rounded-xl border border-rose-500/25 bg-rose-950/20 p-3 text-xs text-stone-200">
                <p>
                  <strong>Dükkan:</strong> {disconnectModal.row.shop.name}
                </p>
                <p>
                  <strong>Hat / Usta:</strong>{" "}
                  {disconnectModal.row.isMain
                    ? "Dükkan Ana Hattı"
                    : disconnectModal.row.label}
                </p>
                <p>
                  <strong>Instance:</strong>{" "}
                  <code className="font-mono text-rose-200">
                    {disconnectModal.row.instanceName}
                  </code>
                </p>
              </div>

              {!disconnectModal.row.isMain && (
                <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-white/10 bg-white/5 p-2.5 text-xs text-stone-300 select-none">
                  <input
                    type="checkbox"
                    checked={disconnectModal.clearBarberInstance}
                    onChange={(e) =>
                      setDisconnectModal((prev) =>
                        prev
                          ? { ...prev, clearBarberInstance: e.target.checked }
                          : null
                      )
                    }
                    className="mt-0.5 h-4 w-4 accent-amber-500 cursor-pointer"
                  />
                  <span>
                    Ustanın özel instance tanımını da temizle (bundan sonra dükkanın ana WhatsApp hattını kullansın)
                  </span>
                </label>
              )}

              <label className="mt-3 flex cursor-pointer items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs font-bold text-rose-200 select-none">
                <input
                  type="checkbox"
                  checked={disconnectModal.confirmed}
                  onChange={(e) =>
                    setDisconnectModal((prev) =>
                      prev ? { ...prev, confirmed: e.target.checked } : null
                    )
                  }
                  className="mt-0.5 h-4 w-4 accent-rose-500 cursor-pointer"
                />
                <span>
                  Bu hattın WhatsApp oturumunun kesileceğini onaylıyorum.
                </span>
              </label>

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={disconnectModal.loading}
                  onClick={() => setDisconnectModal(null)}
                  className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-bold text-stone-300 hover:bg-white/10 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={!disconnectModal.confirmed || disconnectModal.loading}
                  onClick={handleConfirmDisconnect}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white transition hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
                >
                  <Power className="h-3.5 w-3.5" />
                  <span>
                    {disconnectModal.loading ? "Kapatılıyor..." : "Bağlantıyı Kes"}
                  </span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </section>
  );
}
