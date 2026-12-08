// AlmaDwell supports French (source language), English and Arabic (right-to-left).
export type Locale = "fr" | "en" | "ar";

export const LOCALES: Locale[] = ["fr", "en", "ar"];
export const DEFAULT_LOCALE: Locale = "fr";
export const LOCALE_COOKIE = "almadwell_locale";
export const LOCALE_STORAGE_KEY = "almadwell.locale";

export const LOCALE_NAMES: Record<Locale, string> = { fr: "Français", en: "English", ar: "العربية" };

// Intl locale for dates and amounts. Arabic keeps Latin digits (numberingSystem: "latn"), as in the design.
export const INTL_LOCALE: Record<Locale, string> = { fr: "fr-FR", en: "en-GB", ar: "ar-TN-u-nu-latn" };

export function isLocale(value: unknown): value is Locale {
  return value === "fr" || value === "en" || value === "ar";
}

export function dirOf(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}
