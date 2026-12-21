"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  BellRing,
  Bot,
  CalendarCheck2,
  Calculator,
  Check,
  ChevronDown,
  Clock,
  Globe,
  Link2,
  Menu,
  MousePointerClick,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from "lucide-react";

import type { TenantShop } from "@/data/mockData";

/* ------------------------------------------------------------------ */
/* SABİTLER                                                            */
/* ------------------------------------------------------------------ */

const WHATSAPP_NUMBER = "905355813039";

const buildWhatsAppLink = (message: string) =>
  `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;

const GENERAL_WHATSAPP_URL = buildWhatsAppLink(
  "Merhaba, VIP Randevu Sistemi hakkında bilgi ve canlı demo almak istiyorum."
);

const STANDARD_PACKAGE_WHATSAPP_URL = buildWhatsAppLink(
  "Merhaba, 400 TL Standart Randevu Paketi hakkında bilgi almak istiyorum."
);

const VIP_PACKAGE_WHATSAPP_URL = buildWhatsAppLink(
  "Merhaba, 750 TL VIP WhatsApp Otomasyon Paketi hakkında bilgi almak istiyorum."
);

const VIP_MONTHLY_PRICE = 750;

interface VipLandingPageProps {
  onOpenLiveDemo: () => void;
  demoShopName?: string;
  shops?: TenantShop[];
  onOpenShop?: (slug: string) => void;
}

/**
 * GERÇEK müşteri yorumları buraya eklenebilir.
 * Liste boş olduğu sürece yorum bölümü sayfada hiç görünmez.
 * Örnek: { name: "Ahmet Usta", business: "Usta Berber • İzmir", text: "..." }
 */
const TESTIMONIALS: { name: string; business: string; text: string }[] = [];

function WhatsAppIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .16 5.33.16 11.9c0 2.1.55 4.15 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.57 0 11.9-5.33 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.8h-.01a9.87 9.87 0 0 1-5.04-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.52-5.26c0-5.45 4.44-9.89 9.91-9.89 2.65 0 5.13 1.03 7 2.9a9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.89-9.88 9.89Zm5.42-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.48-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.91-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.71.23 1.36.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35Z" />
    </svg>
  );
}

const NAV_LINKS = [
  { href: "#nasil-calisir", label: "Nasıl Çalışır?" },
  { href: "#ozellikler", label: "Özellikler" },
  { href: "#fiyatlandirma", label: "Fiyatlar" },
  { href: "#sss", label: "SSS" },
];

const SECTORS = [
  "Berber",
  "Kuaför",
  "Güzellik Merkezi",
  "Klinik",
  "Dövme Stüdyosu",
  "Tırnak & Kirpik",
  "Masaj & SPA",
];

const PAIN_POINTS = [
  "Müşteri koltuktayken telefon susmuyor, işiniz sürekli bölünüyor",
  "Randevusunu unutan müşteri yüzünden saatler boş geçiyor",
  "Defterde üstü çizilmiş, birbirine giren saatler",
  "Gece gelen “yarın yer var mı?” mesajları cevapsız kalıyor",
];

const SOLUTIONS = [
  "Müşteri boş saatleri kendisi görüp 10 saniyede randevu alıyor",
  "WhatsApp hatırlatması otomatik gidiyor; gelemeyecek olan önceden iptal ediyor",
  "Tüm randevular telefonunuzda tek ekranda, çakışma imkânsız",
  "WhatsApp asistanınız 7/24 randevu linkinizi kendisi gönderiyor",
];

const CUSTOMER_STEPS = [
  {
    icon: Link2,
    title: "Linkinize tıklar",
    description:
      "Instagram biyografinizden, Google Haritalar'dan veya WhatsApp'tan. Uygulama indirmez, üye olmaz.",
  },
  {
    icon: MousePointerClick,
    title: "Hizmet ve saati seçer",
    description:
      "Sadece gerçekten boş olan saatleri görür. Dolu saatler otomatik kapanır, çakışma olmaz.",
  },
  {
    icon: BellRing,
    title: "WhatsApp'tan onay gelir",
    description:
      "Onay ve hatırlatma mesajı sizin numaranızdan otomatik gider. Siz hiçbir şey yapmazsınız.",
  },
];

const FEATURES = [
  {
    icon: Globe,
    title: "İşletmenize Özel Randevu Linki",
    description:
      "Instagram, Google Haritalar ve WhatsApp'ta paylaşın. Müşteriniz şifresiz, üyeliksiz randevu alır.",
    badge: null,
  },
  {
    icon: BellRing,
    title: "Otomatik WhatsApp Onay & Hatırlatma",
    description:
      "Gün, saat ve tek tıkla iptal linki müşteriye otomatik gider. Randevu yaklaşınca sistem kendisi hatırlatır.",
    badge: "VIP",
  },
  {
    icon: Bot,
    title: "WhatsApp Akıllı Otomatik Yanıt",
    description:
      "Müşteri “randevu”, “fiyat” veya “konum” yazınca randevu linkiniz beklemeden gönderilir.",
    badge: "VIP",
  },
  {
    icon: UserPlus,
    title: "Hızlı Randevu & Müşteri Defteri",
    description:
      "Telefonla arayanı saniyeler içinde takvime ekleyin. Tek harfle kayıtlı müşteriyi ve geçmişini bulun.",
    badge: null,
  },
  {
    icon: Users,
    title: "Çoklu Personel & Hizmet Yönetimi",
    description:
      "Her personelin saatini, izin gününü, hizmet süresini ve fiyatını ayrı ayrı yönetin.",
    badge: null,
  },
  {
    icon: Smartphone,
    title: "Cebinizde Yönetim Paneli",
    description:
      "Bilgisayar veya tablet gerekmez. Günlük takviminizi ve doluluğunuzu telefonunuzdan her yerden takip edin.",
    badge: null,
  },
];

const STANDARD_INCLUDED = [
  "İşletmenize özel online randevu sayfası",
  "Sınırsız randevu ve takvim yönetimi",
  "Çoklu personel, hizmet süresi ve çalışma saati",
  "Müşteri kayıt defteri ve hızlı arama",
  "Telefon ve bilgisayardan yönetim paneli",
  "Ücretsiz kurulum ve teknik destek",
];

const STANDARD_EXCLUDED = [
  "Otomatik WhatsApp onay ve hatırlatma",
  "WhatsApp akıllı otomatik yanıt",
];

const VIP_INCLUDED = [
  { text: "Standart Paketteki tüm özellikler", detail: null },
  {
    text: "Otomatik WhatsApp randevu onayı",
    detail: "Gün, saat ve tek tıkla iptal linkiyle",
  },
  {
    text: "Otomatik WhatsApp hatırlatma",
    detail: "Unutulan randevuları ve boş saatleri bitirir",
  },
  {
    text: "WhatsApp akıllı otomatik yanıt",
    detail: "Müşteri yazınca randevu linkinizi kendisi atar",
  },
  {
    text: "Kendi WhatsApp numaranızla çalışır",
    detail: "QR kodla 10 saniyede bağlanır, SMS ücreti yok",
  },
  { text: "Öncelikli destek ve birebir kurulum", detail: null },
];

const ONBOARDING_STEPS = [
  {
    number: "1",
    title: "WhatsApp'tan yazın",
    description:
      "Canlı demoyu inceleyin, sorularınızı sorun. İşletmenize uygun paketi birlikte seçelim.",
  },
  {
    number: "2",
    title: "Kurulumu biz yapalım",
    description:
      "Hizmetlerinizi, sürelerinizi ve personellerinizi iletin; aynı gün kurup teslim edelim.",
  },
  {
    number: "3",
    title: "Linki paylaşın, randevular aksın",
    description:
      "Linkinizi Instagram'a ve Google Haritalar'a ekleyin; takviminiz telefon trafiği olmadan dolsun.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Kurulum ne kadar sürer, teknik bilgi gerekir mi?",
    answer:
      "Hiçbir teknik bilgi gerekmez. Hizmet listenizi, çalışma saatlerinizi ve personellerinizi bize iletmeniz yeterli; kurulumu aynı gün biz yapıp kullanıma hazır teslim ediyoruz.",
  },
  {
    question: "Müşterilerimin uygulama indirmesi gerekir mi?",
    answer:
      "Hayır. Müşterileriniz uygulama indirmeden, şifre veya üyelikle uğraşmadan doğrudan telefon tarayıcısından 10 saniyede randevu alır.",
  },
  {
    question: "WhatsApp için yeni numara almam gerekir mi?",
    answer:
      "Hayır. Mevcut işletme WhatsApp numaranızı QR kod ile bağlıyoruz; onay ve hatırlatma mesajları kendi numaranızdan gider. SMS kontörü ödemezsiniz.",
  },
  {
    question: "Telefonla arayan müşterileri de ekleyebilir miyim?",
    answer:
      "Evet. Panelden saniyeler içinde manuel randevu ekleyebilirsiniz. Online ve telefonla gelen tüm randevular aynı takvimde, çakışmadan görünür.",
  },
  {
    question: "Hangi işletmeler kullanabilir?",
    answer:
      "Berber, kuaför, güzellik merkezi, klinik, dövme stüdyosu ve randevu ile çalışan tüm işletmelere uyarlanır.",
  },
  {
    question: "Taahhüt veya cayma bedeli var mı?",
    answer:
      "Hayır. Sözleşme, taahhüt veya cayma bedeli yoktur. Aylık ödersiniz, istediğiniz zaman ek ücret olmadan bırakabilirsiniz.",
  },
];

/* ------------------------------------------------------------------ */
/* KÜÇÜK YARDIMCI BİLEŞENLER                                           */
/* ------------------------------------------------------------------ */

function SectionHeading({
  eyebrow,
  title,
  description,
}: {
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-[13px] font-bold uppercase tracking-[0.16em] text-[#F2CF66]">
        {eyebrow}
      </p>
      <h2 className="mt-3 text-[28px] leading-[1.15] sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-white">
        {title}
      </h2>
      {description && (
        <p className="mt-4 text-[16px] sm:text-lg leading-relaxed text-zinc-300">
          {description}
        </p>
      )}
    </div>
  );
}

function PrimaryCtas({
  onOpenLiveDemo,
  centered = false,
}: {
  onOpenLiveDemo: () => void;
  centered?: boolean;
}) {
  return (
    <div
      className={`flex flex-col sm:flex-row items-stretch sm:items-center gap-3 ${
        centered ? "sm:justify-center" : ""
      }`}
    >
      <a
        href={GENERAL_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-[56px] items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] px-7 text-[16px] font-extrabold text-[#04210F] shadow-[0_10px_30px_-6px_rgba(37,211,102,0.55)] transition-all hover:bg-[#2EE673] active:scale-[0.98]"
      >
        <WhatsAppIcon className="h-5 w-5 shrink-0" />
        <span>WhatsApp&apos;tan Hemen Bilgi Al</span>
      </a>
      <button
        type="button"
        onClick={onOpenLiveDemo}
        className="inline-flex min-h-[56px] items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/[0.08] px-7 text-[16px] font-bold text-[#F7DD8A] transition-all hover:bg-[#D4AF37]/[0.16] active:scale-[0.98] cursor-pointer"
      >
        <span>Canlı Demoyu Dene</span>
        <ArrowRight className="h-5 w-5 shrink-0" />
      </button>
    </div>
  );
}

/* Hero'daki telefon maketi: müşterinin gördüğü randevu ekranı */
function PhoneMockup() {
  const slots = [
    { t: "10:00", s: "busy" },
    { t: "10:45", s: "free" },
    { t: "11:30", s: "busy" },
    { t: "13:00", s: "free" },
    { t: "14:30", s: "selected" },
    { t: "15:15", s: "free" },
    { t: "16:00", s: "busy" },
    { t: "16:45", s: "free" },
    { t: "17:30", s: "free" },
  ];
  const days = [
    { d: "Çar", n: "16" },
    { d: "Per", n: "17", active: true },
    { d: "Cum", n: "18" },
    { d: "Cmt", n: "19" },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[318px] sm:max-w-[340px]">
      {/* Arka ışık */}
      <div
        aria-hidden="true"
        className="absolute inset-x-6 top-10 bottom-10 rounded-[48px] bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.28),transparent_70%)]"
      />

      {/* Cihaz çerçevesi */}
      <div className="relative rounded-[44px] border border-white/15 bg-[#151517] p-2.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
        <div className="relative overflow-hidden rounded-[36px] bg-[#0B0B0C]">
          {/* Çentik */}
          <div className="absolute left-1/2 top-2 z-10 h-[22px] w-[92px] -translate-x-1/2 rounded-full bg-black" />

          <div className="px-4 pb-5 pt-10">
            {/* Dükkan başlığı */}
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5D27A] to-[#B8912A] text-sm font-black text-[#1A1405]">
                SN
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-bold text-white">
                  Studio Nova Berber
                </p>
                <p className="flex items-center gap-1 text-[12px] font-medium text-[#4ADE80]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#4ADE80]" />
                  Şu an randevu alınabilir
                </p>
              </div>
            </div>

            {/* Hizmet */}
            <div className="mt-4 rounded-2xl border border-[#D4AF37]/50 bg-[#D4AF37]/[0.08] px-3.5 py-3">
              <div className="flex items-center justify-between">
                <p className="text-[14px] font-bold text-white">Saç + Sakal</p>
                <p className="text-[14px] font-extrabold text-[#F7DD8A]">
                  350 ₺
                </p>
              </div>
              <p className="mt-0.5 text-[12px] text-zinc-400">
                45 dk • Uzman: Emre
              </p>
            </div>

            {/* Gün seçimi */}
            <div className="mt-3 grid grid-cols-4 gap-2">
              {days.map((day) => (
                <div
                  key={day.n}
                  className={`rounded-xl py-2 text-center ${
                    day.active
                      ? "bg-white text-[#0B0B0C]"
                      : "border border-white/10 bg-white/[0.04] text-zinc-300"
                  }`}
                >
                  <p className="text-[11px] font-semibold">{day.d}</p>
                  <p className="text-[15px] font-extrabold leading-tight">
                    {day.n}
                  </p>
                </div>
              ))}
            </div>

            {/* Saatler */}
            <p className="mt-4 text-[12px] font-semibold text-zinc-400">
              Boş saatler
            </p>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {slots.map((slot) => (
                <div
                  key={slot.t}
                  className={`rounded-xl py-2 text-center text-[13px] font-bold ${
                    slot.s === "selected"
                      ? "bg-gradient-to-r from-[#F5D27A] to-[#D4AF37] text-[#1A1405] shadow-[0_6px_18px_-4px_rgba(212,175,55,0.6)]"
                      : slot.s === "busy"
                      ? "bg-white/[0.03] text-zinc-600 line-through"
                      : "border border-white/15 bg-white/[0.06] text-white"
                  }`}
                >
                  {slot.t}
                </div>
              ))}
            </div>

            {/* Onay butonu */}
            <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-[#25D366] py-3 text-[14px] font-extrabold text-[#04210F]">
              <CalendarCheck2 className="h-4 w-4" />
              Perşembe 14:30 — Onayla
            </div>
          </div>
        </div>
      </div>

      {/* Uçan WhatsApp bildirimi */}
      <div className="vip-pop-in absolute -left-2 sm:-left-10 -bottom-16 w-[250px] rounded-2xl border border-white/15 bg-[#1C1C1F] p-3 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]">
        <div className="flex items-start gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-[#04210F]">
            <WhatsAppIcon className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12px] font-bold text-white">
                Studio Nova Berber
              </p>
              <p className="text-[10px] text-zinc-500">şimdi</p>
            </div>
            <p className="mt-0.5 text-[12px] leading-snug text-zinc-300">
              Merhaba Burak Bey, <b className="text-white">Perşembe 14:30</b>{" "}
              randevunuz onaylandı ✅
            </p>
          </div>
        </div>
      </div>

      {/* Sağ üst rozet */}
      <div className="vip-pop-in-late absolute -right-2 sm:-right-8 top-16 rounded-2xl border border-white/15 bg-[#1C1C1F] px-3 py-2 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
          Bugün
        </p>
        <p className="text-[15px] font-extrabold text-white">
          +7 <span className="text-[12px] font-bold text-[#4ADE80]">randevu</span>
        </p>
      </div>
    </div>
  );
}

/* Kayıp hesaplayıcı: gelmeyen müşterinin maliyetini somut gösterir */
function LossCalculator({ onOpenLiveDemo }: { onOpenLiveDemo: () => void }) {
  const [noShowPerWeek, setNoShowPerWeek] = useState(3);
  const [avgPrice, setAvgPrice] = useState(300);

  const monthlyLoss = noShowPerWeek * avgPrice * 4;
  const breakEven = Math.max(1, Math.ceil(VIP_MONTHLY_PRICE / avgPrice));
  const fmt = (n: number) => n.toLocaleString("tr-TR");

  return (
    <div className="mx-auto max-w-4xl overflow-hidden rounded-[28px] border border-white/10 bg-[#121214]">
      <div className="grid grid-cols-1 lg:grid-cols-2">
        {/* Girdi */}
        <div className="p-6 sm:p-9">
          <div className="flex items-center gap-2 text-[#F2CF66]">
            <Calculator className="h-5 w-5" />
            <p className="text-[13px] font-bold uppercase tracking-[0.14em]">
              Kendiniz hesaplayın
            </p>
          </div>

          <label className="mt-6 block">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold text-zinc-200">
                Haftada gelmeyen / unutan müşteri
              </span>
              <span className="text-[22px] font-extrabold text-white">
                {noShowPerWeek}
              </span>
            </div>
            <input
              type="range"
              min={1}
              max={15}
              value={noShowPerWeek}
              onChange={(e) => setNoShowPerWeek(Number(e.target.value))}
              className="vip-range mt-3 w-full"
              style={{ background: `linear-gradient(to right, #D4AF37 ${((noShowPerWeek - 1) / 14) * 100}%, rgba(255,255,255,0.12) 0)` }}
              aria-label="Haftada gelmeyen müşteri sayısı"
            />
          </label>

          <label className="mt-7 block">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-[15px] font-semibold text-zinc-200">
                Ortalama işlem ücretiniz
              </span>
              <span className="text-[22px] font-extrabold text-white">
                {fmt(avgPrice)} ₺
              </span>
            </div>
            <input
              type="range"
              min={100}
              max={1500}
              step={50}
              value={avgPrice}
              onChange={(e) => setAvgPrice(Number(e.target.value))}
              className="vip-range mt-3 w-full"
              style={{ background: `linear-gradient(to right, #D4AF37 ${((avgPrice - 100) / 1400) * 100}%, rgba(255,255,255,0.12) 0)` }}
              aria-label="Ortalama işlem ücreti"
            />
          </label>
        </div>

        {/* Sonuç */}
        <div className="flex flex-col justify-center border-t border-white/10 bg-gradient-to-br from-[#1A1612] to-[#121214] p-6 sm:p-9 lg:border-l lg:border-t-0">
          <p className="text-[15px] font-semibold text-zinc-300">
            Boş geçen saatlerin size aylık maliyeti
          </p>
          <p className="mt-2 text-[44px] sm:text-[52px] font-black leading-none tracking-tight text-[#FF6B6B]">
            {fmt(monthlyLoss)} ₺
          </p>

          <div className="mt-6 rounded-2xl border border-[#25D366]/35 bg-[#25D366]/[0.08] p-4">
            <p className="text-[15px] leading-relaxed text-zinc-200">
              VIP paket ayda{" "}
              <b className="text-white">{fmt(VIP_MONTHLY_PRICE)} ₺</b>. Ayda
              sadece{" "}
              <b className="text-[#4ADE80]">
                {breakEven} müşteriyi
              </b>{" "}
              hatırlatmayla kurtarmanız, sistemin parasını çıkarır.
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenLiveDemo}
            className="mt-5 inline-flex items-center gap-1.5 self-start text-[15px] font-bold text-[#F7DD8A] hover:text-white cursor-pointer"
          >
            Nasıl çalıştığını demoda görün
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* ANA SAYFA                                                           */
/* ------------------------------------------------------------------ */

