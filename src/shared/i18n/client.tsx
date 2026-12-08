"use client";

import { createContext, useCallback, useContext, type PropsWithChildren } from "react";
import { useRouter } from "next/navigation";
import { INTL_LOCALE, LOCALE_COOKIE, LOCALE_STORAGE_KEY, dirOf, type Locale } from "./locale";
import { translate, type TFunction } from "./translate";

const LocaleContext = createContext<Locale>("fr");

export function LocaleProvider({ locale, children }: PropsWithChildren<{ locale: Locale }>) {
  return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;
}

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

// const t = useT(); t("Mon logement") → "My housing" in English.
export function useT(): TFunction {
  const locale = useLocale();
  return useCallback((fr, vars) => translate(locale, fr, vars), [locale]);
}

// "fr-FR" / "en-GB" / "ar-TN-u-nu-latn" for Intl.DateTimeFormat and Intl.NumberFormat.
export function useIntlLocale(): string {
  return INTL_LOCALE[useLocale()];
}

// Saves the language (cookie for the server, localStorage as a backup) and re-renders the app in it.
export function useSetLocale() {
  const router = useRouter();
  return useCallback((locale: Locale) => {
    document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
    try { localStorage.setItem(LOCALE_STORAGE_KEY, locale); } catch { /* private mode */ }
    document.documentElement.lang = locale;
    document.documentElement.dir = dirOf(locale);
    router.refresh();
  }, [router]);
}
