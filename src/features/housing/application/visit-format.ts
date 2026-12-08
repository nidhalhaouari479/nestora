// Dates of visits, always in Tunis time and in the student's language (Intl locale from useIntlLocale()).

const TZ = "Africa/Tunis";

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

// "Jeudi 11 décembre"
export function longDay(ms: number, locale: string) {
  return capitalize(new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }).format(ms));
}

// "11 déc."
export function shortDay(ms: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short" }).format(ms);
}

// "Jeudi"
export function weekday(ms: number, locale: string) {
  return capitalize(new Intl.DateTimeFormat(locale, { timeZone: TZ, weekday: "long" }).format(ms));
}

// "11" and "déc" (agenda tiles).
export function dayNumber(ms: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric" }).format(ms);
}

export function monthShort(ms: number, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, month: "short" }).format(ms).replace(".", "");
}

// "8 déc. 2026, 14:30"
export function dateTime(iso: string | number, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

// "1 000 TND"
export function money(amount: number, locale: string) {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 3 }).format(amount)} TND`;
}

// Whole days left before a timestamp (0 on the day itself).
export function daysUntil(ms: number, now = Date.now()) {
  const day = (value: number) => Math.floor((value + 3_600_000) / 86_400_000); // Tunis = UTC+1
  return Math.max(0, day(ms) - day(now));
}

// "11 déc., 14:30" (option deadlines).
export function dayTime(iso: string | number, locale: string) {
  return new Intl.DateTimeFormat(locale, { timeZone: TZ, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}
