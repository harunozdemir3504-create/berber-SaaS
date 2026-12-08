"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  BellRing,
  Bot,
  Building2,
  CalendarCheck2,
  CalendarX2,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Globe,
  Menu,
  NotebookPen,
  PhoneOff,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  X,
} from "lucide-react";

import type { TenantShop } from "@/data/mockData";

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

interface VipLandingPageProps {
  onOpenLiveDemo: () => void;
  demoShopName?: string;
  shops?: TenantShop[];
  onOpenShop?: (slug: string) => void;
}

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
  { href: "#ozellikler", label: "Özellikler" },
  { href: "#whatsapp-otomasyon", label: "WhatsApp Otomasyonu" },
  { href: "#fiyatlandirma", label: "Fiyatlandırma" },
  { href: "#sss", label: "SSS" },
];

const VALUE_CARDS = [
  {
    icon: PhoneOff,
    title: "Telefon & Mesaj Trafiğine Son",
    description:
      "Müşterileriniz müsait saatleri 7/24 görüp kendi randevusunu oluşturur, işiniz bölünmez. Çalışma saatleri dışında bile yeni randevular otomatik olarak takviminize işlenir.",
  },
  {
    icon: CalendarX2,
    title: "Unutulan Randevulara Son",
    description:
      "Otomatik WhatsApp onay ve hatırlatma mesajlarıyla gelmeyen müşteri (no-show) oranınız düşer. Müşteri gelemeyecekse tek tıkla iptal eder, boşalan saat anında yeni randevuya açılır.",
  },
  {
    icon: NotebookPen,
    title: "Defter Karmaşasına Son",
    description:
      "Tüm personeller, hizmet süreleri, çalışma saatleri ve müşteri kayıtları cebinizdeki tek panelde toplanır. Çakışan saatler ve karalanan defter sayfaları tamamen tarih olur.",
  },
];

const FEATURES = [
  {
    icon: Globe,
    title: "İşletmenize Özel Online Randevu Linki",
    description:
      "Uygulama indirmeden Instagram biyografinizden, Google Haritalar'dan veya web sitenizden 10 saniyede randevu alınır. Müşterileriniz şifre veya üyelik olmadan müsait saati kolayca seçer.",
    badge: null,
  },
  {
    icon: BellRing,
    title: "Otomatik WhatsApp Onay & Hatırlatma",
    description:
      "Randevu alındığında tarih, gün, saat ve iptal linki müşteriye WhatsApp üzerinden otomatik gider. Randevu yaklaştığında sistem kendi hatırlatır; unutmaları ve boş saatleri bitirir.",
    badge: "VIP Otomasyon",
  },
  {
    icon: Bot,
    title: "WhatsApp Akıllı Otomatik Yanıt",
    description:
      'Müşterileriniz WhatsApp\'tan "randevu", "fiyat" veya "konum" yazdığında sistem beklemeden randevu linkinizi otomatik gönderir. Siz müşterinizle ilgilenirken asistanınız 7/24 yanıt verir.',
    badge: "VIP Otomasyon",
  },
  {
    icon: UserPlus,
    title: "Hızlı Randevu & Müşteri Kayıt Defteri",
    description:
      "Telefonla arayan veya doğrudan işletmenize gelen müşterileri saniyeler içinde takvime ekleyin. Tek harf yazarak kayıtlı müşteriyi anında bulun ve geçmiş randevularını görüntüleyin.",
    badge: null,
  },
  {
    icon: Users,
    title: "Çoklu Personel & Hizmet Yönetimi",
    description:
      "Her personelin çalışma saatini, izin gününü, hizmet süresini ve fiyatını ayrı ayrı yönetin. Sistem işlem sürelerine göre saatleri otomatik bloklar ve çakışmaları kesin olarak engeller.",
    badge: null,
  },
  {
    icon: Smartphone,
    title: "7/24 Mobil Yönetim Paneli",
    description:
      "Ekstra bilgisayar, tablet veya kurulum cihazı gerektirmez; kendi telefonunuzdan tüm işletmenizi anlık yönetin. Doluluk oranınızı, günlük takviminizi ve kazancınızı her yerden takip edin.",
    badge: null,
  },
];

const STANDARD_INCLUDED = [
  "İşletmenize özel online randevu sayfası",
  "Sınırsız randevu oluşturma ve takvim yönetimi",
  "Çoklu personel, hizmet süresi ve çalışma saati ayarları",
  "Müşteri kayıt defteri ve hızlı arama",
  "Telefon ve bilgisayardan 7/24 yönetim paneli",
  "Ücretsiz kurulum ve teknik destek",
];

const STANDARD_EXCLUDED = [
  "Otomatik WhatsApp onay ve hatırlatma mesajları",
  "WhatsApp akıllı otomatik yanıt sistemi",
];

const VIP_INCLUDED = [
  { text: "Standart Paketteki tüm özellikler dahil", bold: true },
  {
    text: "Otomatik WhatsApp Randevu Onay Mesajı",
    detail: "Gün, saat ve tek tıkla iptal linkiyle",
    bold: true,
  },
  {
    text: "Otomatik WhatsApp Randevu Hatırlatma",
    detail: "Unutmaları ve boş saatleri bitirir",
    bold: true,
  },
  {
    text: "WhatsApp Akıllı Otomatik Yanıt",
    detail: "Müşteri yazdığında randevu linkini otomatik atar",
    bold: true,
  },
  {
    text: "Kendi işletme WhatsApp numaranızla 10 saniyede QR kod bağlantısı",
    bold: false,
  },
  {
    text: "Öncelikli teknik destek ve birebir kurulum",
    bold: false,
  },
];

