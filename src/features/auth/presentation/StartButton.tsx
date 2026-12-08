"use client";

import { type MouseEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { getSelectedUniversity } from "@/features/onboarding/application/universities";
import { useT } from "@/shared/i18n/client";

// "Commencer" : connecté → accueil (ou choix de faculté si non choisie), sinon → connexion.
export function StartButton() {
  const t = useT();
  const router = useRouter();
  const [isChecking, setIsChecking] = useState(false);

  async function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    if (isChecking) return;
    setIsChecking(true);
    let isLoggedIn = false;
    try {
      const { data } = await getSupabaseBrowserClient().auth.getSession();
      isLoggedIn = Boolean(data.session);
    } catch {
      // Supabase non configuré : on considère l'utilisateur comme déconnecté.
    }
    if (isLoggedIn) {
      router.push(getSelectedUniversity() ? "/explore" : "/onboarding/university");
    } else {
      router.push("/auth/login");
    }
  }

  return (
    <a className="primary-button" href="/auth/login" onClick={handleClick} aria-busy={isChecking}>
      {isChecking ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
      {t("Commencer")}
    </a>
  );
}
