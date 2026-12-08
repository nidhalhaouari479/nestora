"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { HoldState } from "./useHold";

// Loading / signed-out / not found / error screens shared by the option pages.
export function HoldStatusGate({ state, onRetry }: { state: Exclude<HoldState, { status: "ready" }>; onRetry: () => void }) {
  const t = useT();
  if (state.status === "loading") {
    return <p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement de votre option…")}</p>;
  }
  const [text, action] = state.status === "anonymous"
    ? ["Connectez-vous pour retrouver votre option.", <Link key="a" href="/auth" className="hz-action">{t("Se connecter")}</Link>]
    : state.status === "missing"
      ? ["Cette option est introuvable.", <Link key="m" href="/mon-logement/options" className="hz-action">{t("Mes options")}</Link>]
      : ["Impossible de charger votre option pour le moment.", <button key="r" type="button" className="hz-action" onClick={onRetry}>{t("Réessayer")}</button>];
  return (
    <div className="hz-body">
      <section className="hz-empty"><p>{t(text as string)}</p>{action}</section>
    </div>
  );
}