const ONBOARDING_STEPS = [
  {
    number: "01",
    title: "Demoyu İnceleyin & İletişime Geçin",
    description:
      "Canlı demoyu inceleyin veya WhatsApp'tan bize yazın. İşletmenizin çalışma düzenine en uygun paketi birlikte seçelim.",
  },
  {
    number: "02",
    title: "Hizmet ve Personellerinizi Aynı Gün Kuralım",
    description:
      "Hizmet listenizi, sürelerinizi, çalışma saatlerinizi ve personellerinizi iletin; aynı gün kurulumu tamamlayıp teslim edelim.",
  },
  {
    number: "03",
    title: "Linkinizi Paylaşın, Randevular 7/24 Aksın",
    description:
      "İşletmenize özel randevu linkini Instagram, Google Haritalar ve WhatsApp'ta paylaşın; telefon trafiği olmadan takviminiz dolsun.",
  },
];

const FAQ_ITEMS = [
  {
    question: "Kurulum ne kadar sürer, teknik bilgi gerekir mi?",
    answer:
      "Hayır, hiçbir teknik bilgi gerekmez. Hizmet listenizi, çalışma saatlerinizi ve personellerinizi bize iletmeniz yeterli; aynı gün içinde tüm kurulumu biz yapıp kullanıma hazır şekilde teslim ediyoruz.",
  },
  {
    question: "Hangi işletmeler kullanabilir?",
    answer:
      "Berberler, klinikler, dövme stüdyoları, kuaförler, güzellik merkezleri ve randevu ile çalışan tüm benzer işletmelere dakikalar içinde uyarlanır.",
  },
  {
    question: "Müşterilerimin uygulama indirmesi gerekir mi?",
    answer:
      "Hayır. Müşterileriniz App Store veya Google Play'den uygulama indirmeden, şifre veya üyelikle uğraşmadan doğrudan telefon tarayıcısından 10 saniyede randevu alırlar.",
  },
  {
    question: "WhatsApp entegrasyonu için yeni numara almam şart mı?",
    answer:
      "Hayır, yeni numara almanıza gerek yoktur. Mevcut işletme WhatsApp numaranızı QR kod ile saniyeler içinde sisteme bağlıyoruz; tüm onay ve hatırlatma mesajları kendi numaranızdan gider.",
  },
  {
    question: "Taahhüt veya cayma bedeli var mı?",
    answer:
      "Hayır. Yıllık sözleşme, taahhüt veya cayma bedeli yoktur. Aylık ödersiniz, istediğiniz zaman ek ücret olmadan iptal edebilirsiniz.",
  },
];

