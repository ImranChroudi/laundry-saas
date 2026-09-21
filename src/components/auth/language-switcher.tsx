"use client";

import { Button } from "@/components/ui/button";
import type { Dict, SupportedLang } from "@/lib/i18n/dictionaries";

const LANG_COOKIE_MAX_AGE = 60 * 60 * 24 * 365; // 1 year

export function LanguageSwitcher({
  lang,
  dict,
}: {
  lang: SupportedLang;
  dict: Dict;
}) {
  const next = lang === "ar" ? "fr" : "ar";

  function switchTo() {
    document.cookie = `lang=${next}; path=/; max-age=${LANG_COOKIE_MAX_AGE}; samesite=lax`;
    window.location.reload();
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={switchTo}
      aria-label={lang === "ar" ? "Switch to French" : "التبديل إلى العربية"}
    >
      {dict.common.switchLanguage}
    </Button>
  );
}