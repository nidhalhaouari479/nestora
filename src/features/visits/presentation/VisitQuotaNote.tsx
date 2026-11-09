"use client";

import { Gift, Wallet } from "lucide-react";
import { useVisitQuota } from "../application/visit-quota";

// "2 visites gratuites restantes sur 3" or the price of the next visit.
export function VisitQuotaNote() {
  const quota = useVisitQuota();
  if (!quota) return null;
  const paid = quota.free_left === 0;

  return (
    <div className={`visit-quota${paid ? " is-paid" : ""}`} role="note">
      {paid ? <Wallet size={20} aria-hidden="true" /> : <Gift size={20} aria-hidden="true" />}
      <p>
        <strong>
          {paid
            ? quota.visit_fee_tnd > 0 ? `Cette visite est payante : ${quota.visit_fee_tnd} TND` : "Tes visites gratuites sont utilisées"
            : `${quota.free_left} visite${quota.free_left > 1 ? "s" : ""} gratuite${quota.free_left > 1 ? "s" : ""} restante${quota.free_left > 1 ? "s" : ""} sur ${quota.free_total}`}
        </strong>
        <span>Une visite annulée avant le rendez-vous ne compte pas. Une visite effectuée sans louer le logement compte parmi tes {quota.free_total} visites gratuites.</span>
      </p>
    </div>
  );
}
