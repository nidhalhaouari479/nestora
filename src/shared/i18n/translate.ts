import base from "./dictionary.json";
import { EXTRA_PAIRS } from "./extra";
import type { Locale } from "./locale";

// French source text → [English, Arabic]. dictionary.json comes from AlmaDwell_Student_App_Audit.html;
// extra/*.ts add the strings of each area. Extra pairs win over the base dictionary.
const DICTIONARY = new Map<string, [string, string]>(Object.entries(base as unknown as Record<string, [string, string]>));
for (const [fr, en, ar] of EXTRA_PAIRS) DICTIONARY.set(fr, [en, ar]);

export type TranslateVars = Record<string, string | number>;
export type TFunction = (fr: string, vars?: TranslateVars) => string;

// Missing translations fall back to French. "{name}" placeholders are replaced in every language.
export function translate(locale: Locale, fr: string, vars?: TranslateVars): string {
  let text = fr;
  if (locale !== "fr") {
    const pair = DICTIONARY.get(fr);
    if (pair) text = locale === "en" ? pair[0] : pair[1];
  }
  if (vars) text = text.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
  return text;
}

export function makeT(locale: Locale): TFunction {
  return (fr, vars) => translate(locale, fr, vars);
}
