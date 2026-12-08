"use client";

import { useState } from "react";
import { FileText } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { RentLine, RentView } from "../application/rent";
import { useRent } from "../application/use-rent";
import { RentEmpty, RentGate, RentHead, RentMonthRow } from "./RentParts";
import { RentDetailSheet } from "./RentSheets";

// "Historique des loyers" / "Mes justificatifs" (prototype renderRentHistory), grouped by year.
export function RentHistoryView({ documents = false }: { documents?: boolean }) {
  const t = useT();
  const { state, retry } = useRent();
  const title = documents ? t("Mes justificatifs") : t("Historique des loyers");
  return (
    <RentGate state={state} retry={retry} title={title}>
      {(view) => <RentHistory view={view} documents={documents} title={title} />}
    </RentGate>
  );
}

function RentHistory({ view, documents, title }: { view: RentView; documents: boolean; title: string }) {
  const t = useT();
  const [detail, setDetail] = useState<RentLine | null>(null);
  const rows = documents ? [view.current, ...view.history].filter((line) => line.documents.length > 0) : view.history;
  const groups = new Map<string, RentLine[]>();
  for (const line of rows) {
    const year = line.month.slice(0, 4);
    groups.set(year, [...(groups.get(year) ?? []), line]);
  }
  const years = [...groups.keys()].sort().reverse();
  return (
    <div className="rent-page">
      <RentHead title={title} sub={documents ? t("Vos pièces de paiement, mois par mois.") : t("Retrouvez vos paiements et leurs statuts.")} />
      {rows.length ? years.map((year) => (
        <section key={year} aria-label={year}>
          <div className="rent-history-year">{year}</div>
          {groups.get(year)!.map((line) => <RentMonthRow key={line.key} line={line} today={view.today} onOpen={setDetail} />)}
        </section>
      )) : (
        <RentEmpty icon={<FileText size={22} />}
          title={documents ? t("Aucun justificatif disponible") : t("Votre historique commence ici")}
          text={documents ? t("Les documents associés à vos paiements apparaîtront ici.")
            : t("Vos prochains loyers apparaîtront au fil de votre location. Le premier mois déjà réglé à l’emménagement n’est pas facturé de nouveau.")} />
      )}
      {detail && <RentDetailSheet line={detail} view={view} onClose={() => setDetail(null)} />}
    </div>
  );
}
