"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, MapPin } from "lucide-react";
import { NotificationBell } from "@/features/notifications/presentation/NotificationBell";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { getOnboardingProfile } from "@/features/auth/application/onboarding-storage";

export function HomeGreeting({ universityName }: { universityName: string }) {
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
    <header className="home-greeting">
      <div>
        <p className="home-hello">Bonjour{firstName ? `, ${firstName}` : ""}<span className="home-dot" aria-hidden="true" /></p>
        <Link href="/onboarding/university" className="home-university" aria-label={`Faculté : ${universityName}. Changer de faculté`}>
          <MapPin size={15} strokeWidth={2.4} aria-hidden="true" />
          <span>{universityName}</span>
          <ChevronDown size={16} strokeWidth={2.6} aria-hidden="true" />
        </Link>
      </div>
      <div className="home-actions">
        <NotificationBell />
      </div>
    </header>
  );
}
