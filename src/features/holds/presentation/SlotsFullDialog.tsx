"use client";

import { Hourglass } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { formatDuration, useRemaining } from "../application/holds";
import { Dialog } from "./Dialog";

// The three options of the listing are taken; shows when the first one expires.
export function SlotsFullDialog({ nextExpiry, offsetMs, onClose }: { nextExpiry: string | null; offsetMs: number; onClose: () => void }) {
  const t = useT();
  const remaining = useRemaining(nextExpiry, offsetMs, 30_000);
  return (
    <Dialog title={t("Les 3 options sont déjà actives")} onClose={onClose} icon={<Hourglass size={26} />}>
      <p className="dialog-text">{t("Ce logement est actuellement en option chez trois étudiants.")}</p>
      {nextExpiry && (
        <div className="hz-slots-full">
          <span>{t("Prochaine place susceptible de se libérer dans")}</span>
          <strong>{formatDuration(remaining, true)}</strong>
        </div>
      )}
      <p className="dialog-note">{t("Ce délai correspond à l’option qui expire en premier. La place n’est pas garantie tant qu’elle n’est pas réellement libérée.")}</p>
      <button type="button" className="hz-action" onClick={onClose}>{t("J’ai compris")}</button>
    </Dialog>
  );
}
