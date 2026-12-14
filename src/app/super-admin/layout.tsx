import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "VIP Randevu — Süper Admin",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "VIP Süper Admin",
  },
};

export default function SuperAdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
