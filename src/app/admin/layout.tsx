import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "VIP Randevu — Berber Yönetim Paneli",
  manifest: "/api/manifest?start_url=%2Fadmin",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VIP Randevu Panel",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
