import { ShoppingBag, Sparkles, ShieldCheck, Timer } from "lucide-react";

import { LanguageSwitcher } from "@/components/auth/language-switcher";
import { Card, CardContent } from "@/components/ui/card";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const [dict, lang] = await Promise.all([getDict(), getLang()]);

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden">
      {/* Ambient glows */}
      <div className="pointer-events-none absolute -top-32 -start-32 size-96 rounded-full bg-primary/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -end-32 size-96 rounded-full bg-secondary/10 blur-3xl" />

      <header className="relative z-10 flex items-center justify-between px-4 py-4 sm:px-6">
        <span className="font-heading flex items-center gap-2 text-lg font-bold">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-secondary text-primary-foreground shadow-sm">
            <ShoppingBag className="size-4.5" />
          </span>
          {dict.brand}
        </span>
        <LanguageSwitcher lang={lang} dict={dict} />
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8">
        <div className="grid w-full max-w-3xl gap-6 lg:grid-cols-2">
          {/* Brand panel (desktop only) */}
          <div className="animate-fade-in-up hidden flex-col justify-between rounded-3xl bg-gradient-to-br from-secondary via-primary to-sky-500 p-8 text-white shadow-lifted lg:flex">
            <div>
              <h2 className="font-heading text-2xl font-bold leading-snug">
                {dict.authShell.tagline}
              </h2>
              <p className="mt-2 text-sm text-white/80">{dict.authShell.subtagline}</p>
            </div>
            <div className="grid gap-3">
              {[
                { icon: ShieldCheck, label: dict.authShell.secure },
                { icon: Timer, label: dict.authShell.fast },
                { icon: Sparkles, label: dict.authShell.smart },
              ].map(({ icon: Icon, label }) => (
                <div
                  key={label}
                  className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3 backdrop-blur"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white/15">
                    <Icon className="size-4.5" />
                  </span>
                  <span className="text-sm font-medium">{label}</span>
                </div>
              ))}
            </div>
          </div>

          <Card className="animate-fade-in-up shadow-lifted">
            <CardContent className="pt-8">{children}</CardContent>
          </Card>
        </div>
      </main>

      <footer className="text-muted-foreground relative z-10 px-4 py-4 text-center text-xs">
        {dict.brand} © {new Date().getFullYear()}
      </footer>
    </div>
  );
}