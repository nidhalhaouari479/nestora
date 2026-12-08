"use client";

import { useT } from "@/shared/i18n/client";
import { SubHead } from "@/features/profile/presentation/parts";
import { VerificationView } from "./VerificationView";

// « Ma vérification » page of Profil V4.
export function ProfileVerification() {
  const t = useT();
  return (
    <div className="profile-page">
      <SubHead title={t("Ma vérification")} sub={t("Suivez les informations associées à votre compte.")} />
      <VerificationView />
    </div>
  );
}
