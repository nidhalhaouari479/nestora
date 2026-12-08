"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, MapPin, User } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { NotificationBell } from "@/features/notifications/presentation/NotificationBell";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { getOnboardingProfile } from "@/features/auth/application/onboarding-storage";
import { ZoneSheet } from "./ZoneSheet";

type Props = {
  // University chosen by the student (null: nothing chosen yet).
  universityName: string | null;
  zones: string[];
};

// Accueil header: AlmaDwell wordmark, bell, profile, "Bonjour <prénom>" and the area selector.
export function HomeHeader({ universityName, zones }: Props) {
  const t = useT();
  const [firstName, setFirstName] = useState<string | null>(null);
  const [zoneOpen, setZoneOpen] = useState(false);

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
          <NotificationBell />
          <Link href="/profil" className="dc-round" aria-label={t("Mon profil")}><User size={19} aria-hidden="true" /></Link>
        </div>
      </header>
      <p className="dc-greet">{firstName ? `${t("Bonjour")} ${firstName}` : t("Bienvenue chez AlmaDwell")}</p>
      <button type="button" className="dc-context" onClick={() => setZoneOpen(true)} aria-haspopup="dialog">
        <MapPin size={17} aria-hidden="true" />
        <span>
          {t("Toutes les zones")}
          {universityName && <small>{universityName} · {t("établissement du profil")}</small>}
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </button>
      {zoneOpen && <ZoneSheet zones={zones} current="" onClose={() => setZoneOpen(false)} />}
    </>
  );
}