export default function VipLandingPage({
  onOpenLiveDemo,
}: VipLandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  return (
    <div className="relative min-h-screen bg-[#09090B] text-[#FAFAFA] antialiased selection:bg-[#D4AF37] selection:text-[#09090B] overflow-x-clip">
      {/* Lüks Şampanya Altın & İnce Akışkan Dalga Arka Planı */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        {/* Yumuşak Obsidyen + Şampanya Altın Üst Işık Halesi */}
        <div className="animate-luxury-sheen absolute -top-44 left-1/2 h-[460px] w-[860px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.13)_0%,rgba(234,179,8,0.05)_45%,transparent_75%)] blur-[90px]" />
        <div className="absolute bottom-[-18%] right-[-10%] h-[420px] w-[540px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(212,175,55,0.07)_0%,transparent_70%)] blur-[110px]" />

        {/* Üst-Orta İnce Akan Altın İpek Dalgalar */}
        <div className="absolute top-[10%] left-0 w-[200%] opacity-40 sm:opacity-60 animate-silk-wave-1">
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

        {/* Alt Bölüm Çok Yavaş İnce Dalga */}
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
        {/* ================================================================= */}
        {/* 1. ÜST MENÜ (STICKY NAVBAR)                                       */}
        {/* ================================================================= */}
        <header className="fixed top-0 inset-x-0 z-50 border-b border-white/[0.08] bg-[#09090B]/90 backdrop-blur-xl">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 sm:gap-3 px-3.5 py-2.5 sm:px-6 sm:py-3.5 lg:px-8">
            {/* Sol: Marka Logosu */}
            <a
              href="#"
              className="group flex items-center gap-2 sm:gap-2.5 min-w-0 focus:outline-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png?v=2"
                alt="VIP Randevu Sistemi"
                className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-xl border border-[#D4AF37]/40 object-cover transition-transform duration-200 group-hover:scale-105"
              />
              <div className="leading-tight min-w-0">
                <span className="block truncate text-[13px] sm:text-base font-bold tracking-tight text-[#FAFAFA]">
                  VIP Randevu <span className="text-[#D4AF37]">Sistemi</span>
                </span>
                <span className="hidden text-[11px] text-[#A1A1AA] sm:block">
                  Online Randevu &amp; WhatsApp Otomasyonu
                </span>
              </div>
            </a>

            {/* Orta: Navigasyon Bağlantıları (Masaüstü) */}
            <nav
              aria-label="Ana Menü"
              className="hidden lg:flex items-center gap-7"
            >
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="text-sm font-medium text-[#A1A1AA] transition-colors hover:text-[#FAFAFA]"
                >
                  {link.label}
                </a>
              ))}
            </nav>

            {/* Sağ: Aksiyon Butonları */}
            <div className="flex items-center gap-2 sm:gap-2.5">
              <button
                type="button"
                onClick={onOpenLiveDemo}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-[#121216] px-3 py-2 sm:px-4 sm:py-2.5 text-xs sm:text-sm font-semibold text-[#FAFAFA] transition-colors hover:border-[#D4AF37]/50 hover:bg-[#18181B] cursor-pointer"
              >
                <span>Canlı Demo</span>
              </button>

              <a
                href={GENERAL_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hidden sm:inline-flex items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-4 py-2.5 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#16A34A] hover:text-white"
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                <span>WhatsApp&apos;tan Bilgi Al</span>
              </a>

              {/* Mobil Menü Butonu */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? "Menüyü Kapat" : "Menüyü Aç"}
                aria-expanded={mobileMenuOpen}
                className="inline-flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121216] text-[#FAFAFA] transition-colors hover:border-[#D4AF37]/40 cursor-pointer"
              >
                {mobileMenuOpen ? (
                  <X className="h-4 w-4" />
                ) : (
                  <Menu className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          {/* Mobil Açılır Menü */}
          {mobileMenuOpen && (
            <div className="border-t border-white/[0.08] bg-[#09090B]/95 px-4 py-4 lg:hidden">
              <nav className="flex flex-col gap-1">
                {NAV_LINKS.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#A1A1AA] transition-colors hover:bg-[#18181B] hover:text-[#FAFAFA]"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
              <div className="mt-3 pt-3 border-t border-white/[0.08]">
                <a
                  href={GENERAL_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-4 py-3 text-sm font-semibold text-[#052E16] transition-colors hover:bg-[#16A34A] hover:text-white"
                >
                  <WhatsAppIcon className="h-4 w-4 shrink-0" />
                  <span>WhatsApp&apos;tan Bilgi Al</span>
                </a>
              </div>
            </div>
          )}
        </header>

        <main className="flex-1 pt-[54px] sm:pt-[70px]">
          {/* ================================================================= */}
          {/* 2. HERO BÖLÜMÜ (İLK EKRAN - SİSTEM NE OLDUĞUNU ANINDA BELLİ ETSİN)*/}
          {/* ================================================================= */}
          <section className="relative pt-7 pb-12 sm:pt-16 sm:pb-24 lg:pt-20 lg:pb-28">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-center gap-8 sm:gap-12 lg:grid-cols-12 lg:gap-10">
                {/* Sol Kolon: Başlık, Sektör Şeridi, CTA ve Güven Maddeleri */}
                <div className="lg:col-span-7 text-left">
                  {/* Üst Rozet */}
                  <div className="inline-flex max-w-full items-center gap-1.5 sm:gap-2 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/[0.08] px-3 py-1.5 sm:px-3.5 text-[11px] sm:text-sm font-medium text-[#EAB308]">
                    <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                    <span className="leading-tight">
                      7/24 Online Randevu &amp; WhatsApp Otomasyon Sistemi
                    </span>
                  </div>

                  {/* Ana Başlık */}
                  <h1 className="mt-4 sm:mt-6 text-[28px] sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.14] sm:leading-[1.1] text-[#FAFAFA]">
                    İşletmeniz İçin Yeni Nesil{" "}
                    <span className="bg-gradient-to-r from-[#EAB308] via-[#D4AF37] to-[#FDE047] bg-clip-text text-transparent">
                      Online Randevu Sistemi.
                    </span>
                  </h1>

                  {/* Alt Açıklama */}
                  <p className="mt-3.5 sm:mt-5 max-w-2xl text-[15px] sm:text-lg leading-relaxed text-[#A1A1AA]">
                    Müşterileriniz işletmenize özel linkten saniyeler içinde
                    randevu alsın; onay, iptal ve hatırlatma mesajları WhatsApp
                    üzerinden otomatik gitsin. Telefon trafiğini ve unutulan
                    randevuları bitirin.
                  </p>

                  {/* Sektör Örnek Şeridi (Tek satır, sade ve şık rozet/metin) */}
                  <div className="mt-4 sm:mt-5 flex sm:inline-flex items-start sm:items-center gap-2.5 rounded-xl border border-white/[0.08] bg-[#121216]/85 px-3.5 py-2.5 text-xs sm:text-sm text-[#D4D4D8] backdrop-blur-md">
                    <Building2 className="h-4 w-4 shrink-0 text-[#D4AF37] mt-0.5 sm:mt-0" />
                    <p className="leading-snug">
                      <span className="font-semibold text-[#FAFAFA]">
                        Berber, Klinik, Dövme Stüdyosu
                      </span>{" "}
                      ve randevu ile çalışan tüm benzer işletmeler için tek
                      panelden kusursuz düzen.
                    </p>
                  </div>

                  {/* 2 Net CTA Butonu */}
                  <div className="mt-6 sm:mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3.5">
                    {/* Birincil: Altın — Canlı Demoyu İncele */}
                    <button
                      type="button"
                      onClick={onOpenLiveDemo}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#EAB308] px-6 py-3.5 sm:px-7 sm:py-4 text-sm sm:text-base font-bold text-[#09090B] shadow-[0_8px_30px_rgba(212,175,55,0.22)] transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer"
                    >
                      <span>Canlı Demoyu İncele</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>

                    {/* İkincil: WhatsApp Yeşili — WhatsApp'tan Hemen Bilgi Al */}
                    <a
                      href={GENERAL_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#22C55E] px-6 py-3.5 sm:px-7 sm:py-4 text-sm sm:text-base font-bold text-[#052E16] shadow-[0_8px_30px_rgba(34,197,94,0.18)] transition-all hover:bg-[#16A34A] hover:text-white active:scale-[0.99]"
                    >
                      <WhatsAppIcon className="h-5 w-5 shrink-0" />
                      <span>WhatsApp&apos;tan Hemen Bilgi Al</span>
                    </a>
                  </div>

                  {/* 3 Güven Maddesi (Mobilde simetrik 3'lü şerit) */}
                  <div className="mt-5 sm:mt-7 grid grid-cols-3 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-x-6 sm:gap-y-2.5 text-[11px] sm:text-sm text-[#A1A1AA]">
                    <span className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-xl sm:rounded-none border border-white/[0.06] sm:border-0 bg-[#121216]/70 sm:bg-transparent px-2 py-2 sm:p-0 text-center sm:text-left">
                      <ShieldCheck className="h-4 w-4 text-[#D4AF37] shrink-0" />
                      <span className="leading-tight">Aynı Gün Kurulum</span>
                    </span>
                    <span className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-xl sm:rounded-none border border-white/[0.06] sm:border-0 bg-[#121216]/70 sm:bg-transparent px-2 py-2 sm:p-0 text-center sm:text-left">
                      <Check className="h-4 w-4 text-[#D4AF37] shrink-0" />
                      <span className="leading-tight">Taahhüt Yok</span>
                    </span>
                    <span className="flex flex-col sm:flex-row items-center justify-center sm:justify-start gap-1 sm:gap-2 rounded-xl sm:rounded-none border border-white/[0.06] sm:border-0 bg-[#121216]/70 sm:bg-transparent px-2 py-2 sm:p-0 text-center sm:text-left">
                      <Smartphone className="h-4 w-4 text-[#D4AF37] shrink-0" />
                      <span className="leading-tight">Mobil &amp; PC Uyumlu</span>
                    </span>
                  </div>
                </div>

                {/* Sağ Kolon: Online Randevu Ekranı + Otomatik WhatsApp Hatırlatma Önizlemesi */}
                <div className="lg:col-span-5">
                  <div className="relative mx-auto max-w-[420px]">
                    <div
                      aria-hidden="true"
                      className="absolute -inset-3 rounded-[32px] bg-gradient-to-tr from-[#D4AF37]/15 via-transparent to-[#22C55E]/10 blur-2xl"
                    />

                    <div className="relative rounded-[24px] sm:rounded-[28px] border border-white/[0.1] bg-[#121216]/95 p-3.5 sm:p-5 shadow-2xl backdrop-blur-xl">
                      {/* Üst Durum Çubuğu */}
                      <div className="flex items-center justify-between gap-2 pb-3 sm:pb-3.5 border-b border-white/[0.08]">
                        <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30 text-xs font-bold text-[#EAB308]">
                            SN
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#FAFAFA]">
                              Studio Nova — Online Randevu
                            </p>
                            <p className="truncate text-[11px] text-[#A1A1AA]">
                              viprandevusistemi.com.tr/s/isletmeniz
                            </p>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 px-2 py-0.5 text-[10px] font-semibold text-[#22C55E]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E]" />
                          7/24 Aktif
                        </span>
                      </div>

                      {/* Online Randevu Kartı */}
                      <div className="mt-4 rounded-2xl border border-white/[0.08] bg-[#18181B] p-3.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium uppercase tracking-wider text-[#A1A1AA]">
                            Yeni Online Randevu
                          </span>
                          <span className="rounded-md bg-[#D4AF37]/15 px-2 py-0.5 text-[11px] font-semibold text-[#EAB308]">
                            Onaylandı
                          </span>
                        </div>

                        <div className="mt-2.5 flex items-baseline justify-between gap-2">
                          <p className="text-sm font-bold text-[#FAFAFA]">
                            Burak Kaya
                          </p>
                          <p className="text-xs font-semibold text-[#D4AF37]">
                            45 dk • Standart Seans
                          </p>
                        </div>

                        <p className="mt-1 text-xs text-[#A1A1AA]">
                          Hizmet: Kişisel Bakım / Danışmanlık • Uzman: Emre Bey
                        </p>

                        <div className="mt-3 flex items-center justify-between rounded-xl bg-[#09090B]/80 border border-white/[0.06] px-3 py-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 text-[#FAFAFA] font-medium">
                            <CalendarCheck2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                            Perşembe, 14:30
                          </span>
                          <span className="text-[11px] text-[#A1A1AA]">
                            Özel Linkten Alındı
                          </span>
                        </div>
                      </div>

                      {/* Otomatik WhatsApp Hatırlatma & İptal Linki Önizlemesi */}
                      <div className="mt-3.5 rounded-2xl border border-[#22C55E]/30 bg-[#0F1F15]/90 p-3.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#22C55E] text-[#052E16]">
                              <WhatsAppIcon className="h-3.5 w-3.5" />
                            </span>
                            <span className="text-xs font-semibold text-[#FAFAFA]">
                              Otomatik WhatsApp Hatırlatma
                            </span>
                          </div>
                          <span className="text-[10px] font-medium text-[#22C55E]">
                            İletildi ✓✓
                          </span>
                        </div>

                        <div className="mt-2.5 rounded-xl bg-[#09090B]/70 border border-white/[0.06] p-3 text-xs leading-relaxed text-[#E4E4E7]">
                          <p>
                            Merhaba{" "}
                            <strong className="text-[#FAFAFA]">Burak Bey</strong>
                            ,{" "}
                            <strong className="text-[#FAFAFA]">
                              Perşembe 14:30
                            </strong>{" "}
                            randevunuz onaylandı ve hatırlatma planlandı.
                          </p>
                          <p className="mt-1.5 text-[#A1A1AA]">
                            Hizmet: Standart Seans • Gelemeyecekseniz tek tıkla
                            iptal edebilirsiniz:
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-[#22C55E] underline decoration-[#22C55E]/50">
                            viprandevusistemi.com.tr/iptal/k8x3m9
                          </p>
                        </div>
                      </div>

                      {/* Alt Özet Çubuğu */}
                      <div className="mt-3.5 flex items-center justify-between px-1 text-[11px] text-[#A1A1AA]">
                        <span>Günlük Takvim Doluluğu: %92</span>
                        <span className="text-[#22C55E] font-medium">
                          WhatsApp Otomasyonu Aktif
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 3. RANDEVU SİSTEMİ SİZE NE KAZANDIRIR? (3 NET KART)               */}
          {/* ================================================================= */}
          <section className="border-t border-white/[0.08] py-12 sm:py-20 lg:py-24">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  Neden Bu Sistem?
                </p>
                <h2 className="mt-2.5 sm:mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                  Randevu Sistemi Size Ne Kazandırır?
                </h2>
                <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#A1A1AA]">
                  İşletmenizin zamanını alan telefon trafiğini, unutulan
                  randevuları ve kağıt defter karmaşasını tek seferde çözün.
                </p>
              </div>

              <div className="mt-8 sm:mt-12 grid grid-cols-1 gap-4 sm:gap-6 md:grid-cols-3">
                {VALUE_CARDS.map((item, idx) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={idx}
                      className="flex flex-col rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-5 sm:p-7 backdrop-blur-sm transition-colors hover:border-[#D4AF37]/35"
                    >
                      <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.08] text-[#D4AF37]">
                        <Icon className="h-5 w-5" />
                      </div>

                      <h3 className="mt-4 sm:mt-5 text-base sm:text-lg font-bold text-[#FAFAFA]">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                        {item.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 4A. WHATSAPP OTOMASYONU VURGU BÖLÜMÜ                              */}
          {/* ================================================================= */}
          <section
            id="whatsapp-otomasyon"
            className="scroll-mt-20 sm:scroll-mt-24 border-t border-white/[0.08] bg-[#121216]/60 py-12 sm:py-20 lg:py-24"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
                <div className="lg:col-span-6">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-3 py-1 text-xs font-semibold text-[#22C55E]">
                    <WhatsAppIcon className="h-3.5 w-3.5" />
                    <span>WhatsApp Otomasyonu</span>
                  </div>
                  <h2 className="mt-4 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                    Siz İşinize Odaklanırken WhatsApp Asistanınız Müşterileri
                    Karşılasın
                  </h2>
                  <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#A1A1AA]">
                    Yeni hat almanıza veya pahalı SMS kontör paketleri ödemenize
                    gerek yok. Mevcut işletme WhatsApp numaranızı QR kodla 10
                    saniyede bağlayın; onay, hatırlatma ve akıllı yanıtlar
                    kesintisiz çalışsın.
                  </p>

                  <ul className="mt-6 space-y-3.5">
                    {[
                      {
                        title: "Anında Onay & Tek Tıkla İptal Linki",
                        desc: "Müşteri randevu aldığı saniye gün, saat ve tek tıkla iptal bağlantısı WhatsApp'tan gider.",
                      },
                      {
                        title: "Randevu Öncesi Otomatik Hatırlatma",
                        desc: "Unutup gelmeyen müşterileri azaltır; iptal olursa boşalan saat anında yeni randevuya açılır.",
                      },
                      {
                        title: '"Randevu, Fiyat, Konum" Akıllı Yanıtı',
                        desc: "Müşteri WhatsApp'tan yazdığında randevu sayfanızın linki beklemeden otomatik iletilir.",
                      },
                    ].map((item, i) => (
                      <li key={i} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/15 text-[#22C55E]">
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                        <div>
                          <p className="text-sm font-semibold text-[#FAFAFA]">
                            {item.title}
                          </p>
                          <p className="text-xs sm:text-sm text-[#A1A1AA]">
                            {item.desc}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Sağ: WhatsApp Akıllı Yanıt Sohbet Önizlemesi */}
                <div className="lg:col-span-6">
                  <div className="rounded-2xl border border-white/[0.08] bg-[#18181B]/95 p-5 sm:p-6">
                    <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 text-[#22C55E]">
                          <QrCode className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-[#FAFAFA]">
                            Kendi İşletme Numaranızla Çalışır
                          </p>
                          <p className="text-xs text-[#A1A1AA]">
                            10 Saniyede QR Kod Bağlantısı • SMS Ücreti Yok
                          </p>
                        </div>
                      </div>
                      <span className="rounded-full bg-[#22C55E]/15 px-2.5 py-1 text-[11px] font-semibold text-[#22C55E]">
                        Aktif
                      </span>
                    </div>

                    <div className="mt-5 space-y-3.5">
                      {/* Müşteri Mesajı */}
                      <div className="flex justify-start">
                        <div className="max-w-[82%] rounded-2xl rounded-tl-sm border border-white/[0.06] bg-[#121216] px-4 py-2.5 text-xs sm:text-sm text-[#FAFAFA]">
                          <p>
                            Merhaba, yarın için uygun randevu saati var mı?
                            Fiyat ve konum bilgisi alabilir miyim?
                          </p>
                          <span className="mt-1 block text-right text-[10px] text-[#A1A1AA]">
                            13:42
                          </span>
                        </div>
                      </div>

                      {/* Otomatik Yanıt */}
                      <div className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-tr-sm border border-[#22C55E]/25 bg-[#0F2418] px-4 py-3 text-xs sm:text-sm text-[#FAFAFA]">
                          <div className="mb-1 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#22C55E]">
                            <Bot className="h-3 w-3" />
                            <span>Otomatik Yanıt • 1 Saniyede</span>
                          </div>
                          <p className="leading-relaxed text-[#E4E4E7]">
                            Merhaba! Güncel boş saatlerimizi, hizmet
                            listemizi ve konumumuzu aşağıdaki linkten görebilir,
                            10 saniyede randevunuzu oluşturabilirsiniz:
                          </p>
                          <p className="mt-1.5 font-semibold text-[#22C55E] underline decoration-[#22C55E]/50">
                            https://viprandevusistemi.com.tr/s/isletmeniz
                          </p>
                          <span className="mt-1 block text-right text-[10px] text-[#22C55E]/80">
                            13:42 ✓✓
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 4B. SİSTEMİN TÜM ÖZELLİKLERİ (6 KART)                             */}
          {/* ================================================================= */}
          <section
            id="ozellikler"
            className="scroll-mt-20 sm:scroll-mt-24 border-t border-white/[0.08] py-12 sm:py-20 lg:py-24"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  Özellikler
                </p>
                <h2 className="mt-2.5 sm:mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                  Sistemin Tüm Özellikleri
                </h2>
                <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#A1A1AA]">
                  Karmaşık kurulumlar yok. Randevu ile çalışan işletmelerin
                  günlük akışına göre sadeleştirilmiş, hızlı ve güvenilir
                  araçlar.
                </p>
              </div>

              <div className="mt-8 sm:mt-12 grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
                {FEATURES.map((feat, idx) => {
                  const Icon = feat.icon;
                  return (
                    <div
                      key={idx}
                      className="group rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-5 sm:p-6 backdrop-blur-sm transition-all duration-200 hover:border-[#D4AF37]/40 hover:bg-[#15151A]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.08] text-[#D4AF37]">
                          <Icon className="h-5 w-5" />
                        </div>
                        {feat.badge && (
                          <span className="rounded-full border border-[#22C55E]/30 bg-[#22C55E]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#22C55E]">
                            {feat.badge}
                          </span>
                        )}
                      </div>

                      <h3 className="mt-4 sm:mt-5 text-base sm:text-lg font-bold text-[#FAFAFA]">
                        {feat.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                        {feat.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 5. FİYATLANDIRMA BÖLÜMÜ (NET VE KARŞILAŞTIRMALI 2 PAKET)          */}
          {/* ================================================================= */}
          <section
            id="fiyatlandirma"
            className="scroll-mt-20 sm:scroll-mt-24 border-t border-white/[0.08] bg-[#121216]/50 py-12 sm:py-20 lg:py-24"
          >
            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  Şeffaf Fiyatlandırma
                </p>
                <h2 className="mt-2.5 sm:mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                  İhtiyacınıza Göre Net 2 Paket
                </h2>
                <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-[#A1A1AA]">
                  Ücretsiz kurulum dahil, gizli ücret veya SMS sürprizi yok.
                  Taahhütsüz aylık kullanım ile istediğiniz zaman iptal
                  edebilirsiniz.
                </p>
              </div>

              <div className="mt-10 sm:mt-12 grid grid-cols-1 gap-6 lg:grid-cols-2 lg:items-stretch">
                {/* PAKET 1: STANDART PAKET (Mobilde VIP altında, masaüstünde solda) */}
                <div className="order-2 lg:order-1 flex flex-col rounded-2xl border border-white/[0.08] bg-[#121216] p-5 sm:p-8">
                  <div>
                    <h3 className="text-xl font-bold text-[#FAFAFA]">
                      Standart Paket
                    </h3>
                    <p className="mt-1.5 text-sm text-[#A1A1AA]">
                      WhatsApp entegrasyonu olmadan, hızlı ve düzenli online
                      randevu sistemi
                    </p>

                    <div className="mt-6 flex items-baseline gap-1.5 border-b border-white/[0.08] pb-6">
                      <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#FAFAFA]">
                        400 TL
                      </span>
                      <span className="text-sm font-medium text-[#A1A1AA]">
                        / ay
                      </span>
                    </div>
                  </div>

                  <ul className="mt-6 flex-1 space-y-3.5 text-sm">
                    {STANDARD_INCLUDED.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.08] text-[#FAFAFA]">
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                        <span className="text-[#E4E4E7]">{item}</span>
                      </li>
                    ))}

                    {STANDARD_EXCLUDED.map((item, idx) => (
                      <li
                        key={`ex-${idx}`}
                        className="flex items-start gap-3 opacity-55"
                      >
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/[0.04] text-[#A1A1AA]">
                          <X className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                        <span className="text-[#A1A1AA]">{item}</span>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-8 pt-2">
                    <a
                      href={STANDARD_PACKAGE_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/[0.15] bg-[#18181B] px-5 py-3.5 text-sm font-bold text-[#FAFAFA] transition-colors hover:border-[#22C55E]/60 hover:bg-[#22C55E] hover:text-[#052E16]"
                    >
                      <WhatsAppIcon className="h-4 w-4 shrink-0" />
                      <span>Standart Paket İçin Yazın</span>
                    </a>
                  </div>
                </div>

                {/* PAKET 2: VIP OTOMASYON PAKETİ (ÖNE ÇIKAN - ALTIN ÇERÇEVE) */}
                <div className="order-1 lg:order-2 relative flex flex-col rounded-2xl border-2 border-[#D4AF37] bg-[#18181B] p-5 sm:p-8 shadow-[0_0_50px_-12px_rgba(212,175,55,0.28)]">
                  {/* Üst Rozet */}
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-[#D4AF37] to-[#EAB308] px-3.5 sm:px-4 py-1 text-[11px] sm:text-xs font-extrabold tracking-wide text-[#09090B] shadow-md">
                    En Çok Tercih Edilen • Lansman Fiyatı
                  </div>

                  <div className="pt-2">
                    <h3 className="text-xl font-bold text-[#FAFAFA]">
                      VIP Otomasyon Paketi
                    </h3>
                    <p className="mt-1.5 text-sm text-[#A1A1AA]">
                      Otomatik WhatsApp entegrasyonu ile sıfır uğraş, maksimum
                      doluluk
                    </p>

                    <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-white/[0.1] pb-6">
                      <span className="text-lg sm:text-xl font-semibold text-[#A1A1AA] line-through decoration-rose-400/80">
                        1.000 TL
                      </span>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#EAB308]">
                          750 TL
                        </span>
                        <span className="text-sm font-medium text-[#A1A1AA]">
                          / ay
                        </span>
                      </div>
                    </div>
                  </div>

                  <ul className="mt-6 flex-1 space-y-3.5 text-sm">
                    {VIP_INCLUDED.map((item, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/20 text-[#22C55E]">
                          <Check className="h-3.5 w-3.5 stroke-[2.5]" />
                        </span>
                        <div>
                          <span
                            className={
                              item.bold
                                ? "font-semibold text-[#FAFAFA]"
                                : "text-[#E4E4E7]"
                            }
                          >
                            {item.text}
                          </span>
                          {item.detail && (
                            <span className="block text-xs text-[#A1A1AA] mt-0.5">
                              {item.detail}
                            </span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-8 pt-2">
                    <a
                      href={VIP_PACKAGE_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-5 py-3.5 text-sm sm:text-base font-bold text-[#052E16] shadow-[0_8px_28px_rgba(34,197,94,0.25)] transition-colors hover:bg-[#16A34A] hover:text-white"
                    >
                      <WhatsAppIcon className="h-4 w-4 shrink-0" />
                      <span>VIP Paket İçin Hemen Başla</span>
                    </a>
                    <p className="mt-2.5 text-center text-xs text-[#A1A1AA]">
                      Kurulum ücretsiz • Taahhüt yok • Aynı gün aktif
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 6. 3 ADIMDA NASIL BAŞLARSINIZ?                                    */}
          {/* ================================================================= */}
          <section className="border-t border-white/[0.08] py-16 sm:py-24">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <div className="mx-auto max-w-2xl text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  Hızlı Kurulum
                </p>
                <h2 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                  3 Adımda Nasıl Başlarsınız?
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[#A1A1AA]">
                  Teknik işlerle uğraşmanıza gerek yok. Aynı gün içinde
                  işletmenizi online randevu düzenine geçiriyoruz.
                </p>
              </div>

              <div className="mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
                {ONBOARDING_STEPS.map((step) => (
                  <div
                    key={step.number}
                    className="relative rounded-2xl border border-white/[0.08] bg-[#121216]/90 p-6 sm:p-7 backdrop-blur-sm"
                  >
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-sm font-extrabold text-[#EAB308]">
                      {step.number}
                    </span>
                    <h3 className="mt-5 text-lg font-bold text-[#FAFAFA]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                      {step.description}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 7. SIKÇA SORULAN SORULAR (ACCORDION)                              */}
          {/* ================================================================= */}
          <section
            id="sss"
            className="scroll-mt-24 border-t border-white/[0.08] bg-[#121216]/50 py-16 sm:py-24"
          >
            <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
              <div className="text-center">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                  Merak Edilenler
                </p>
                <h2 className="mt-3 text-2xl sm:text-4xl font-bold tracking-tight text-[#FAFAFA]">
                  Sıkça Sorulan Sorular
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[#A1A1AA]">
                  Aklınıza takılan her şeyi şeffaf şekilde yanıtladık.
                </p>
              </div>

              <div className="mt-10 space-y-3">
                {FAQ_ITEMS.map((faq, idx) => {
                  const isOpen = openFaqIndex === idx;
                  return (
                    <div
                      key={idx}
                      className={`rounded-2xl border transition-colors ${
                        isOpen
                          ? "border-[#D4AF37]/45 bg-[#18181B]"
                          : "border-white/[0.08] bg-[#121216] hover:border-white/[0.15]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 sm:py-5 text-left cursor-pointer"
                      >
                        <span className="text-sm sm:text-base font-semibold text-[#FAFAFA]">
                          {faq.question}
                        </span>
                        <ChevronDown
                          className={`h-5 w-5 shrink-0 text-[#D4AF37] transition-transform duration-200 ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {isOpen && (
                        <div className="border-t border-white/[0.08] px-5 py-4 sm:px-6 text-sm leading-relaxed text-[#A1A1AA]">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* ================================================================= */}
          {/* 8. ALT CTA BANNER                                                 */}
          {/* ================================================================= */}
          <section className="border-t border-white/[0.08] py-16 sm:py-24">
            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
              <div className="relative overflow-hidden rounded-3xl border border-[#D4AF37]/30 bg-gradient-to-b from-[#18181B] to-[#121216] p-8 sm:p-12 text-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-[#D4AF37]/15 blur-[80px]"
                />

                <div className="relative z-10 mx-auto max-w-2xl">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3.5 py-1 text-xs font-semibold text-[#EAB308]">
                    <Clock className="h-3.5 w-3.5" />
                    <span>Aynı Gün Kurulum &amp; Birebir Destek</span>
                  </div>

                  <h2 className="mt-4 text-2xl sm:text-4xl font-extrabold tracking-tight text-[#FAFAFA]">
                    Randevu Düzeninizi Dijitale Taşımaya Hazır mısınız?
                  </h2>
                  <p className="mt-3 text-sm sm:text-base text-[#A1A1AA]">
                    Canlı demoyu hemen inceleyin veya WhatsApp&apos;tan yazın,
                    işletmeniz için aynı gün özel kurulumunuzu başlatalım.
                  </p>

                  <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3.5">
                    <button
                      type="button"
                      onClick={onOpenLiveDemo}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#EAB308] px-6 py-3.5 text-sm sm:text-base font-bold text-[#09090B] transition-all hover:brightness-110 cursor-pointer"
                    >
                      <span>Canlı Demoyu İncele</span>
                      <ExternalLink className="h-4 w-4 shrink-0" />
                    </button>

                    <a
                      href={GENERAL_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-[#22C55E] px-6 py-3.5 text-sm sm:text-base font-bold text-[#052E16] transition-colors hover:bg-[#16A34A] hover:text-white"
                    >
                      <WhatsAppIcon className="h-5 w-5 shrink-0" />
                      <span>WhatsApp&apos;tan Hemen Bilgi Al</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* ================================================================= */}
        {/* FOOTER                                                            */}
        {/* ================================================================= */}
        <footer className="border-t border-white/[0.08] bg-[#09090B] py-10 pb-28 sm:pb-24">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/icon-192.png?v=2"
                alt="VIP Randevu Sistemi"
                className="h-8 w-8 rounded-lg border border-[#D4AF37]/35 object-cover"
              />
              <span className="text-sm font-bold text-[#FAFAFA]">
                VIP Randevu <span className="text-[#D4AF37]">Sistemi</span>
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-medium text-[#A1A1AA]">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  className="transition-colors hover:text-[#FAFAFA]"
                >
                  {link.label}
                </a>
              ))}
              <button
                type="button"
                onClick={onOpenLiveDemo}
                className="text-[#D4AF37] transition-colors hover:text-[#EAB308] cursor-pointer"
              >
                Canlı Demo
              </button>
            </div>

            <p className="text-xs text-[#A1A1AA]">
              © {new Date().getFullYear()} VIP Randevu Sistemi. Tüm hakları
              saklıdır.
            </p>
          </div>
        </footer>

        {/* ================================================================= */}
        {/* MOBİL SABİT ALT AKSİYON ÇUBUĞU (BAŞPARMAK DOSTU)                  */}
        {/* ================================================================= */}
        <div className="fixed bottom-3 inset-x-3 z-50 sm:hidden">
          <div className="flex items-center gap-2 rounded-2xl border border-white/[0.12] bg-[#09090B]/92 p-2 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl">
            <button
              type="button"
              onClick={onOpenLiveDemo}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#121216] px-3 py-3 text-xs font-bold text-[#EAB308] active:scale-[0.98] cursor-pointer"
            >
              <span>Canlı Demo</span>
            </button>
            <a
              href={GENERAL_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-[1.35] inline-flex items-center justify-center gap-2 rounded-xl bg-[#22C55E] px-3.5 py-3 text-xs font-bold text-[#052E16] shadow-[0_6px_20px_rgba(34,197,94,0.3)] active:scale-[0.98]"
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              <span>WhatsApp&apos;tan Bilgi Al</span>
            </a>
          </div>
        </div>

        {/* ================================================================= */}
        {/* MASAÜSTÜ SABİT FLOATING WHATSAPP BUTONU (SAĞ ALT)                 */}
        {/* ================================================================= */}
        <a
          href={GENERAL_WHATSAPP_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="WhatsApp'tan Bilgi Al"
          className="hidden sm:inline-flex fixed bottom-6 right-6 z-50 items-center gap-2.5 rounded-full bg-[#22C55E] px-5 py-3.5 text-sm font-bold text-[#052E16] shadow-[0_10px_30px_rgba(34,197,94,0.35)] transition-all hover:bg-[#16A34A] hover:text-white active:scale-95"
        >
          <WhatsAppIcon className="h-5 w-5 shrink-0" />
          <span>WhatsApp&apos;tan Bilgi Al</span>
        </a>
      </div>
    </div>
  );
}
