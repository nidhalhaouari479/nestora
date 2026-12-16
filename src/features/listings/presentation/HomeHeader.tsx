"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, ChevronRight, GraduationCap } from "lucide-react";
import { useLocale, useSetLocale, useT } from "@/shared/i18n/client";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/shared/i18n/locale";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { NotificationBell } from "@/features/notifications/presentation/NotificationBell";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { getOnboardingProfile } from "@/features/auth/application/onboarding-storage";

type Props = {
  // University chosen by the student (null: nothing chosen yet).
  universityName: string | null;
};

// Accueil header: AlmaDwell wordmark, bell, profile, "Bonjour <prénom>" and the university (no area choice here).
export function HomeHeader({ universityName }: Props) {
  const t = useT();
  const [firstName, setFirstName] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      let name = getOnboardingProfile()?.firstName || null;
      try {
        const { data } = await getSupabaseBrowserClient().auth.getSession();
        name = (data.session?.user.user_metadata?.first_name as string | undefined) || name;
      } catch {
        // Supabase not configured: keep the locally saved name.
      }
      if (!cancelled) setFirstName(name);
    }
    void load();
    return () => { cancelled = true; };
  }, []);

  return (
    <>
      <header className="dc-top">
        <Wordmark className="dc-top-brand" />
        <div className="dc-top-actions">
          <LanguageButton />
          <NotificationBell />
        </div>
      </header>
      <p className="dc-greet">{firstName ? `${t("Bonjour")} ${firstName}` : t("Bienvenue chez AlmaDwell")}</p>
      <Link href="/onboarding/university" className="dc-context">
        <GraduationCap size={18} aria-hidden="true" />
        <span>
          {universityName ?? t("Choisir mon université")}
          {universityName && <small>{t("établissement du profil")}</small>}
        </span>
        <ChevronRight className="dc-flip" size={17} aria-hidden="true" />
      </Link>
    </>
  );
}

// Flags of the language button: France, United Kingdom, Tunisia (for Arabic).
function Flag({ locale }: { locale: Locale }) {
  const id = `flag${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  if (locale === "fr") {
    return (
      <svg className="dc-flag" viewBox="0 0 3 2" aria-hidden="true">
        <rect width="1" height="2" fill="#0055A4" />
        <rect x="1" width="1" height="2" fill="#fff" />
        <rect x="2" width="1" height="2" fill="#EF4135" />
      </svg>
    );
  }
  if (locale === "en") {
    return (
      <svg className="dc-flag" viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <clipPath id={`${id}-t`}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
        <rect width="60" height="30" fill="#012169" />
        <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}-t)`} stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }
  return (
    <svg className="dc-flag" viewBox="0 0 30 20" aria-hidden="true">
      <rect width="30" height="20" fill="#E70013" />
      <circle cx="15" cy="10" r="5" fill="#fff" />
      <circle cx="15" cy="10" r="3.75" fill="#E70013" />
      <circle cx="15.94" cy="10" r="3" fill="#fff" />
      <path fill="#E70013" d="M13.5 10 L15.054 9.494 L15.055 7.86 L16.016 9.182 L17.57 8.677 L16.61 10 L17.57 11.323 L16.016 10.818 L15.055 12.14 L15.054 10.506 Z" />
    </svg>
  );
}

// Language pill (flag + chevron): opens a small menu with Français / English / العربية.
function LanguageButton() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="dc-lang">
      <button type="button" className="dc-lang-button" aria-label={`${t("Langue de l’application")} · ${LOCALE_NAMES[locale]}`}
        aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <Flag locale={locale} />
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      {open && (
        <ul className="dc-lang-menu" role="menu">
          {LOCALES.map((item) => (
            <li key={item} role="none">
              <button type="button" role="menuitemradio" aria-checked={item === locale}
                lang={item} dir={item === "ar" ? "rtl" : "ltr"}
                onClick={() => { setOpen(false); if (item !== locale) setLocale(item); }}>
                <Flag locale={item} />
                <span>{LOCALE_NAMES[item]}</span>
                {item === locale && <Check size={15} aria-hidden="true" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
