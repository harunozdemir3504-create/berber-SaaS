"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  CalendarDays,
  Clock,
  Scissors,
  User,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Loader2,
  ShieldAlert,
  ArrowRight,
  Armchair,
} from "lucide-react";

type CancelPageState =
  | "loading"
  | "active"
  | "cancelling"
  | "cancelled"
  | "already_cancelled"
  | "past"
  | "invalid"
  | "error";

interface AppointmentSummary {
  customerName: string;
  dateLabel: string;
  appointmentDate?: string;
  time: string;
  barberName?: string;
  servicesSummary?: string;
}

export default function CancelAppointmentPage() {
  const params = useParams<{ shopSlug: string; token: string }>();
  const shopSlug = typeof params?.shopSlug === "string" ? params.shopSlug : "";
  const token = typeof params?.token === "string" ? params.token : "";

  const [state, setState] = useState<CancelPageState>("loading");
  const [shopName, setShopName] = useState<string>("");
  const [resolvedSlug, setResolvedSlug] = useState<string>(shopSlug);
  const [appointment, setAppointment] = useState<AppointmentSummary | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // GET isteği YALNIZCA salt okunur bilgi çeker — WhatsApp ve iOS link önizleme botları asla iptal yapamaz
  useEffect(() => {
    if (!shopSlug || !token) {
      setState("invalid");
      return;
    }

    let aborted = false;
    setState("loading");

    void fetch(
      `/api/cancel-appointment?shopSlug=${encodeURIComponent(shopSlug)}&token=${encodeURIComponent(token)}`,
      { method: "GET", cache: "no-store" }
    )
      .then((res) => res.json())
      .then((data) => {
        if (aborted) return;
        if (!data?.ok) {
          setErrorMessage(data?.error || "Randevu bilgileri alınamadı.");
          setState("error");
          return;
        }
        if (data.shopName) setShopName(data.shopName);
        if (data.shopSlug) setResolvedSlug(data.shopSlug);
        if (data.appointment) setAppointment(data.appointment);

        if (data.status === "active") {
          setState("active");
        } else if (data.status === "already_cancelled") {
          setState("already_cancelled");
        } else if (data.status === "past") {
          setState("past");
        } else {
          setState("invalid");
        }
      })
      .catch(() => {
        if (aborted) return;
        setErrorMessage("Sunucuya bağlanılamadı. Lütfen tekrar deneyin.");
        setState("error");
      });

    return () => {
      aborted = true;
    };
  }, [shopSlug, token]);

  // Gerçek iptal işlemi YALNIZCA kullanıcının onay butonuna basıp POST göndermesiyle gerçekleşir
  const handleConfirmCancel = async () => {
    if (state === "cancelling") return;
    setState("cancelling");
    setErrorMessage("");
    try {
      const res = await fetch("/api/cancel-appointment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shopSlug,
          token,
          confirmCancel: true,
        }),
      });
      const data = await res.json().catch(() => null);

      if (res.ok && data?.ok) {
        if (data.shopName) setShopName(data.shopName);
        if (data.shopSlug) setResolvedSlug(data.shopSlug);
        setState("cancelled");
        return;
      }

      if (data?.status === "already_cancelled") {
        setState("already_cancelled");
        return;
      }
      if (data?.status === "past") {
        setState("past");
        return;
      }
      if (data?.status === "invalid") {
        setState("invalid");
        return;
      }

      setErrorMessage(
        data?.error || "Randevu iptal edilemedi. Lütfen tekrar deneyin."
      );
      setState("active");
    } catch {
      setErrorMessage("Bağlantı hatası oluştu. Lütfen tekrar deneyin.");
      setState("active");
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#16110e] via-[#110d0b] to-[#0a0807] px-4 py-10 text-[#fdf8f5] flex items-center justify-center">
      <div className="w-full max-w-md rounded-3xl border border-[#c88a53]/35 bg-[#1b1511]/95 p-6 shadow-2xl shadow-black/70">
        {/* Üst Başlık */}
        <div className="text-center border-b border-white/10 pb-4">
          <span className="inline-flex items-center rounded-full border border-[#c88a53]/45 bg-[#c88a53]/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-[#e6ccb2]">
            {shopName || "Randevu İptal Onayı"}
          </span>
          <h1 className="mt-2.5 text-xl font-black text-[#fdf8f5]">
            {state === "active" || state === "cancelling"
              ? "Randevuyu İptal Etmek İstiyor musunuz?"
              : "Randevu İptal Ekranı"}
          </h1>
        </div>

        {/* Yükleniyor */}
        {state === "loading" && (
          <div className="py-12 text-center">
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#c88a53]" />
            <p className="mt-3 text-xs font-semibold text-[#e6ccb2]/75">
              Randevu bilgileri kontrol ediliyor...
            </p>
          </div>
        )}

        {/* Aktif Onay Ekranı / İptal Ediliyor */}
        {(state === "active" || state === "cancelling") && appointment && (
          <div className="mt-5 space-y-5">
            <div className="rounded-2xl border border-white/10 bg-[#120e0b] p-4 space-y-2.5 text-sm">
              <div className="flex items-center gap-2.5">
                <User className="h-4 w-4 shrink-0 text-[#c88a53]" />
                <span className="text-xs text-[#e6ccb2]/70">Müşteri:</span>
                <span className="font-extrabold text-white">
                  {appointment.customerName}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <CalendarDays className="h-4 w-4 shrink-0 text-[#c88a53]" />
                <span className="text-xs text-[#e6ccb2]/70">Tarih:</span>
                <span className="font-extrabold text-white">
                  {appointment.dateLabel}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0 text-[#c88a53]" />
                <span className="text-xs text-[#e6ccb2]/70">Saat:</span>
                <span className="font-extrabold text-emerald-400">
                  {appointment.time}
                </span>
              </div>
              {appointment.barberName && (
                <div className="flex items-center gap-2.5">
                  <Armchair className="h-4 w-4 shrink-0 text-[#c88a53]" />
                  <span className="text-xs text-[#e6ccb2]/70">Usta:</span>
                  <span className="font-bold text-[#fdf8f5]">
                    {appointment.barberName}
                  </span>
                </div>
              )}
              {appointment.servicesSummary && (
                <div className="flex items-center gap-2.5">
                  <Scissors className="h-4 w-4 shrink-0 text-[#c88a53]" />
                  <span className="text-xs text-[#e6ccb2]/70">Hizmet:</span>
                  <span className="font-bold text-[#fdf8f5]">
                    {appointment.servicesSummary}
                  </span>
                </div>
              )}
            </div>

            {errorMessage && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-xs font-bold text-rose-300">
                {errorMessage}
              </div>
            )}

            <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4 space-y-3.5">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
                <div>
                  <p className="text-sm font-black text-rose-200">
                    Randevuyu İptal Etmek İstiyor musunuz?
                  </p>
                  <p className="mt-0.5 text-xs text-rose-200/80">
                    Onayladığınızda randevunuz iptal edilecek ve saat dilimi diğer müşteriler için boşa çıkarılacaktır.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {resolvedSlug ? (
                  <Link
                    href={`/s/${encodeURIComponent(resolvedSlug)}`}
                    className={`inline-flex items-center justify-center rounded-xl border border-white/15 bg-[#120e0b] py-3 text-xs font-bold text-[#e6ccb2] hover:bg-white/5 ${
                      state === "cancelling" ? "pointer-events-none opacity-50" : ""
                    }`}
                  >
                    Vazgeç
                  </Link>
                ) : null}
                <button
                  type="button"
                  disabled={state === "cancelling"}
                  onClick={() => void handleConfirmCancel()}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 px-4 py-3 text-xs font-black text-white shadow-lg shadow-rose-600/25 transition hover:brightness-110 disabled:opacity-60 cursor-pointer ${
                    resolvedSlug ? "" : "sm:col-span-2"
                  }`}
                >
                  {state === "cancelling" ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>İptal Ediliyor...</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" />
                      <span>Evet, Randevuyu İptal Et</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Başarıyla İptal Edildi */}
        {(state === "cancelled" || state === "already_cancelled") && (
          <div className="mt-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                {state === "cancelled"
                  ? "Randevunuz İptal Edildi"
                  : "Bu Randevu Zaten İptal Edilmiş"}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#e6ccb2]/75">
                {appointment
                  ? `${appointment.dateLabel} saat ${appointment.time} randevunuz iptal edildi ve saat dilimi boşa çıkarıldı.`
                  : "Randevunuz iptal edildi ve işletmeye bilgi verildi."}
              </p>
            </div>
            {resolvedSlug && (
              <Link
                href={`/s/${encodeURIComponent(resolvedSlug)}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#d4af7a] via-[#e5cbb0] to-[#c69d65] px-4 py-3 text-xs font-black text-[#1a110b] shadow-md transition hover:brightness-105"
              >
                <span>Yeni Randevu Al</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        )}

        {/* Saati Geçmiş */}
        {state === "past" && (
          <div className="mt-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/15 border border-amber-500/35 text-amber-400">
              <Clock className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                Randevu Saati Geçmiş
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#e6ccb2]/75">
                Bu randevunun saati geçtiği için online iptal işlemi yapılamamaktadır.
              </p>
            </div>
            {resolvedSlug && (
              <Link
                href={`/s/${encodeURIComponent(resolvedSlug)}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#c88a53]/40 bg-[#c88a53]/15 px-4 py-3 text-xs font-black text-[#e6ccb2]"
              >
                <span>Yeni Randevu Sayfasına Git</span>
              </Link>
            )}
          </div>
        )}

        {/* Geçersiz Token veya Hata */}
        {(state === "invalid" || state === "error") && (
          <div className="mt-6 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-500/15 border border-rose-500/35 text-rose-400">
              <ShieldAlert className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-black text-white">
                {state === "error"
                  ? "Bir Hata Oluştu"
                  : "Geçersiz veya İptal Edilmiş Bağlantı"}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#e6ccb2]/75">
                {errorMessage ||
                  "Bu randevu daha önce iptal edilmiş olabilir veya iptal bağlantısı geçersiz."}
              </p>
            </div>
            {resolvedSlug && (
              <Link
                href={`/s/${encodeURIComponent(resolvedSlug)}`}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#c88a53]/40 bg-[#c88a53]/15 px-4 py-3 text-xs font-black text-[#e6ccb2]"
              >
                <span>İşletme Randevu Sayfasına Dön</span>
              </Link>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
