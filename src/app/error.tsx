"use client";

import { useEffect } from "react";
import Link from "next/link";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { StatusScreen } from "@/shared/presentation/components/StatusScreen";
import { useT } from "@/shared/i18n/client";

// Fallback when a screen crashes: the student can retry the screen or go back home instead of a blank page.
export default function AppError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <StatusScreen icon={<TriangleAlert size={30} />} title={t("Un problème est survenu")} text={t("Cette page n’a pas pu s’afficher. Réessayez dans un instant.")}>
      <button type="button" className="primary-button" onClick={() => retry()}><RefreshCw size={18} aria-hidden="true" />{t("Réessayer")}</button>
      <Link className="secondary-button" href="/explore">{t("Retour à l’accueil")}</Link>
    </StatusScreen>
  );
}
