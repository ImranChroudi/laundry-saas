import "server-only";

import { cookies } from "next/headers";

import {
  dictionaries,
  type Dict,
  type SupportedLang,
} from "@/lib/i18n/dictionaries";

export const LANG_COOKIE = "lang";
export const DEFAULT_LANG: SupportedLang = "ar";

export function isSupportedLang(value: string | undefined): value is SupportedLang {
  return value === "ar" || value === "fr";
}

export async function getLang(): Promise<SupportedLang> {
  const store = await cookies();
  const value = store.get(LANG_COOKIE)?.value;
  return isSupportedLang(value) ? value : DEFAULT_LANG;
}

export async function getDict(): Promise<Dict> {
  return dictionaries[await getLang()];
}

export async function switchLanguage(lang: SupportedLang): Promise<void> {
  const store = await cookies();
  store.set(LANG_COOKIE, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });
}