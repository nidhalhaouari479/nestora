"use client";

import { useCallback, useEffect, useState } from "react";
import { caseDisplayStatus, loadMyHousing, type MyCase, type MyHold, type MyHousing, type MyVisit } from "./my-housing";

export type HousingState = { status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; data: MyHousing };

// Loads "Mon logement" with the student's browser session; `refresh` reloads after an action.
export function useMyHousing() {
  const [state, setState] = useState<HousingState>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      const data = await loadMyHousing();
      setState(data ? { status: "ready", data } : { status: "anonymous" });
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

export const MAX_ACTIVE_VISITS = 3;

export function isPendingVisit(visit: MyVisit) {
  return visit.status === "requested" || visit.status === "slot_confirmation";
}

export function activeHolds(holds: MyHold[]) {
  return holds.filter((hold) => hold.status === "active" && new Date(hold.expires_at).getTime() > Date.now());
}

// The rental case the student is currently going through (not closed nor cancelled).
export function activeCase(cases: MyCase[]) {
  return cases.find((item) => item.status !== "closed" && item.status !== "cancelled") ?? null;
}

// Move-in opens once the case reaches the move-in step; rent tracking after it.
export function moveInUnlocked(cases: MyCase[]) {
  return cases.some((item) => item.status === "move_in" || item.status === "closed");
}

// The case shown on the « Mon logement » hero: the one in progress, else the latest finished one.
export function heroCase(cases: MyCase[]) {
  return activeCase(cases) ?? cases.find((item) => item.status === "closed" || item.status === "move_in") ?? null;
}

// Move-in journey in 6 steps (prototype « Étape x sur 6 »), derived from the rental case and its payments:
// 1 booking deposit · 2 lease contract · 3 balance payment · 4 arrival · 5 keys · 6 done.
export type MoveProgress = { step: number; status: string; done: boolean };

export function moveProgress(item: MyCase): MoveProgress {
  const balances = (item.payments ?? []).filter((payment) => payment.kind === "balance");
  // caseDisplayStatus: a verified booking payment completes step 1 (same rule as the Emménagement journey).
  switch (caseDisplayStatus(item)) {
    case "open":
    case "payment_review":
      return { step: 1, status: "Paiement en vérification", done: false };
    case "contract":
      if (balances.some((payment) => payment.status === "reconciled")) return { step: 4, status: "Arrivée à confirmer", done: false };
      if (balances.some((payment) => payment.status === "submitted")) return { step: 3, status: "Paiement en vérification", done: false };
      return { step: 2, status: "Contrat en préparation", done: false };
    case "move_in":
      return { step: 5, status: "Arrivée confirmée", done: false };
    case "closed":
      return { step: 6, status: "Dossier finalisé", done: true };
    default:
      return { step: 0, status: "Dossier annulé", done: false };
  }
}

// "22 août" from an ISO date (no time zone shift).
export function shortDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}

// "22, 23 et 24 août" / "31 août et 2 sept." — list of proposed days.
export function listDays(isos: string[]) {
  const labels = [...isos].sort().map(shortDate);
  const sameMonth = labels.every((label) => label.split(" ")[1] === labels[0]?.split(" ")[1]);
  const parts = sameMonth ? labels.map((label, index) => (index < labels.length - 1 ? label.split(" ")[0] : label)) : labels;
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} et ${parts[parts.length - 1]}` : parts[0] ?? "";
}

// "matin" / "après-midi" / "soir" from "HH:MM".
export function dayPart(start: string) {
  const hour = Number.parseInt(start, 10);
  return hour < 12 ? "matin" : hour < 17 ? "après-midi" : "soir";
}
