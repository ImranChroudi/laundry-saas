import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppSplash } from "@/components/ui/app-splash";
import { getDict } from "@/lib/i18n/get-dictionary";
import "./globals.css";

const cairo = Cairo({
  variable: "--font-cairo",
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  title: "مصبة - نظام إدارة المغاسل",
  description: "نظام إدارة المغاسل - طلبات، حضور، إحصائيات، عملاء",
  metadataBase: new URL("https://hicham-laundry.vercel.app"),
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "مصبة",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#2563eb",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const dict = await getDict();
  return (
    <html lang="ar" dir="rtl" className={`${cairo.variable} antialiased`}>
      <head>
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="apple-touch-icon" href="/logo.png" />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <Toaster />
        <AppSplash brand="مصبة" tagline={dict.authShell.tagline} />
      </body>
    </html>
  );
}
