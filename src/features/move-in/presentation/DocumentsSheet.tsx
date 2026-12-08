"use client";

import { useState } from "react";
import Link from "next/link";
import { useT } from "@/shared/i18n/client";
import { documentUrl } from "../application/move-in";
import { dossierDocuments, type Journey, type MoveDocument, type MoveDossier } from "../domain/journey";
import { MoveIcon, PropertySummary, Sheet } from "./parts";

// "Mes documents": every file of the dossier the student can open.
export function DocumentsSheet({ dossier, journey, onClose }: { dossier: MoveDossier; journey: Journey; onClose: () => void }) {
  const t = useT();
  const docs = dossierDocuments(dossier, journey);
  const [failed, setFailed] = useState<string | null>(null);

  async function open(doc: MoveDocument) {
    setFailed(null);
    // Opened before the await so the browser does not block the new tab.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const url = await documentUrl(doc);
    if (!url) {
      tab?.close();
      setFailed(doc.key);
      return;
    }
    if (tab) tab.location.href = url;
    else window.location.assign(url);
  }

  return (
    <Sheet title={t("Mes documents")} onClose={onClose}>
      <div className="mv-doc-panel">
        <p>{t("Les fichiers associés à ce dossier.")}</p>
        <PropertySummary dossier={dossier} />
        <div className="mv-doc-count">{docs.length === 1 ? t("1 document disponible") : t("{n} documents disponibles", { n: docs.length })}</div>
        {docs.length ? docs.map((doc) => (
          <div key={doc.key} className="mv-doc-file">
            <span className="mv-doc-icon"><MoveIcon name="file" /></span>
            <div>
              <strong>{t(doc.title, doc.titleVars)}</strong>
              <small>{doc.href ? t(doc.detail) : doc.detail}</small>
              {failed === doc.key && <small className="mv-error" role="alert">{t("Ce document n’est pas encore disponible.")}</small>}
            </div>
            {doc.href ? (
              <Link className="mv-download" href={doc.href}><MoveIcon name="eye" /><span>{t("Consulter")}</span></Link>
            ) : (
              <button type="button" className="mv-download" onClick={() => void open(doc)} aria-label={t("Télécharger {title}", { title: t(doc.title, doc.titleVars) })}>
                <MoveIcon name="download" /><span>{t("Télécharger")}</span>
              </button>
            )}
          </div>
        )) : (
          <div className="mv-doc-empty">
            <MoveIcon name="file" />
            <strong>{t("Aucun document disponible")}</strong>
            <p>{t("Les fichiers ajoutés à votre dossier apparaîtront ici.")}</p>
          </div>
        )}
        <button type="button" className="mv-action outline" onClick={onClose}>{t("Fermer")}</button>
      </div>
    </Sheet>
  );
}
