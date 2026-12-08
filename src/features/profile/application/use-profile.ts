"use client";

import { useCallback, useEffect, useState } from "react";
import { loadMyHousing, type MyCase, type MyHousing } from "@/features/housing/application/my-housing";
import { loadVerificationStatus, stateOf, type VerificationStatus } from "@/features/verification/application/verification";
import { loadAccountRequests, type AccountRequests } from "./account";
import { loadProfile, loadUniversities, type StudentProfile, type University } from "./profile";

// Everything the Profil screens draw, read with the student's own session.

// Status of a requirement, as in the prototype: ok / missing / pending / fix.
export type RequirementState = "ok" | "missing" | "pending" | "fix";
export type ProfileOverall = RequirementState;

export type ProfileData = {
  profile: StudentProfile;
  verification: VerificationStatus | null;
  universities: University[];
  university: University | null;
  housing: MyHousing | null;
  requests: AccountRequests | null;
};

export type ProfileState =
  | { status: "loading" } | { status: "anonymous" } | { status: "error" }
  | { status: "ready"; data: ProfileData };

export function identityState(data: ProfileData): RequirementState {
  const state = stateOf(data.verification?.identity ?? null);
  return state === "approved" ? "ok" : state === "pending" ? "pending" : state === "rejected" ? "fix" : "missing";
}

export function contactState(data: ProfileData): RequirementState {
  return (data.verification?.phone.verified ?? data.profile.is_phone_verified) ? "ok" : "missing";
}

// Same priority as profileState(): a correction first, then what is missing, then what is waiting.
export function overallState(data: ProfileData): ProfileOverall {
  const states = [identityState(data), contactState(data)];
  if (states.includes("fix")) return "fix";
  if (states.includes("missing")) return "missing";
  if (states.includes("pending")) return "pending";
  return "ok";
}

// Required checks done (identity + phone), drawn as the ring around the avatar.
export function requiredDone(data: ProfileData) {
  return [identityState(data), contactState(data)].filter((state) => state === "ok").length;
}

// Rental files still in progress (Dossiers actifs).
export function activeCases(housing: MyHousing | null): MyCase[] {
  return (housing?.cases ?? []).filter((item) => item.status !== "closed" && item.status !== "cancelled");
}

export function useProfileData() {
  const [state, setState] = useState<ProfileState>({ status: "loading" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const profile = await loadProfile();
        if (!profile) {
          if (alive) setState({ status: "anonymous" });
          return;
        }
        const [universities, housing, verification, requests] = await Promise.all([
          loadUniversities().catch(() => [] as University[]),
          loadMyHousing().catch(() => null),
          loadVerificationStatus().catch(() => null),
          loadAccountRequests().catch(() => null),
        ]);
        const university = universities.find((item) => item.id === profile.university_id) ?? null;
        if (alive) setState({ status: "ready", data: { profile, verification, universities, university, housing, requests } });
      } catch {
        if (alive) setState({ status: "error" });
      }
    })();
    return () => { alive = false; };
  }, [version]);

  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  return { state, refresh };
}
