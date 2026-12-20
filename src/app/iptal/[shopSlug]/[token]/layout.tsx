import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Randevuyu İptal Etmek İstiyor musunuz?",
  description:
    "Randevu iptal onayı ekranı. İşleminiz yalnızca onay butonuna bastığınızda gerçekleştirilir.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
    },
  },
};

export default function CancelAppointmentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