export default function VipLandingPage({
  onOpenLiveDemo,
}: VipLandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="relative min-h-screen bg-[#0A0A0B] text-white antialiased selection:bg-[#D4AF37] selection:text-black overflow-x-clip">
      {/* Sade, net arka plan ışığı + akışkan altın ipek dalgalar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="absolute inset-x-0 top-0 h-[900px] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(212,175,55,0.16),transparent_70%)]" />

        {/* Üst-Orta İnce Akan Altın İpek Dalgalar */}
        <div className="absolute top-[10%] left-0 w-[200%] opacity-45 sm:opacity-65 animate-silk-wave-1">
          <svg
            viewBox="0 0 2400 220"
            fill="none"
            preserveAspectRatio="none"
            className="h-[180px] sm:h-[220px] w-full"
          >
            <defs>
              <linearGradient id="goldWave1" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.06" />
                <stop offset="25%" stopColor="#F3E8DC" stopOpacity="0.28" />
                <stop offset="50%" stopColor="#D4AF37" stopOpacity="0.35" />
                <stop offset="75%" stopColor="#F3E8DC" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.06" />
              </linearGradient>
            </defs>
            <path
              d="M0 110 Q 300 40, 600 110 T 1200 110 Q 1500 40, 1800 110 T 2400 110"
              stroke="url(#goldWave1)"
              strokeWidth="1.25"
            />
            <path
              d="M0 135 Q 300 72, 600 135 T 1200 135 Q 1500 72, 1800 135 T 2400 135"
              stroke="url(#goldWave1)"
              strokeWidth="0.75"
              strokeOpacity="0.55"
            />
          </svg>
        </div>

        {/* Orta Bölüm Ters Yönlü İnce Şampanya Dalga */}
        <div className="absolute top-[46%] left-0 w-[200%] opacity-45 animate-silk-wave-2">
          <svg
            viewBox="0 0 2400 220"
            fill="none"
            preserveAspectRatio="none"
            className="h-[160px] sm:h-[200px] w-full"
          >
            <defs>
              <linearGradient id="goldWave2" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#EAB308" stopOpacity="0.05" />
                <stop offset="30%" stopColor="#D4AF37" stopOpacity="0.26" />
                <stop offset="65%" stopColor="#F3E8DC" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#EAB308" stopOpacity="0.05" />
              </linearGradient>
            </defs>
            <path
              d="M0 110 Q 300 175, 600 110 T 1200 110 Q 1500 175, 1800 110 T 2400 110"
              stroke="url(#goldWave2)"
              strokeWidth="1.1"
            />
            <path
              d="M0 90 Q 300 150, 600 90 T 1200 90 Q 1500 150, 1800 90 T 2400 90"
              stroke="url(#goldWave2)"
              strokeWidth="0.7"
              strokeOpacity="0.5"
            />
          </svg>
        </div>

        {/* Alt Bölüm İnce Dalga */}
        <div className="absolute bottom-[6%] left-0 w-[200%] opacity-40 animate-silk-wave-3">
          <svg
            viewBox="0 0 2400 200"
            fill="none"
            preserveAspectRatio="none"
            className="h-[140px] sm:h-[180px] w-full"
          >
            <defs>
              <linearGradient id="goldWave3" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#D4AF37" stopOpacity="0.04" />
                <stop offset="50%" stopColor="#D4AF37" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#D4AF37" stopOpacity="0.04" />
              </linearGradient>
            </defs>
            <path
              d="M0 100 Q 300 45, 600 100 T 1200 100 Q 1500 45, 1800 100 T 2400 100"
              stroke="url(#goldWave3)"
              strokeWidth="1"
            />
          </svg>
        </div>
      </div>

      <div className="relative z-10 flex min-h-screen flex-col">
        {/* ============================================================= */}
        {/* ÜST MENÜ                                                      */}
        {/* ============================================================= */}
        <header className="fixed top-0 inset-x-0 z-50 border-b border-white/10 bg-[#0A0A0B]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
          <div className="mx-auto flex h-[60px] sm:h-[68px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <a
              href="#"
              className="flex items-center gap-2.5 min-w-0 focus:outline-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png?v=2"
                alt="VIP Randevu Sistemi"
                className="h-9 w-9 shrink-0 rounded-xl border border-[#D4AF37]/50 object-cover"
              />
              <span className="truncate text-[16px] sm:text-[17px] font-extrabold tracking-tight text-white">
                VIP Randevu
                <span className="text-[#F2CF66]"> Sistemi</span>
              </span>
            </a>

            <nav
              aria-label="Ana Menü"
              className="hidden lg:flex items-center gap-8"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-[15px] font-semibold text-zinc-300 transition-colors hover:text-white"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenLiveDemo}
                className="hidden sm:inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-4 py-2.5 text-[14px] font-bold text-white transition-colors hover:border-[#D4AF37]/60 cursor-pointer"
              >
                Canlı Demo
              </button>
              <a
                href={GENERAL_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-[14px] font-extrabold text-[#04210F] transition-colors hover:bg-[#2EE673]"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                <span>Bilgi Al</span>
              </a>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? "Menüyü Kapat" : "Menüyü Aç"}
                aria-expanded={mobileMenuOpen}
                className="inline-flex lg:hidden h-11 w-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] text-white cursor-pointer"
              >
                {mobileMenuOpen ? (
                  <X className="h-5 w-5" />
                ) : (
                  <Menu className="h-5 w-5" />
                )}
              </button>
            </div>
          </div>

          {mobileMenuOpen && (
            <div className="border-t border-white/10 bg-[#0A0A0B] px-4 pb-5 pt-3 lg:hidden">
              <nav className="flex flex-col">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-3.5 text-[17px] font-semibold text-zinc-200 active:bg-white/5"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenLiveDemo();
                }}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/[0.08] py-4 text-[16px] font-bold text-[#F7DD8A] cursor-pointer"
              >
                Canlı Demoyu Dene
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          )}
        </header>

        <main className="flex-1 pt-[60px] sm:pt-[68px]">
          {/* ============================================================= */}
          {/* HERO                                                          */}
          {/* ============================================================= */}
          <section className="relative pt-9 pb-20 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-center gap-14 lg:grid-cols-12 lg:gap-10">
                <div className="lg:col-span-7">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3.5 py-1.5 text-[13px] font-bold text-[#F7DD8A]">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    Randevu + WhatsApp Otomasyonu
                  </div>

                  <h1 className="mt-5 text-[38px] leading-[1.06] sm:text-[56px] lg:text-[64px] font-black tracking-[-0.03em] text-white">
                    Telefon çalmadan{" "}
                    <span className="bg-gradient-to-r from-[#FBE29A] via-[#F2CF66] to-[#D4AF37] bg-clip-text text-transparent">
                      randevularınız dolsun.
                    </span>
                  </h1>

                  <p className="mt-5 max-w-xl text-[17px] sm:text-[19px] leading-[1.6] text-zinc-300">
                    Müşteriniz size özel linkten{" "}
                    <b className="font-bold text-white">10 saniyede</b> randevu
                    alır. Onay ve hatırlatma mesajlarını{" "}
                    <b className="font-bold text-white">WhatsApp&apos;tan</b>{" "}
                    sistem gönderir. Siz sadece işinize bakarsınız.
                  </p>

                  <div className="mt-8">
                    <PrimaryCtas onOpenLiveDemo={onOpenLiveDemo} />
                  </div>

                  <ul className="mt-7 grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-x-6">
                    {[
                      "Aynı gün ücretsiz kurulum",
                      "Taahhüt yok, istediğin an bırak",
                      "Uygulama indirmek gerekmez",
                    ].map((t) => (
                      <li
                        key={t}
                        className="flex items-center gap-2.5 text-[15px] font-medium text-zinc-200"
                      >
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#25D366]/20 text-[#4ADE80]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        {t}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="lg:col-span-5 pb-14">
                  <PhoneMockup />
                </div>
              </div>
            </div>
          </section>

          {/* Sektör şeridi */}
          <section className="border-y border-white/10 bg-white/[0.02] py-5">
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <p className="text-center text-[13px] font-semibold text-zinc-400">
                Randevuyla çalışan her işletmeye uygun
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {SECTORS.map((s) => (
                  <span
                    key={s}
                    className="rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[14px] font-semibold text-zinc-200"
                  >
                    {s}
                  </span>
                ))}
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* ÖNCE / SONRA                                                  */}
          {/* ============================================================= */}
          <section className="py-16 sm:py-24">
            <div className="mx-auto max-w-6xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Tanıdık geldi mi?"
                title={
                  <>
                    Defter ve telefonla geçen günler{" "}
                    <span className="text-[#F2CF66]">bitsin.</span>
                  </>
                }
              />

              <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6">
                <div className="rounded-[24px] border border-[#FF6B6B]/25 bg-[#FF6B6B]/[0.05] p-6 sm:p-8">
                  <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#FF8A8A]">
                    Şu an
                  </p>
                  <ul className="mt-5 space-y-4">
                    {PAIN_POINTS.map((p) => (
                      <li key={p} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#FF6B6B]/15 text-[#FF8A8A]">
                          <X className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span className="text-[16px] leading-relaxed text-zinc-200">
                          {p}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-[24px] border border-[#25D366]/30 bg-[#25D366]/[0.06] p-6 sm:p-8">
                  <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-[#4ADE80]">
                    VIP Randevu ile
                  </p>
                  <ul className="mt-5 space-y-4">
                    {SOLUTIONS.map((p) => (
                      <li key={p} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#25D366]/20 text-[#4ADE80]">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span className="text-[16px] leading-relaxed text-white">
                          {p}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* KAYIP HESAPLAYICI                                             */}
          {/* ============================================================= */}
          <section className="border-t border-white/10 py-16 sm:py-24">
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Rakamlarla"
                title="Gelmeyen her müşteri, cebinizden çıkan para."
                description="Kaydırıcıları kendi işletmenize göre ayarlayın, boş geçen saatlerin size neye mal olduğunu görün."
              />
              <div className="mt-10">
                <LossCalculator onOpenLiveDemo={onOpenLiveDemo} />
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* NASIL ÇALIŞIR (MÜŞTERİ GÖZÜNDEN)                              */}
          {/* ============================================================= */}
          <section
            id="nasil-calisir"
            className="scroll-mt-20 border-t border-white/10 bg-white/[0.02] py-16 sm:py-24"
          >
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Nasıl çalışır?"
                title="Müşteriniz için sadece 3 dokunuş."
                description="Siz bir kere kurarsınız, gerisini sistem halleder."
              />

              <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
                {CUSTOMER_STEPS.map((step, i) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="relative rounded-[24px] border border-white/10 bg-[#121214] p-6 sm:p-7"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F5D27A] to-[#B8912A] text-[#1A1405]">
                          <Icon className="h-6 w-6" />
                        </span>
                        <span className="text-[13px] font-bold text-zinc-500">
                          ADIM {i + 1}
                        </span>
                      </div>
                      <h3 className="mt-5 text-[20px] font-extrabold text-white">
                        {step.title}
                      </h3>
                      <p className="mt-2 text-[16px] leading-relaxed text-zinc-300">
                        {step.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* WHATSAPP OTOMASYONU                                           */}
          {/* ============================================================= */}
          <section
            id="whatsapp-otomasyon"
            className="scroll-mt-20 border-t border-white/10 py-16 sm:py-24"
          >
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-14">
                <div>
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#25D366]/40 bg-[#25D366]/10 px-3.5 py-1.5 text-[13px] font-bold text-[#4ADE80]">
                    <WhatsAppIcon className="h-4 w-4" />
                    WhatsApp Asistanı
                  </div>
                  <h2 className="mt-4 text-[28px] leading-[1.15] sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-white">
                    Siz makas sallarken,{" "}
                    <span className="text-[#4ADE80]">
                      WhatsApp&apos;ı asistanınız cevaplasın.
                    </span>
                  </h2>
                  <p className="mt-4 text-[16px] sm:text-lg leading-relaxed text-zinc-300">
                    Yeni hat yok, SMS kontörü yok. Mevcut işletme numaranızı QR
                    kodla 10 saniyede bağlayın; onay, hatırlatma ve otomatik
                    yanıtlar kendi numaranızdan gitsin.
                  </p>

                  <ul className="mt-7 space-y-5">
                    {[
                      {
                        icon: Zap,
                        title: "Anında onay + tek tıkla iptal linki",
                        desc: "Randevu alındığı saniye gün, saat ve iptal linki müşteriye gider.",
                      },
                      {
                        icon: Clock,
                        title: "Randevudan önce otomatik hatırlatma",
                        desc: "Unutan müşteri azalır; iptal olursa saat anında yeniden açılır.",
                      },
                      {
                        icon: Bot,
                        title: "“Randevu, fiyat, konum” yazana otomatik cevap",
                        desc: "Gece 2'de bile müşteri randevu linkinizi saniyesinde alır.",
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <li key={item.title} className="flex items-start gap-4">
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#25D366]/35 bg-[#25D366]/10 text-[#4ADE80]">
                            <Icon className="h-5 w-5" />
                          </span>
                          <div>
                            <p className="text-[17px] font-bold text-white">
                              {item.title}
                            </p>
                            <p className="mt-1 text-[15px] leading-relaxed text-zinc-300">
                              {item.desc}
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>

                {/* Sohbet önizlemesi */}
                <div className="mx-auto w-full max-w-md">
                  <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#0B141A] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]">
                    <div className="flex items-center gap-3 bg-[#1F2C34] px-4 py-3.5">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#F5D27A] to-[#B8912A] text-[13px] font-black text-[#1A1405]">
                        SN
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[15px] font-bold text-white">
                          Studio Nova Berber
                        </p>
                        <p className="text-[12px] text-[#8FA3AE]">çevrimiçi</p>
                      </div>
                      <QrCode className="h-5 w-5 text-[#8FA3AE]" />
                    </div>

                    <div className="space-y-3 px-3.5 py-5">
                      <div className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-tr-md bg-[#005C4B] px-3.5 py-2.5 text-[15px] leading-snug text-white">
                          Selam, yarın yer var mı? Fiyat ne kadar?
                          <span className="mt-1 block text-right text-[11px] text-white/60">
                            02:14
                          </span>
                        </div>
                      </div>

                      <div className="flex justify-start">
                        <div className="max-w-[90%] rounded-2xl rounded-tl-md bg-[#1F2C34] px-3.5 py-2.5 text-[15px] leading-snug text-white">
                          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4ADE80]">
                            <Bot className="h-3.5 w-3.5" />
                            Otomatik yanıt
                          </span>
                          Merhaba! 👋 Boş saatlerimizi, fiyatlarımızı ve
                          konumumuzu buradan görüp 10 saniyede randevu
                          alabilirsiniz:
                          <span className="mt-1.5 block font-semibold text-[#53BDEB] underline">
                            viprandevusistemi.com.tr/s/studionova
                          </span>
                          <span className="mt-1 block text-right text-[11px] text-white/50">
                            02:14
                          </span>
                        </div>
                      </div>

                      <div className="flex justify-start">
                        <div className="max-w-[90%] rounded-2xl rounded-tl-md bg-[#1F2C34] px-3.5 py-2.5 text-[15px] leading-snug text-white">
                          <span className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#4ADE80]">
                            <CalendarCheck2 className="h-3.5 w-3.5" />
                            Randevu onayı
                          </span>
                          Randevunuz oluşturuldu ✅
                          <br />
                          <b>Perşembe, 14:30</b> • Saç + Sakal
                          <br />
                          <span className="text-white/70">
                            Gelemezseniz tek tıkla iptal edin.
                          </span>
                          <span className="mt-1 block text-right text-[11px] text-white/50">
                            02:15
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* ÖZELLİKLER                                                    */}
          {/* ============================================================= */}
          <section
            id="ozellikler"
            className="scroll-mt-20 border-t border-white/10 bg-white/[0.02] py-16 sm:py-24"
          >
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Özellikler"
                title="İhtiyacınız olan her şey, tek panelde."
                description="Karmaşık menüler yok. Randevuyla çalışan işletmenin günlük akışına göre sadeleştirildi."
              />

              <div className="mt-10 grid grid-cols-1 gap-3.5 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map((feat) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={feat.title}
                      className="flex gap-4 rounded-[22px] border border-white/10 bg-[#121214] p-5 sm:p-6 transition-colors hover:border-[#D4AF37]/50"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 text-[#F2CF66]">
                        <Icon className="h-6 w-6" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[17px] font-bold leading-snug text-white">
                            {feat.title}
                          </h3>
                          {feat.badge && (
                            <span className="rounded-full bg-[#25D366]/15 px-2 py-0.5 text-[11px] font-extrabold text-[#4ADE80]">
                              {feat.badge}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-300">
                          {feat.description}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* GERÇEK MÜŞTERİ YORUMLARI (yalnızca liste doluysa görünür)      */}
          {/* ============================================================= */}
          {TESTIMONIALS.length > 0 && (
            <section className="border-t border-white/10 py-16 sm:py-24">
              <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
                <SectionHeading
                  eyebrow="Kullananlar anlatıyor"
                  title="İşletme sahipleri ne diyor?"
                />
                <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {TESTIMONIALS.map((t) => (
                    <figure
                      key={t.name}
                      className="rounded-[22px] border border-white/10 bg-[#121214] p-6"
                    >
                      <blockquote className="text-[16px] leading-relaxed text-zinc-200">
                        “{t.text}”
                      </blockquote>
                      <figcaption className="mt-4">
                        <p className="text-[15px] font-bold text-white">
                          {t.name}
                        </p>
                        <p className="text-[13px] text-zinc-400">
                          {t.business}
                        </p>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* ============================================================= */}
          {/* FİYATLANDIRMA                                                 */}
          {/* ============================================================= */}
          <section
            id="fiyatlandirma"
            className="scroll-mt-20 border-t border-white/10 py-16 sm:py-24"
          >
            <div className="mx-auto max-w-5xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Şeffaf fiyat"
                title="Günde 25 ₺&apos;ye bütün ay düzen."
                description="Kurulum ücretsiz. Gizli ücret, SMS sürprizi veya taahhüt yok."
              />

              <div className="mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
                {/* VIP */}
                <div className="relative order-1 lg:order-2 flex flex-col rounded-[28px] border-2 border-[#D4AF37] bg-gradient-to-b from-[#1C1810] to-[#121214] p-6 sm:p-8 shadow-[0_0_60px_-15px_rgba(212,175,55,0.45)]">
                  <div className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#F5D27A] to-[#D4AF37] px-4 py-1.5 text-[12px] font-black uppercase tracking-wide text-[#1A1405]">
                    En çok tercih edilen
                  </div>

                  <div className="pt-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[22px] font-extrabold text-white">
                        VIP Otomasyon
                      </h3>
                      <BadgeCheck className="h-6 w-6 text-[#F2CF66]" />
                    </div>
                    <p className="mt-1 text-[15px] text-zinc-300">
                      WhatsApp otomasyonuyla sıfır uğraş, maksimum doluluk
                    </p>

                    <div className="mt-6 border-b border-white/10 pb-6">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="text-[20px] font-bold text-zinc-500 line-through decoration-[#FF6B6B] decoration-2">
                          1.000 ₺
                        </span>
                        <span className="text-[52px] font-black leading-none tracking-tight text-white">
                          750 ₺
                        </span>
                        <span className="text-[16px] font-semibold text-zinc-400">
                          / ay
                        </span>
                      </div>
                      <p className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#25D366]/10 px-2.5 py-1 text-[14px] font-bold text-[#4ADE80]">
                        <Wallet className="h-4 w-4" />
                        Günde sadece 25 ₺ • Lansman fiyatı
                      </p>
                    </div>
                  </div>

                  <ul className="mt-6 flex-1 space-y-4">
                    {VIP_INCLUDED.map((item) => (
                      <li key={item.text} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#25D366] text-[#04210F]">
                          <Check className="h-3.5 w-3.5 stroke-[3.5]" />
                        </span>
                        <div>
                          <span className="text-[16px] font-semibold text-white">
                            {item.text}
                          </span>
                          {item.detail && (
                            <span className="mt-0.5 block text-[14px] text-zinc-400">
                              {item.detail}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>

                  <a
                    href={VIP_PACKAGE_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-8 flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#25D366] text-[17px] font-extrabold text-[#04210F] shadow-[0_10px_30px_-6px_rgba(37,211,102,0.55)] transition-colors hover:bg-[#2EE673]"
                  >
                    <WhatsAppIcon className="h-5 w-5 shrink-0" />
                    VIP Paketle Başla
                  </a>
                  <p className="mt-3 text-center text-[14px] text-zinc-400">
                    Kurulum ücretsiz • Taahhüt yok • Aynı gün aktif
                  </p>
                </div>

                {/* STANDART */}
                <div className="order-2 lg:order-1 flex flex-col rounded-[28px] border border-white/10 bg-[#121214] p-6 sm:p-8">
                  <h3 className="text-[22px] font-extrabold text-white">
                    Standart
                  </h3>
                  <p className="mt-1 text-[15px] text-zinc-300">
                    WhatsApp otomasyonu olmadan online randevu sistemi
                  </p>

                  <div className="mt-6 border-b border-white/10 pb-6">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[52px] font-black leading-none tracking-tight text-white">
                        400 ₺
                      </span>
                      <span className="text-[16px] font-semibold text-zinc-400">
                        / ay
                      </span>
                    </div>
                    <p className="mt-2 text-[14px] font-semibold text-zinc-400">
                      Günde yaklaşık 13 ₺
                    </p>
                  </div>

                  <ul className="mt-6 flex-1 space-y-4">
                    {STANDARD_INCLUDED.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-white">
                          <Check className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span className="text-[16px] text-zinc-100">
                          {item}
                        </span>
                      </li>
                    ))}
                    {STANDARD_EXCLUDED.map((item) => (
                      <li key={item} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-zinc-500">
                          <X className="h-3.5 w-3.5 stroke-[3]" />
                        </span>
                        <span className="text-[16px] text-zinc-500 line-through">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <a
                    href={STANDARD_PACKAGE_WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-8 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl border border-white/20 bg-white/[0.04] text-[16px] font-bold text-white transition-colors hover:border-[#25D366] hover:bg-[#25D366] hover:text-[#04210F]"
                  >
                    <WhatsAppIcon className="h-5 w-5 shrink-0" />
                    Standart Paket İçin Yaz
                  </a>
                </div>
              </div>

              <div className="mt-8 flex items-start sm:items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-5 py-4 text-left sm:text-center">
                <ShieldCheck className="h-6 w-6 shrink-0 text-[#F2CF66]" />
                <p className="text-[15px] leading-relaxed text-zinc-200">
                  <b className="text-white">Risk yok:</b> Sözleşme, taahhüt veya
                  cayma bedeli yoktur. Memnun kalmazsanız istediğiniz ay
                  bırakırsınız.
                </p>
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* KURULUM ADIMLARI                                              */}
          {/* ============================================================= */}
          <section className="border-t border-white/10 bg-white/[0.02] py-16 sm:py-24">
            <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Hızlı başlangıç"
                title="Bugün yazın, bugün kullanın."
                description="Teknik işlerle siz uğraşmazsınız. Her şeyi biz kurup teslim ediyoruz."
              />

              <ol className="mx-auto mt-10 grid max-w-5xl grid-cols-1 gap-4 md:grid-cols-3 md:gap-6">
                {ONBOARDING_STEPS.map((step) => (
                  <li
                    key={step.number}
                    className="flex gap-4 rounded-[22px] border border-white/10 bg-[#121214] p-5 sm:p-6 md:flex-col"
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-[#D4AF37] text-[18px] font-black text-[#F2CF66]">
                      {step.number}
                    </span>
                    <div>
                      <h3 className="text-[18px] font-extrabold text-white">
                        {step.title}
                      </h3>
                      <p className="mt-1.5 text-[15px] leading-relaxed text-zinc-300">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* ============================================================= */}
          {/* SSS                                                           */}
          {/* ============================================================= */}
          <section
            id="sss"
            className="scroll-mt-20 border-t border-white/10 py-16 sm:py-24"
          >
            <div className="mx-auto max-w-3xl px-5 sm:px-6 lg:px-8">
              <SectionHeading
                eyebrow="Merak edilenler"
                title="Sıkça sorulan sorular"
              />

              <div className="mt-10 space-y-3">
                {FAQ_ITEMS.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={faq.question}
                      className={`rounded-2xl border transition-colors ${
                        isOpen
                          ? "border-[#D4AF37]/60 bg-[#16151A]"
                          : "border-white/10 bg-[#121214]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full min-h-[60px] items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer"
                      >
                        <span className="text-[16px] sm:text-[17px] font-bold text-white">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-[#F2CF66] transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-5 text-[16px] leading-relaxed text-zinc-300">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ============================================================= */}
          {/* SON ÇAĞRI                                                     */}
          {/* ============================================================= */}
          <section className="border-t border-white/10 py-16 sm:py-24">
            <div className="mx-auto max-w-5xl px-5 sm:px-6 lg:px-8">
              <div className="relative overflow-hidden rounded-[32px] border border-[#D4AF37]/40 bg-[radial-gradient(ellipse_at_top,rgba(212,175,55,0.22),transparent_65%),linear-gradient(to_bottom,#17150F,#111113)] px-6 py-12 sm:p-14 text-center">
                <h2 className="mx-auto max-w-2xl text-[30px] leading-[1.12] sm:text-[44px] font-black tracking-tight text-white">
                  Yarının randevuları bu gece,{" "}
                  <span className="text-[#F2CF66]">siz uyurken</span> dolsun.
                </h2>
                <p className="mx-auto mt-4 max-w-xl text-[16px] sm:text-lg leading-relaxed text-zinc-300">
                  WhatsApp&apos;tan yazın, sorularınızı yanıtlayalım ve aynı gün
                  işletmenize özel kurulumu yapalım.
                </p>
                <div className="mt-8">
                  <PrimaryCtas onOpenLiveDemo={onOpenLiveDemo} centered />
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* ============================================================= */}
        {/* FOOTER                                                        */}
        {/* ============================================================= */}
        <footer className="border-t border-white/10 bg-[#0A0A0B] pt-10 pb-32 sm:pb-12">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-5 sm:flex-row sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png?v=2"
                alt="VIP Randevu Sistemi"
                className="h-9 w-9 rounded-xl border border-[#D4AF37]/50 object-cover"
              />
              <span className="text-[16px] font-extrabold text-white">
                VIP Randevu <span className="text-[#F2CF66]">Sistemi</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-[15px] font-semibold text-zinc-300">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-white"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={onOpenLiveDemo}
                className="text-[#F2CF66] transition-colors hover:text-white cursor-pointer"
              >
                Canlı Demo
              </button>
            </div>

            <p className="text-[13px] text-zinc-500">
              © {new Date().getFullYear()} VIP Randevu Sistemi
            </p>
          </div>
        </footer>

        {/* ============================================================= */}
        {/* MOBİL SABİT ALT ÇUBUK                                         */}
        {/* ============================================================= */}
        <div
          className="fixed inset-x-0 bottom-0 z-50 border-t border-white/10 bg-[#0A0A0B]/95 px-3 pt-3 backdrop-blur-md sm:hidden"
          style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
        >
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLiveDemo}
              className="flex-1 min-h-[52px] rounded-2xl border border-[#D4AF37]/60 bg-[#D4AF37]/[0.08] text-[15px] font-bold text-[#F7DD8A] active:scale-[0.98] cursor-pointer"
            >
              Canlı Demo
            </button>
            <a
              href={GENERAL_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-[1.5] inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-[#25D366] text-[15px] font-extrabold text-[#04210F] active:scale-[0.98]"
            >
              <WhatsAppIcon className="h-5 w-5 shrink-0" />
              WhatsApp&apos;tan Yaz
            </a>
          </div>
        </div>

        {/* Masaüstü yüzen WhatsApp butonu */}
        <a
          href={GENERAL_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp'tan Bilgi Al"
          className="hidden sm:inline-flex fixed bottom-6 right-6 z-50 items-center gap-2.5 rounded-full bg-[#25D366] px-5 py-3.5 text-[15px] font-extrabold text-[#04210F] shadow-[0_10px_30px_-4px_rgba(37,211,102,0.55)] transition-all hover:bg-[#2EE673] active:scale-95"
        >
          <WhatsAppIcon className="h-5 w-5 shrink-0" />
          WhatsApp&apos;tan Yaz
        </a>
      </div>
    </div>
  );
}
