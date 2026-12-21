"use client";

import React, { useState, useEffect } from "react";
import {
  QrCode,
  CheckCircle2,
  Power,
  Save,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  MessageCircle,
} from "lucide-react";
import type { Barber } from "@/data/mockData";

function buildSuggestedInstance(shopSlug: string, barberName: string): string {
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
  const clean = (val: string) =>
    val
      .trim()
      .split("")
      .map((ch) => trMap[ch] || ch)
      .join("")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

  const base = clean(shopSlug || "shop");
  const staff = clean(barberName || "usta") || "usta";
  const prefix = base.startsWith("shop-") ? base : `shop-${base}`;
  return `${prefix}-${staff}`.slice(0, 64);
}

interface BarberWhatsAppConnectPanelProps {
  shopSlug: string;
  shopDefaultInstance?: string;
  barber: Barber;
  authHeaders: Record<string, string>;
  onInstanceSaved: (
    nextInstance: string | undefined,
    opts?: { skipCloudSync?: boolean }
  ) => void;
  onNotify?: (title: string, message: string, type: "success" | "warning") => void;
  variant?: "admin" | "super-admin";
}

export default function BarberWhatsAppConnectPanel({
  shopSlug,
  shopDefaultInstance,
  barber,
  authHeaders,
  onInstanceSaved,
  onNotify,
  variant = "admin",
}: BarberWhatsAppConnectPanelProps) {
  const [instanceDraft, setInstanceDraft] = useState<string>(
    barber.whatsappInstance || ""
  );
  const [phoneDraft, setPhoneDraft] = useState<string>(barber.phone || "");
  const [showPairingInput, setShowPairingInput] = useState<boolean>(false);
  const [loadingAction, setLoadingAction] = useState<
    "qr" | "pairing" | "status" | "disconnect" | null
  >(null);
  const [statusState, setStatusState] = useState<{
    checked: boolean;
    connected: boolean;
    state: string;
    error?: string;
  }>({
    checked: false,
    connected: false,
    state: barber.whatsappInstance ? "unknown" : "unconfigured",
  });
  const [qrCodeBase64, setQrCodeBase64] = useState<string | null>(null);
  const [pairingCode, setPairingCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState<boolean>(false);
  const [confirmDisconnectChecked, setConfirmDisconnectChecked] = useState<boolean>(false);

  useEffect(() => {
    setInstanceDraft(barber.whatsappInstance || "");
  }, [barber.whatsappInstance]);

  const suggestedName = buildSuggestedInstance(shopSlug, barber.name);
  const effectiveInstance = instanceDraft.trim();
  const isSuper = variant === "super-admin";

  const notify = (
    title: string,
    message: string,
    type: "success" | "warning"
  ) => {
    if (onNotify) {
      onNotify(title, message, type);
    }
  };

  const handleSaveInstanceName = () => {
    const cleaned = instanceDraft.trim();
    onInstanceSaved(cleaned || undefined);
    setQrCodeBase64(null);
    setPairingCode(null);
    setStatusState({
      checked: false,
      connected: false,
      state: cleaned ? "unknown" : "unconfigured",
    });
    notify(
      cleaned
        ? `${barber.name} WhatsApp Instance Kaydedildi`
        : `${barber.name} Varsayılan Hatta Döndü`,
      cleaned
        ? `Instance: ${cleaned}. Şimdi QR okutarak veya durumu kontrol ederek bağlantıyı doğrulayın.`
        : "Instance alanı temizlendi; bu usta için dükkanın ana WhatsApp hattı kullanılacak.",
      "success"
    );
  };

  const handleCheckStatus = async () => {
    const targetInst = effectiveInstance || (barber.whatsappInstance || "").trim();
    if (!targetInst) {
      notify(
        "Instance Adı Boş",
        "Önce bir Evolution API instance adı girin veya QR ile bağlanın.",
        "warning"
      );
      return;
    }

    setLoadingAction("status");
    try {
      const qs = new URLSearchParams({
        shopId: shopSlug,
        barberId: barber.id,
        instanceName: targetInst,
      });
      const res = await fetch(`/api/admin/whatsapp/status?${qs.toString()}`, {
        method: "GET",
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusState({
          checked: true,
          connected: false,
          state: "error",
          error: data.error || `HTTP ${res.status}`,
        });
        notify(
          "Durum Sorgulanamadı",
          data.error || "WhatsApp durumu alınamadı.",
          "warning"
        );
        return;
      }

      const isConn = Boolean(data.connected);
      setStatusState({
        checked: true,
        connected: isConn,
        state: data.state || (isConn ? "open" : "close"),
        error: data.error,
      });

      if (isConn) {
        setQrCodeBase64(null);
        setPairingCode(null);
        const webhookNote =
          data.webhookConfigured === true
            ? " Oto-cevap webhook aktif ✓"
            : data.webhookError
            ? ` (Webhook uyarısı: ${data.webhookError})`
            : "";
        notify(
          `${barber.name} WhatsApp Bağlı ✅`,
          `${targetInst} hattı aktif (${data.state}). Bu ustanın randevuları kendi hattından gidecek.${webhookNote}`,
          data.webhookError ? "warning" : "success"
        );
      } else {
        notify(
          `Bağlı Değil (${data.state || "kapalı"})`,
          data.error ||
            "Henüz eşleştirilmemiş görünüyor. QR Kod veya 8 Haneli Kod ile bağlayabilirsiniz.",
          "warning"
        );
      }
    } catch (err) {
      notify(
        "Bağlantı Hatası",
        (err as Error)?.message || "Durum kontrolü başarısız oldu.",
        "warning"
      );
    } finally {
      setLoadingAction(null);
    }
  };

  const handleConnectQr = async () => {
    if (statusState.connected) {
      notify(
        "Aktif Oturum Koruması",
        `${barber.name} WhatsApp hattı şu an bağlı (open). Yeni QR üretmek için önce bağlantıyı onaylayarak kesmelisiniz.`,
        "warning"
      );
      return;
    }
    const targetInst = effectiveInstance || suggestedName;
    setInstanceDraft(targetInst);
    setLoadingAction("qr");
    setPairingCode(null);
    try {
      const res = await fetch("/api/admin/whatsapp/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          shopId: shopSlug,
          barberId: barber.id,
          instanceName: targetInst,
          mode: "qr",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(
          "QR Kod Üretilemedi",
          data.error || "Evolution API QR bağlantısı başarısız.",
          "warning"
        );
        return;
      }

      const savedInst = data.whatsappInstance || targetInst;
      setInstanceDraft(savedInst);
      onInstanceSaved(savedInst, { skipCloudSync: true });

      if (data.alreadyConnected) {
        setQrCodeBase64(null);
        setStatusState({ checked: true, connected: true, state: "open" });
        notify(
          `${barber.name} WhatsApp Zaten Bağlı ✅`,
          `${savedInst} oturumu aktif durumda.`,
          "success"
        );
      } else if (data.qrCodeBase64) {
        setQrCodeBase64(data.qrCodeBase64);
        setStatusState({ checked: true, connected: false, state: "connecting" });
        notify(
          "QR Kod Hazır",
          `${barber.name} telefonundan WhatsApp > Bağlı Cihazlar > Cihaz Bağla ile QR kodu okutun.`,
          "success"
        );
      } else if (data.formattedPairingCode || data.pairingCode) {
        setPairingCode(data.formattedPairingCode || data.pairingCode);
        setStatusState({ checked: true, connected: false, state: "connecting" });
      }
    } catch (err) {
      notify(
        "Sunucu Hatası",
        (err as Error)?.message || "QR isteği başarısız oldu.",
        "warning"
      );
    } finally {
      setLoadingAction(null);
    }
  };

  const handleConnectPairing = async () => {
    if (statusState.connected) {
      notify(
        "Aktif Oturum Koruması",
        `${barber.name} WhatsApp hattı şu an bağlı (open). Yeni eşleştirme kodu üretmek için önce bağlantıyı onaylayarak kesmelisiniz.`,
        "warning"
      );
      return;
    }
    const cleanPhone = phoneDraft.trim();
    if (!cleanPhone) {
      notify(
        "Telefon Numarası Gerekli",
        "8 haneli eşleştirme kodu için ustanın WhatsApp numarasını girin (örn: 05XX XXX XX XX).",
        "warning"
      );
      return;
    }

    const targetInst = effectiveInstance || suggestedName;
    setInstanceDraft(targetInst);
    setLoadingAction("pairing");
    setQrCodeBase64(null);
    try {
      const res = await fetch("/api/admin/whatsapp/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          shopId: shopSlug,
          barberId: barber.id,
          instanceName: targetInst,
          phone: cleanPhone,
          mode: "pairing",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(
          "Kod Üretilemedi",
          data.error || "Evolution API eşleştirme kodu oluşturamadı.",
          "warning"
        );
        return;
      }

      const savedInst = data.whatsappInstance || targetInst;
      setInstanceDraft(savedInst);
      onInstanceSaved(savedInst, { skipCloudSync: true });

      if (data.alreadyConnected) {
        setPairingCode(null);
        setStatusState({ checked: true, connected: true, state: "open" });
        notify(
          `${barber.name} WhatsApp Zaten Bağlı ✅`,
          `${savedInst} oturumu aktif durumda.`,
          "success"
        );
      } else if (data.formattedPairingCode || data.pairingCode) {
        const codeStr = data.formattedPairingCode || data.pairingCode;
        setPairingCode(codeStr);
        setStatusState({ checked: true, connected: false, state: "connecting" });
        notify(
          `8 Haneli Kod: ${codeStr}`,
          "Ustanın telefonunda WhatsApp > Bağlı Cihazlar > Telefon numarasıyla bağla ekranına girin.",
          "success"
        );
      }
    } catch (err) {
      notify(
        "Sunucu Hatası",
        (err as Error)?.message || "Kod isteği başarısız oldu.",
        "warning"
      );
    } finally {
      setLoadingAction(null);
    }
  };

  const handleDisconnect = async (clearInstance: boolean) => {
    const targetInst = effectiveInstance || (barber.whatsappInstance || "").trim();
    setLoadingAction("disconnect");
    try {
      const res = await fetch("/api/admin/whatsapp/disconnect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...authHeaders,
        },
        body: JSON.stringify({
          shopId: shopSlug,
          barberId: barber.id,
          instanceName: targetInst,
          clearInstance,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        notify(
          "Bağlantı Kesilemedi",
          data.error || "Oturum kapatılamadı.",
          "warning"
        );
        return;
      }

      setQrCodeBase64(null);
      setPairingCode(null);
      setConfirmDisconnectOpen(false);
      setConfirmDisconnectChecked(false);
      if (clearInstance) {
        setInstanceDraft("");
        onInstanceSaved(undefined, { skipCloudSync: true });
        setStatusState({ checked: true, connected: false, state: "unconfigured" });
        notify(
          `${barber.name} Varsayılan Hatta Döndü`,
          "Özel hat kapatıldı. Bu ustanın randevuları dükkanın ana WhatsApp hattından gönderilecek.",
          "success"
        );
      } else {
        setStatusState({ checked: true, connected: false, state: "close" });
        notify(
          `${barber.name} WhatsApp Oturumu Kapatıldı`,
          "Tekrar QR okutarak bağlayabilirsiniz.",
          "warning"
        );
      }
    } catch (err) {
      notify(
        "Sunucu Hatası",
        (err as Error)?.message || "Bağlantı kesme başarısız oldu.",
        "warning"
      );
    } finally {
      setLoadingAction(null);
    }
  };

  const boxCls = isSuper
    ? "mt-2 space-y-2.5 rounded-xl border border-teal-500/30 bg-[#0d1514] p-3"
    : "mt-3 space-y-2.5 rounded-xl border border-emerald-500/30 bg-emerald-50/60 dark:bg-[#0d1514] p-3";

  const inputCls = isSuper
    ? "w-full rounded-lg border border-teal-500/35 bg-[#080d0c] px-2.5 py-1.5 font-mono text-xs font-bold text-[#fdf8f5] placeholder:text-stone-500 outline-none focus:border-teal-400"
    : "w-full rounded-lg border border-stone-300 dark:border-teal-500/35 bg-white dark:bg-[#080d0c] px-2.5 py-1.5 font-mono text-xs font-bold text-stone-900 dark:text-[#fdf8f5] placeholder:text-stone-400 dark:placeholder:text-stone-500 outline-none focus:border-emerald-500 dark:focus:border-teal-400";

  return (
    <div className={boxCls}>
      {/* Üst Bilgi ve Durum Rozeti */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900 dark:text-teal-200">
          <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-teal-400 shrink-0" />
          <span>{barber.name} — Özel WhatsApp Hattı</span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider ${
            statusState.connected
              ? "border border-emerald-500/50 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
              : barber.whatsappInstance
              ? "border border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
              : "border border-stone-300 dark:border-white/15 bg-stone-200/70 dark:bg-white/5 text-stone-600 dark:text-stone-400"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              statusState.connected
                ? "bg-emerald-500"
                : barber.whatsappInstance
                ? "bg-amber-400"
                : "bg-stone-400"
            }`}
          />
          {statusState.connected
            ? "Bağlı (Aktif)"
            : statusState.checked && barber.whatsappInstance
            ? `Bağlı Değil (${statusState.state})`
            : barber.whatsappInstance
            ? "Tanımlı (Durumu Kontrol Et)"
            : "Dükkan Ana Hattı (Varsayılan)"}
        </span>
      </div>

      {/* Instance Adı Girişi + Kaydet */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          value={instanceDraft}
          onChange={(e) => setInstanceDraft(e.target.value)}
          placeholder={`Örn: ${suggestedName} (Boş = Dükkan ana hattı)`}
          className={inputCls}
        />
        <div className="flex items-center gap-1.5 shrink-0">
          {!instanceDraft.trim() && (
            <button
              type="button"
              onClick={() => setInstanceDraft(suggestedName)}
              className="rounded-lg border border-stone-300 dark:border-white/15 bg-white dark:bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-white/10 transition cursor-pointer"
              title="Önerilen instance adını doldur"
            >
              Öner
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveInstanceName}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-[11px] font-black text-white transition active:scale-95 cursor-pointer"
          >
            <Save className="h-3 w-3" />
            <span>Kaydet</span>
          </button>
        </div>
      </div>

      {/* Aksiyon Butonları: QR Okut, 8 Haneli Kod, Durum, Bağlantıyı Kes */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          disabled={loadingAction !== null || statusState.connected}
          onClick={handleConnectQr}
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-teal-500 px-3 py-1.5 text-[11px] font-black text-[#051a12] shadow-sm transition hover:brightness-110 active:scale-95 disabled:opacity-50 cursor-pointer"
          title={
            statusState.connected
              ? "Hat zaten bağlı (open). Yeniden bağlamak için önce bağlantıyı kesin."
              : "QR kod ile WhatsApp bağla"
          }
        >
          <QrCode className="h-3.5 w-3.5" />
          <span>
            {loadingAction === "qr"
              ? "QR Üretiliyor..."
              : statusState.connected
              ? "Bağlı (Oturum Korumalı)"
              : "QR Kod ile Bağla"}
          </span>
        </button>

        <button
          type="button"
          disabled={loadingAction !== null || statusState.connected}
          onClick={() => setShowPairingInput((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-[11px] font-black text-amber-800 dark:text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-50 cursor-pointer"
          title={
            statusState.connected
              ? "Hat zaten bağlı (open). Yeniden bağlamak için önce bağlantıyı kesin."
              : "8 haneli kod ile bağla"
          }
        >
          <KeyRound className="h-3.5 w-3.5" />
          <span>8 Haneli Kod</span>
        </button>

        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={handleCheckStatus}
          className="inline-flex items-center gap-1.5 rounded-lg border border-teal-500/40 bg-teal-500/15 px-2.5 py-1.5 text-[11px] font-black text-teal-800 dark:text-teal-200 transition hover:bg-teal-500/25 disabled:opacity-60 cursor-pointer"
        >
          {loadingAction === "status" ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
          <span>
            {loadingAction === "status" ? "Kontrol Ediliyor..." : "Durumu Kontrol Et"}
          </span>
        </button>

        {(barber.whatsappInstance || effectiveInstance) && (
          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={() => {
              setConfirmDisconnectOpen((v) => !v);
              setConfirmDisconnectChecked(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-black text-rose-700 dark:text-rose-300 transition hover:bg-rose-500/25 disabled:opacity-60 cursor-pointer"
            title="Bu ustanın özel hattını kapat ve dükkan ana hattına dön"
          >
            <Power className="h-3.5 w-3.5" />
            <span>
              {loadingAction === "disconnect" ? "Kapatılıyor..." : "Bağlantıyı Kes"}
            </span>
          </button>
        )}
      </div>

      {/* Bağlantıyı Kesme Onay Kutusu */}
      {confirmDisconnectOpen && (
        <div className="space-y-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs">
          <p className="font-bold text-rose-800 dark:text-rose-200">
            ⚠️ {barber.name} ({effectiveInstance || barber.whatsappInstance}) WhatsApp oturumunu kapatmak üzeresiniz.
          </p>
          <label className="flex cursor-pointer items-center gap-2 text-[11px] text-rose-700 dark:text-rose-200/90 select-none">
            <input
              type="checkbox"
              checked={confirmDisconnectChecked}
              onChange={(e) => setConfirmDisconnectChecked(e.target.checked)}
              className="h-3.5 w-3.5 accent-rose-600 cursor-pointer"
            />
            <span>Oturumun kesileceğini onaylıyorum</span>
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={!confirmDisconnectChecked || loadingAction !== null}
              onClick={() => handleDisconnect(false)}
              className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-black text-white hover:bg-rose-500 disabled:opacity-40 cursor-pointer"
            >
              Sadece Oturumu Kes
            </button>
            <button
              type="button"
              disabled={!confirmDisconnectChecked || loadingAction !== null}
              onClick={() => handleDisconnect(true)}
              className="rounded-lg border border-rose-500/50 bg-rose-950/50 px-2.5 py-1 text-[11px] font-black text-rose-200 hover:bg-rose-600 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              Kes ve Ana Hatta Dön
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmDisconnectOpen(false);
                setConfirmDisconnectChecked(false);
              }}
              className="rounded-lg border border-stone-300 dark:border-white/15 px-2.5 py-1 text-[11px] font-bold text-stone-600 dark:text-stone-300 cursor-pointer"
            >
              Vazgeç
            </button>
          </div>
        </div>
      )}

      {/* Opsiyonel 8 Haneli Kod İçin Telefon Girişi */}
      {showPairingInput && !statusState.connected && (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2">
          <input
            type="tel"
            value={phoneDraft}
            onChange={(e) => setPhoneDraft(e.target.value)}
            placeholder="Usta WhatsApp No: 905XXXXXXXXX"
            className={inputCls}
          />
          <button
            type="button"
            disabled={loadingAction !== null}
            onClick={handleConnectPairing}
            className="shrink-0 rounded-lg bg-amber-400 hover:bg-amber-300 px-3 py-1.5 text-[11px] font-black text-[#1a110b] transition cursor-pointer disabled:opacity-60"
          >
            {loadingAction === "pairing" ? "Üretiliyor..." : "Kodu Üret"}
          </button>
        </div>
      )}

      {/* QR Kod Görseli */}
      {qrCodeBase64 && (
        <div className="flex flex-col sm:flex-row items-center gap-3 rounded-xl border border-emerald-500/40 bg-white dark:bg-[#08120f] p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={qrCodeBase64}
            alt={`${barber.name} WhatsApp QR Kod`}
            className="h-44 w-44 rounded-lg border border-stone-200 bg-white p-1.5 object-contain shrink-0"
          />
          <div className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300">
            <p className="font-black text-emerald-800 dark:text-emerald-300">
              📱 QR Kodu Okutun ({instanceDraft || barber.whatsappInstance})
            </p>
            <p className="text-[11px] leading-relaxed">
              1. <strong>{barber.name}</strong> telefonunda WhatsApp&apos;ı açın.<br />
              2. <strong>Bağlı Cihazlar &gt; Cihaz Bağla</strong> ekranından bu QR kodu okutun.<br />
              3. Okuttuktan sonra <strong>&quot;Durumu Kontrol Et&quot;</strong> butonuna basın.
            </p>
          </div>
        </div>
      )}

      {/* 8 Haneli Eşleştirme Kodu */}
      {pairingCode && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2.5">
          <div>
            <span className="block text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
              8 Haneli Eşleştirme Kodu
            </span>
            <span className="block font-mono text-xl font-black tracking-[0.16em] text-stone-900 dark:text-[#fdf8f5]">
              {pairingCode}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(pairingCode.replace(/-/g, ""));
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 2000);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-400/50 bg-amber-400/20 px-2.5 py-1.5 text-[11px] font-black text-amber-900 dark:text-amber-200 cursor-pointer"
          >
            {copiedCode ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedCode ? "Kopyalandı" : "Kopyala"}</span>
          </button>
        </div>
      )}

      <p className="text-[10px] text-stone-600 dark:text-stone-400 leading-snug">
        💡 Boş bırakılırsa bu ustanın tüm onay ve hatırlatma mesajları otomatik olarak dükkanın ana WhatsApp hattından
        {shopDefaultInstance ? ` (${shopDefaultInstance})` : ""} gönderilir.
      </p>
    </div>
  );
}
