import Link from "next/link";
import { IdCard } from "lucide-react";

// Shown instead of a visit request or an Instant Booking while no identity document was sent.
export function IdentityGate({ action }: { action: "visit" | "booking" }) {
  return (
    <section className="id-gate" role="alert">
      <span className="id-gate-icon" aria-hidden="true"><IdCard size={26} /></span>
      <h2>Vérifie ton identité</h2>
      <p>
        Pour {action === "visit" ? "demander une visite" : "louer ce logement"}, ajoute le numéro et la photo de ta carte d’identité
        (recto et verso) ou de ton passeport. Tu peux continuer dès l’envoi : l’équipe Nestora valide ensuite ton document.
      </p>
      <Link href="/profil/verification#identity" className="primary-button">Vérifier mon identité</Link>
    </section>
  );
}
