"use client";

import Link from "next/link";
import { IdCard } from "lucide-react";
import { useT } from "@/shared/i18n/client";

// Shown instead of a 24 h option, a visit request or an Instant Booking while no identity document was sent
// (or it was refused): a document waiting for review or verified is enough.
export function IdentityGate({ action }: { action: "visit" | "booking" | "hold" }) {
  const t = useT();
  return (
    <section className="id-gate" role="alert">
      <span className="id-gate-icon" aria-hidden="true"><IdCard size={26} /></span>
      <h2>{t("Vérifiez votre identité")}</h2>
      <p>
        {t(action === "hold"
          ? "Pour activer une option 24 h, ajoutez le numéro et la photo de votre carte d’identité (recto et verso) ou de votre passeport. Vous pouvez continuer dès l’envoi : l’équipe AlmaDwell valide ensuite votre document."
          : action === "visit"
          ? "Pour demander une visite, ajoutez le numéro et la photo de votre carte d’identité (recto et verso) ou de votre passeport. Vous pouvez continuer dès l’envoi : l’équipe AlmaDwell valide ensuite votre document."
          : "Pour louer ce logement, ajoutez le numéro et la photo de votre carte d’identité (recto et verso) ou de votre passeport. Vous pouvez continuer dès l’envoi : l’équipe AlmaDwell valide ensuite votre document.")}
      </p>
      <Link href="/profil/verification#identity" className="primary-button">{t("Vérifier mon identité")}</Link>
    </section>
  );
}
