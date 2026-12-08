"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { computeJourney, sortDossiers, tunisToday, type Journey, type MoveDossier } from "../domain/journey";
import { loadMoveIn, type MoveInData } from "./move-in";

export type MoveInState = { status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; data: MoveInData };

// Loads the student's dossiers; `refresh` reloads after an action.
export function useMoveIn() {
  const [state, setState] = useState<MoveInState>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      const data = await loadMoveIn();
      setState(data ? { status: "ready", data: { ...data, dossiers: sortDossiers(data.dossiers) } } : { status: "anonymous" });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const retry = useCallback(() => {
    setState({ status: "loading" });
    void refresh();
  }, [refresh]);

  return { state, refresh, retry };
}

export type Selected = { dossier: MoveDossier; journey: Journey };

// The dossier asked for in the URL, otherwise the first active one.
export function useSelectedDossier(dossiers: MoveDossier[], wanted?: string | null): Selected | null {
  return useMemo(() => {
    const dossier = dossiers.find((item) => item.case_id === wanted) ?? dossiers[0];
    return dossier ? { dossier, journey: computeJourney(dossier, tunisToday()) } : null;
  }, [dossiers, wanted]);
}

export function dossierQuery(caseId: string) {
  return `?dossier=${encodeURIComponent(caseId)}`;
}
