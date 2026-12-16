"use client";

import { useState } from "react";
import { Info, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { Dialog } from "./Dialog";

// « Comprendre votre option »: the rules of the 24 h option (Options 24 h list and activation screen).
export function HoldRulesSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  return (
    <Dialog title={t("Comprendre votre option")} variant="sheet" onClose={onClose}>
      <button type="button" className="sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      <p className="dialog-text left">{t("Un temps de réflexion gratuit, pas une réservation exclusive.")}</p>
      <ul className="hz-rules">
        <li><strong>{t("24 h de validité.")}</strong> {t("Le logement reste dans votre parcours mais n’est pas bloqué exclusivement pour vous.")}</li>
        <li><strong>{t("3 étudiants maximum")}</strong> {t("peuvent avoir une option sur le même logement. Le premier qui confirme obtient la priorité.")}</li>
        <li><strong>{t("Décision avant H−3.")}</strong> {t("Confirmez ou libérez avant les trois dernières heures.")}</li>
        <li><strong>{t("Expiration sans action :")}</strong> {t("suspension de 48 h pour l’activation de nouvelles options.")}</li>
      </ul>
      <button type="button" className="hz-action" onClick={onClose}>{t("J’ai compris")}</button>
    </Dialog>
  );
}

// Round « i » button of the activation screen.
export function HoldInfoButton() {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="hz-round" onClick={() => setOpen(true)} aria-label={t("Règles de l’option 24 h")}><Info size={18} aria-hidden="true" /></button>
      {open && <HoldRulesSheet onClose={() => setOpen(false)} />}
    </>
  );
}
