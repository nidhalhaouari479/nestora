"use client";

import Link from "next/link";
import { Layers } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Dialog } from "./Dialog";

// The student already has the maximum number of active options (3). Same layout as SlotsFullDialog.
export function StudentLimitDialog({ limit, onClose }: { limit: number; onClose: () => void }) {
  const t = useT();
  return (
    <Dialog title={t("Vous avez déjà {n} options actives", { n: limit })} onClose={onClose} icon={<Layers size={26} />}>
      <p className="dialog-text">{t("Vous pouvez garder {n} logements en option en même temps.", { n: limit })}</p>
      <div className="hz-slots-full">
        <span>{t("Vos options actives")}</span>
        <strong>{limit} / {limit}</strong>
      </div>
      <p className="dialog-note">{t("Confirmez ou libérez l’une de vos options avant d’en activer une nouvelle.")}</p>
      <button type="button" className="hz-action" onClick={onClose}>{t("J’ai compris")}</button>
      <Link href="/mon-logement/options" className="hz-quiet dialog-link">{t("Voir mes options")}</Link>
    </Dialog>
  );
}
