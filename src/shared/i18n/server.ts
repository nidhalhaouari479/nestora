import { cookies } from "next/headers";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "./locale";
import { makeT, type TFunction } from "./translate";

// Server Components / generateMetadata: the student's language, from the cookie set by the language page.
export async function getLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return isLocale(value) ? value : DEFAULT_LOCALE;
}

export async function getT(): Promise<TFunction> {
  return makeT(await getLocale());
}
