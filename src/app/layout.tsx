import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import "@/styles/admin-theme.css";
import { BarberProvider } from "@/context/BarberContext";
import { ThemeProvider } from "@/context/ThemeContext";
import Navbar from "@/components/Navbar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#c88a53",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL("https://viprandevusistemi.com.tr"),
  title: "VIP Berber Online Randevu",
  description:
    "VIP berber ve kuaför salonları için hızlı ve güvenli online randevu sistemi.",
  manifest: "/manifest.json?v=2",
  applicationName: "VIP Randevu",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VIP Randevu",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/favicon-32x32.png?v=2", sizes: "32x32", type: "image/png" },
      { url: "/favicon-16x16.png?v=2", sizes: "16x16", type: "image/png" },
      { url: "/icon-192.png?v=2", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png?v=2", sizes: "512x512", type: "image/png" },
    ],
    shortcut: [{ url: "/favicon.ico?v=2" }],
    apple: [
      { url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr" className="dark touch-manipulation" suppressHydrationWarning>
      <head>
        <script
          async
          src="https://www.googletagmanager.com/gtm.js?id=GTM-PDKPP7WK"
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
            `,
          }}
        />
        <link rel="icon" href="/favicon.ico?v=2" sizes="any" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=2" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png?v=2" />
        <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png?v=2" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=2" />
        <meta name="theme-color" content="#c88a53" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="VIP Randevu" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                // Dinamik PWA Manifest Bağlama: Kök /manifest.json SADECE ana tanıtım sayfasında (/) yüklenir.
                // /s/[slug], /[slug] ve /admin?shop=[slug] sayfaları /api/manifest/[slug] kullanır.
                try {
                  var p = new URLSearchParams(location.search);
                  var shopParam = (p.get('shop') || '').trim();
                  var pathname = location.pathname || '/';
                  var manifestHref = '';

                  if (pathname.indexOf('/s/') === 0) {
                    var sSlug = pathname.slice(3).split('/')[0];
                    if (sSlug) manifestHref = '/api/manifest/' + encodeURIComponent(decodeURIComponent(sSlug));
                  } else if (pathname === '/admin' || pathname.indexOf('/admin/') === 0) {
                    var adminSlug = shopParam;
                    if (!adminSlug) {
                      try {
                        var ls = JSON.parse(localStorage.getItem('vip_barber_persistent_admin_session_v1') || 'null');
                        adminSlug = localStorage.getItem('pwa_locked_shop_id') || (ls && ls.shopSlug) || '';
                      } catch(e) {}
                    }
                    if (adminSlug) {
                      manifestHref = '/api/manifest/' + encodeURIComponent(adminSlug) + '?mode=admin';
                    }
                  } else if (pathname === '/') {
                    if (shopParam) {
                      manifestHref = '/api/manifest/' + encodeURIComponent(shopParam);
                    } else {
                      manifestHref = '/manifest.json?v=2';
                    }
                  } else {
                    var firstSeg = pathname.replace(/^\\/+/, '').split('/')[0];
                    var reserved = ['admin', 'super-admin', 'api', 'reels'];
                    if (firstSeg && reserved.indexOf(firstSeg.toLowerCase()) === -1) {
                      manifestHref = '/api/manifest/' + encodeURIComponent(decodeURIComponent(firstSeg));
                    }
                  }

                  if (manifestHref) {
                    var existingManifest = document.querySelector('link[rel="manifest"]');
                    if (existingManifest) {
                      if (existingManifest.getAttribute('href') !== manifestHref) {
                        existingManifest.setAttribute('href', manifestHref);
                      }
                    } else {
                      var linkEl = document.createElement('link');
                      linkEl.rel = 'manifest';
                      linkEl.href = manifestHref;
                      document.head.appendChild(linkEl);
                    }
                  }
                } catch(e) {}

                // Berber girişi kilitliyse (pwa_locked_role === 'barber_admin') parametresiz '/' açılışında doğrudan berber paneline git; ?shop= her zaman 1. önceliktir
                try {
                  var params = new URLSearchParams(location.search);
                  var hasShop = Boolean(params.get('shop') && params.get('shop').trim());
                  var hasLanding = params.has('landing');
                  var hasReels = params.has('reels');
                  var lockedRole = localStorage.getItem('pwa_locked_role');
                  var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
                  if (location.pathname === '/' && !hasShop && !hasLanding && !hasReels && (lockedRole === 'barber_admin' || (isStandalone && localStorage.getItem('vip_barber_pwa_role_v1') === 'admin'))) {
                    var target = '/admin';
                    try {
                      var lockedShopId = localStorage.getItem('pwa_locked_shop_id');
                      var s = JSON.parse(localStorage.getItem('vip_barber_persistent_admin_session_v1') || 'null');
                      var slug = lockedShopId || (s && s.shopSlug);
                      if (slug) target = '/admin?shop=' + encodeURIComponent(slug);
                    } catch(e) {}
                    document.documentElement.style.backgroundColor = '#0d0a08';
                    document.documentElement.style.visibility = 'hidden';
                    location.replace(target);
                  }
                } catch(e) {}
                try {
                  var pName = location.pathname || '/';
                  var isAdminPath = pName === '/admin' || pName.indexOf('/admin/') === 0;
                  var t = localStorage.getItem('vip_barber_admin_theme_mode');
                  if (isAdminPath && t === 'light') {
                    document.documentElement.classList.remove('dark');
                    document.documentElement.classList.add('light');
                    document.documentElement.setAttribute('data-theme', 'light');
                  } else {
                    document.documentElement.classList.add('dark');
                    document.documentElement.classList.remove('light');
                    document.documentElement.setAttribute('data-theme', 'dark');
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        className={`${inter.variable} font-sans min-h-screen bg-[#0d0a08] text-[#fdf8f5] antialiased touch-manipulation select-none selection:bg-[#c88a53] selection:text-[#1a110b]`}
      >
        <ThemeProvider>
          <BarberProvider>
            {/* Ambient Warm Bronze & Cognac Leather Glow Behind Header */}
            <div className="dark-ambient-glow pointer-events-none fixed inset-x-0 top-0 -z-10 overflow-hidden">
              <div className="mx-auto h-[420px] w-[860px] -translate-y-1/2 rounded-full bg-gradient-to-r from-[#b47b48]/20 via-[#c88a53]/15 to-[#9a6334]/20 blur-[135px]" />
              <div className="mx-auto -mt-40 h-[260px] w-[520px] rounded-full bg-[#c88a53]/10 blur-[110px]" />
            </div>
            <Navbar />
            <main className="relative z-10 touch-manipulation select-none">{children}</main>
          </BarberProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
