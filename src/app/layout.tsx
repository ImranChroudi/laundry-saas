import { ClerkProvider } from "@clerk/nextjs";
import { arSA, frFR } from "@clerk/localizations";
import type { Metadata, Viewport } from "next";
import { Cairo } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { AppSplash } from "@/components/ui/app-splash";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";
import { clerkAppearance } from "@/lib/auth/clerk-appearance";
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

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const [dict, lang] = await Promise.all([getDict(), getLang()]);
  const baseLocalization = lang === "fr" ? frFR : arSA;
  const localization = {
    ...baseLocalization,
    signIn: {
      ...baseLocalization.signIn,
      start: {
        ...baseLocalization.signIn?.start,
        title: dict.login.title,
        subtitle: dict.login.description,
      },
    },
    signUp: {
      ...baseLocalization.signUp,
      start: {
        ...baseLocalization.signUp?.start,
        title: dict.signUp.title,
        subtitle: dict.signUp.description,
      },
    },
    formFieldInputPlaceholder__emailAddress: dict.login.emailPlaceholder,
    formFieldInputPlaceholder__emailAddressOrUsername:
      dict.login.emailPlaceholder,
    formFieldInputPlaceholder__password: dict.login.passwordPlaceholder,
    formFieldInputPlaceholder__signUpPassword:
      dict.signUp.passwordPlaceholder,
  };

  return (
    <ClerkProvider
      localization={localization}
      signInUrl="/login"
      signUpUrl="/sign-up"
      afterSignOutUrl="/"
      appearance={clerkAppearance}
    >
      <html
        lang={lang}
        dir={lang === "ar" ? "rtl" : "ltr"}
        className={`${cairo.variable} antialiased`}
      >
        <head>
          <link rel="icon" href="/favicon.ico" sizes="any" />
          <link rel="apple-touch-icon" href="/logo.png" />
          <link rel="manifest" href="/manifest.json" />
        </head>
        <body className="min-h-full flex flex-col">
          {children}
          <Toaster />
          {/* <AppSplash brand="مصبة" tagline={dict.authShell.tagline} /> */}
        </body>
      </html>
    </ClerkProvider>
  );
}
