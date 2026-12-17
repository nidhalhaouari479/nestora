"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, GraduationCap } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { LanguageButton } from "@/shared/presentation/components/LanguageButton";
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
