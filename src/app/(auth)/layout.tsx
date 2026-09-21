import { LanguageSwitcher } from "@/components/auth/language-switcher";
import { Card, CardContent } from "@/components/ui/card";
import { getDict, getLang } from "@/lib/i18n/get-dictionary";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const [dict, lang] = await Promise.all([getDict(), getLang()]);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3">
        <span className="font-heading text-lg font-semibold">{dict.brand}</span>
        <LanguageSwitcher lang={lang} dict={dict} />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8">
        <Card className="w-full max-w-sm">
          <CardContent className="pt-8">{children}</CardContent>
        </Card>
      </main>
    </div>
  );
}