"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

function resolveCurrentManifestHref(): string {
  if (typeof window === "undefined") return "/api/manifest?start_url=%2F";
  const pathname = window.location.pathname || "/";
  const search = window.location.search || "";
  let targetStartUrl = `${pathname}${search}`;

  // /admin parametresiz açıldıysa kayıtlı dükkan slug'ını koru
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    try {
      const params = new URLSearchParams(search);
      if (!params.get("shop")) {
        const ls = JSON.parse(
          localStorage.getItem("vip_barber_persistent_admin_session_v1") || "null"
        );
        const savedSlug = (
          localStorage.getItem("pwa_locked_shop_id") ||
          (ls && ls.shopSlug) ||
          ""
        ).trim();
        if (savedSlug) {
          targetStartUrl = `/admin?shop=${encodeURIComponent(savedSlug)}`;
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  return `/api/manifest?start_url=${encodeURIComponent(targetStartUrl)}`;
}

export default function DynamicManifestSync() {
  const pathname = usePathname();

  useEffect(() => {
    try {
      const nextHref = resolveCurrentManifestHref();
      const existing = document.querySelector<HTMLLinkElement>(
        'link[rel="manifest"]'
      );
      if (existing) {
        if (existing.getAttribute("href") !== nextHref) {
          existing.setAttribute("href", nextHref);
        }
      } else {
        const link = document.createElement("link");
        link.rel = "manifest";
        link.href = nextHref;
        document.head.appendChild(link);
      }
    } catch {
      // ignore DOM errors
    }
  }, [pathname]);

  return null;
}
