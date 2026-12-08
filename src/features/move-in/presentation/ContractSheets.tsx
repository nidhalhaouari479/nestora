"use client";

import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { decideContract, documentUrl } from "../application/move-in";
import type { Journey, MoveDossier } from "../domain/journey";
import { MoveIcon, PropertySummary, Sheet } from "./parts";

export type ContractSheetKind = "contract" | "changes" | "request" | null;

async function openFile(path: string) {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  const url = await documentUrl({ key: "contract", kind: "contract", title: "", detail: "", bucket: "contract-documents", path });
  if (!url) {
    tab?.close();
    return false;
  }
  if (tab) tab.location.href = url;
  else window.location.assign(url);
  return true;
}

// Contract version made available by AlmaDwell: read / download, then confirm or ask for changes.
function ContractSheet({ leaseId, journey, onClose, onChanges, onDone }: { leaseId: string | null; journey: Journey; onClose: () => void; onChanges: () => void; onDone: () => Promise<void> }) {
  const t = useT();
  const moveIn = journey.moveIn;
  const doc = moveIn?.contract_document;
  const review = journey.state === "review";
  const [read, setRead] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function open() {
    setError(null);
    if (!doc?.path || !(await openFile(doc.path))) setError(t("Le document n’est pas encore disponible."));
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (!moveIn || busy) return;
    if (!read) {
      setError(t("Confirmez avoir lu cette version du contrat."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await decideContractFor(leaseId, "accepted");
      await onDone();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Une erreur est survenue. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  if (!doc) {
    return (
      <Sheet title={t("Contrat de location")} onClose={onClose}>
        <p className="mv-sheet-text">{t("Le document n’est pas encore disponible.")}</p>
        <button type="button" className="mv-action" onClick={onClose}>{t("Fermer")}</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={review ? t("Confirmer votre contrat") : t("Contrat de location")} onClose={onClose}>
      <div className="mv-contract-file">
        <div className="mv-contract-file-head">
          <span className="mv-contract-file-icon"><MoveIcon name="file" /></span>
          <div><strong>{t("Contrat de location")}</strong><small>{t("Version {n}", { n: moveIn?.contract_version ?? 1 })} · {doc.name}</small></div>
        </div>
        <div className="mv-contract-file-actions">
          <button type="button" onClick={() => void open()}><MoveIcon name="eye" />{t("Consulter")}</button>
          <button type="button" onClick={() => void open()}><MoveIcon name="download" />{t("Télécharger")}</button>
        </div>
      </div>
      {review ? (
        <form onSubmit={confirm} noValidate>
          <label className="mv-check">
            <input type="checkbox" checked={read} onChange={(event) => setRead(event.target.checked)} />
            <span>{t("J’ai lu cette version du contrat et je confirme mon accord sur son contenu.")}</span>
          </label>
          {error && <p className="mv-error" role="alert">{error}</p>}
          <button type="submit" className="mv-action" disabled={busy}>
            {busy ? <Loader2 className="spin-icon" size={16} aria-hidden="true" /> : null}{t("Confirmer le contrat")}<MoveIcon name="check" />
          </button>
          <button type="button" className="mv-contract-changes" onClick={onChanges}>{t("Demander des modifications")}<MoveIcon name="chev" /></button>
          <p className="mv-footnote">{t("Votre accord sera transmis à AlmaDwell pour validation. La signature reste distincte.")}</p>
        </form>
      ) : (
        <>
          {error && <p className="mv-error" role="alert">{error}</p>}
          <div className="mv-review-status">
            {t(journey.state === "contractchanges" ? "Modifications demandées — révision en attente."
              : journey.state === "contractsubmitted" ? "Accord transmis — validation AlmaDwell en attente."
                : "Contrat consultable dans votre dossier.")}
          </div>
          <button type="button" className="mv-action" onClick={onClose}>{t("Fermer")}</button>
        </>
      )}
    </Sheet>
  );
}

function decideContractFor(leaseId: string | null, decision: "accepted" | "changes", message?: string) {
  if (!leaseId) throw new Error("Dossier introuvable.");
  return decideContract(leaseId, decision, message);
}

function ChangesSheet({ leaseId, dossier, journey, onClose, onBack, onDone }: { leaseId: string | null; dossier: MoveDossier; journey: Journey; onClose: () => void; onBack: () => void; onDone: () => Promise<void> }) {
  const t = useT();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (text.trim().length < 5) {
      setError(t("Précisez les modifications souhaitées."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await decideContractFor(leaseId, "changes", text.trim());
      await onDone();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("Une erreur est survenue. Réessayez."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet title={t("Modifications du contrat")} onClose={onClose}>
      <div className="mv-pay-intro">
        <h3>{t("Que souhaitez-vous modifier ?")}</h3>
        <p>{t("Indiquez les éléments à corriger ou les clauses que vous souhaitez proposer. Votre demande ne modifie pas le contrat automatiquement.")}</p>
      </div>
      <PropertySummary dossier={dossier} />
      <form onSubmit={submit} noValidate className="mv-form">
        <label className="mv-label" htmlFor="mv-changes">{t("Votre demande · version {n}", { n: journey.moveIn?.contract_version ?? 1 })}</label>
        <textarea id="mv-changes" className="mv-textarea" placeholder={t("Ex. Préciser une condition de location…")} maxLength={2000} required
          value={text} onChange={(event) => setText(event.target.value)} aria-invalid={Boolean(error)} />
        {error && <p className="mv-error" role="alert">{error}</p>}
        <button type="submit" className="mv-action" disabled={busy}>
          {busy ? <Loader2 className="spin-icon" size={16} aria-hidden="true" /> : null}{t("Envoyer ma demande")}<MoveIcon name="arrow" />
        </button>
      </form>
      <button type="button" className="mv-action outline" onClick={onBack}>{t("Retour au contrat")}</button>
    </Sheet>
  );
}

// The change request sent by the student, or the correction asked by AlmaDwell.
function RequestSheet({ dossier, journey, onClose }: { dossier: MoveDossier; journey: Journey; onClose: () => void }) {
  const t = useT();
  const moveIn = journey.moveIn;
  const correction = journey.state === "correction";
  return (
    <Sheet title={correction ? t("Correction demandée") : t("Ma demande de modification")} onClose={onClose}>
      <div className="mv-review-status">{correction ? t("Un élément de votre dossier nécessite une correction.") : t("En cours de traitement par AlmaDwell")}</div>
      <PropertySummary dossier={dossier} />
      <div className="mv-contract-box">
        <span className="mv-label">{t("Version {n}", { n: moveIn?.contract_decision_version ?? moveIn?.contract_version ?? 1 })}</span>
        <h3>{correction ? t("Message d’AlmaDwell") : t("Modifications souhaitées")}</h3>
        <p className="mv-prewrap">{(correction ? moveIn?.correction_message : moveIn?.contract_change_request) || "—"}</p>
      </div>
      {correction && <p className="mv-footnote">{t("Contactez AlmaDwell pour transmettre les éléments demandés. Une nouvelle version du contrat vous sera proposée.")}</p>}
      <button type="button" className="mv-action" onClick={onClose}>{t("Fermer")}</button>
    </Sheet>
  );
}

export function ContractSheets({ dossier, journey, open, setOpen, refresh }: {
  dossier: MoveDossier; journey: Journey; open: ContractSheetKind; setOpen: (kind: ContractSheetKind) => void; refresh: () => Promise<void>;
}) {
  const leaseId = dossier.lease?.id ?? null;
  const close = () => setOpen(null);
  const done = async () => { setOpen(null); await refresh(); };
  if (open === "contract") return <ContractSheet leaseId={leaseId} journey={journey} onClose={close} onChanges={() => setOpen("changes")} onDone={done} />;
  if (open === "changes") return <ChangesSheet leaseId={leaseId} dossier={dossier} journey={journey} onClose={close} onBack={() => setOpen("contract")} onDone={done} />;
  if (open === "request") return <RequestSheet dossier={dossier} journey={journey} onClose={close} />;
  return null;
}
