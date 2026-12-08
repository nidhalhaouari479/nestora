"use client";

import Link from "next/link";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { dossierQuery, useMoveIn, useSelectedDossier } from "../application/use-move-in";
import { MoveGate, MoveHead, MoveIcon, PropertySummary, formatDay } from "./parts";

// "État des lieux": condition items and inventory recorded by the team for the move-in appointment.
export function ConditionReport({ wanted }: { wanted?: string | null }) {
  const t = useT();
  const locale = useIntlLocale();
  const { state, retry } = useMoveIn();
  const dossiers = state.status === "ready" ? state.data.dossiers : [];
  const selected = useSelectedDossier(dossiers, wanted);
  const query = selected ? dossierQuery(selected.dossier.case_id) : "";
  return (
    <div className="mv-page mv-v3-page">
      <MoveHead back={`/mon-logement/emmenagement/etape/5${query}`} backLabel="Emménagement" title="État des lieux"
        sub={t("Le document de référence de votre remise des clés.")} />
      <MoveGate state={state} retry={retry}>
        {() => {
          const moveIn = selected?.journey.moveIn;
          if (!selected || !moveIn || (!moveIn.condition_items.length && !moveIn.equipment_items.length)) {
            return (
              <div className="mv-empty">
                <div className="mv-emblem"><MoveIcon name="file" /></div>
                <h2>{t("Document d’état des lieux à venir")}</h2>
                <p>{t("L’état des lieux et l’inventaire seront disponibles ici après votre rendez-vous.")}</p>
              </div>
            );
          }
          return (
            <>
              <section className="mv-report-hero">
                <span>{t("Document · dossier")}</span>
                <h2>{t("État des lieux & inventaire")}</h2>
                <p>{moveIn.appointment_date ? t("Constat du {date}", { date: formatDay(moveIn.appointment_date, locale) }) : t("État du logement, mobilier et équipements.")}</p>
              </section>
              <PropertySummary dossier={selected.dossier} />
              {moveIn.condition_items.length > 0 && (
                <section className="mv-report-section">
                  <h3><MoveIcon name="home" />{t("État général")}</h3>
                  {moveIn.condition_items.map((item) => (
                    <div key={item.label} className="mv-report-row">
                      <strong>{item.label}</strong>
                      <span className={`mv-condition${/signaler|noter/i.test(item.value) ? " note" : ""}`}>{item.value || t("À confirmer")}</span>
                      {item.note && <small>{item.note}</small>}
                    </div>
                  ))}
                </section>
              )}
              {moveIn.equipment_items.length > 0 && (
                <section className="mv-report-section">
                  <h3><MoveIcon name="layers" />{t("Mobilier et équipements")}</h3>
                  {moveIn.equipment_items.map((item, index) => (
                    <div key={`${item.label}-${index}`} className="mv-report-row">
                      <strong>{item.qty > 1 ? `${item.label} × ${item.qty}` : item.label}</strong>
                      <span className={`mv-condition${/signaler|noter/i.test(item.condition) ? " note" : ""}`}>{item.condition || t("À confirmer")}</span>
                      {item.note && <small>{item.note}</small>}
                    </div>
                  ))}
                </section>
              )}
              {moveIn.keys_count !== null && moveIn.keys_count > 0 && (
                <section className="mv-report-section">
                  <h3><MoveIcon name="key" />{t("Clés")}</h3>
                  <div className="mv-report-row"><strong>{t("Nombre de clés remises")}</strong><span className="mv-condition">{moveIn.keys_count}</span></div>
                </section>
              )}
              <Link className="mv-action outline" href={`/mon-logement/emmenagement/etape/5${query}`}>{t("Retour à la remise des clés")}</Link>
            </>
          );
        }}
      </MoveGate>
    </div>
  );
}
