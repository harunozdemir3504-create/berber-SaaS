import { NextRequest, NextResponse } from "next/server";
import { supabase, isSupabaseConfigured } from "@/lib/supabase";
import { TenantShop } from "@/data/mockData";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function humanizeSlug(slug: string): string {
  return decodeURIComponent(slug || "")
    .replace(/[-_]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function sanitizeStartUrl(raw: string | null): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "/";
  // Yalnızca site içi görece yollara izin ver (açık yönlendirmeyi engelle)
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) {
    return "/";
  }
  return trimmed;
}

function extractSlugFromStartUrl(startUrl: string): {
  slug: string;
  isAdmin: boolean;
} {
  try {
    const parsed = new URL(startUrl, "https://viprandevusistemi.com.tr");
    const pathname = parsed.pathname || "/";
    const shopParam = (parsed.searchParams.get("shop") || "").trim();

    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return { slug: shopParam, isAdmin: true };
    }
    if (pathname.startsWith("/s/")) {
      const sSlug = pathname.slice(3).split("/")[0] || "";
      return { slug: decodeURIComponent(sSlug).trim(), isAdmin: false };
    }
    if (pathname === "/") {
      return { slug: shopParam, isAdmin: false };
    }
    const firstSeg = pathname.replace(/^\/+/, "").split("/")[0] || "";
    const reserved = ["admin", "super-admin", "api", "reels", "iptal"];
    if (firstSeg && !reserved.includes(firstSeg.toLowerCase())) {
      return { slug: decodeURIComponent(firstSeg).trim(), isAdmin: false };
    }
    return { slug: shopParam, isAdmin: false };
  } catch {
    return { slug: "", isAdmin: false };
  }
}

async function resolveShopNameBySlug(slug: string): Promise<string> {
  const normalizedTarget = decodeURIComponent(slug || "")
    .trim()
    .toLowerCase();

  if (!normalizedTarget) return "";

  if (isSupabaseConfigured && supabase) {
    try {
      const { data: row } = await supabase
        .from("app_state")
        .select("data")
        .eq("key", "global_state")
        .maybeSingle();

      const globalData = (row?.data || {}) as { shops?: TenantShop[] };
      const shops = Array.isArray(globalData.shops) ? globalData.shops : [];
      const matched = shops.find(
        (s) =>
          s &&
          typeof s.slug === "string" &&
          s.slug.trim().toLowerCase() === normalizedTarget
      );

      if (matched?.name && matched.name.trim()) {
        return matched.name.trim();
      }
    } catch (err) {
      console.warn("[Dynamic Manifest] Shop name lookup fallback:", err);
    }
  }

  return humanizeSlug(slug);
}

export async function GET(request: NextRequest) {
  const rawStartUrl = request.nextUrl.searchParams.get("start_url");
  const customName = (request.nextUrl.searchParams.get("name") || "").trim();

  const startUrl = sanitizeStartUrl(rawStartUrl);
  const { slug, isAdmin } = extractSlugFromStartUrl(startUrl);
  const shopName = slug ? await resolveShopNameBySlug(slug) : "";

  let displayName = customName;
  if (!displayName) {
    if (startUrl.startsWith("/super-admin")) {
      displayName = "VIP Süper Admin";
    } else if (isAdmin) {
      displayName = shopName ? `${shopName} Panel` : "VIP Randevu Panel";
    } else if (shopName) {
      displayName = shopName;
    } else {
      displayName = "VIP Randevu";
    }
  }

  const description = shopName
    ? `${shopName} — Online Randevu ve Yönetim Uygulaması`
    : "VIP Berber ve Kuaför Salonları İçin Hızlı Online Randevu Uygulaması";

  const manifest = {
    id: startUrl,
    name: displayName,
    short_name: displayName,
    description,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#0d0a08",
    theme_color: "#c88a53",
    prefer_related_applications: false,
    icons: [
      {
        src: "/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-192.png?v=2",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png?v=2",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-touch-icon.png?v=2",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest, null, 2), {
    status: 200,
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "no-store, must-revalidate",
    },
  });
}
