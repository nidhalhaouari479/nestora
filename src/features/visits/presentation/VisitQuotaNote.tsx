"use client";

import { Gift, Wallet } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { useVisitQuota } from "../application/visit-quota";

// "2 visites gratuites restantes sur 3" or the price of the next visit.
export function VisitQuotaNote() {
  const t = useT();
  const quota = useVisitQuota();
  if (!quota) return null;
  const paid = quota.free_left === 0;

  return (
    <div className={`visit-quota${paid ? " is-paid" : ""}`} role="note">
      {paid ? <Wallet size={20} aria-hidden="true" /> : <Gift size={20} aria-hidden="true" />}
      <p>
        <strong>
          {paid
            ? quota.visit_fee_tnd > 0 ? t("Cette visite est payante : {n} TND", { n: quota.visit_fee_tnd }) : t("Vos visites gratuites sont utilisées")
            : t(quota.free_left > 1 ? "{n} visites gratuites restantes sur {total}" : "{n} visite gratuite restante sur {total}", { n: quota.free_left, total: quota.free_total })}
        </strong>
        <span>{t("Une visite annulée avant le rendez-vous ne compte pas. Une visite effectuée sans louer le logement compte parmi vos {n} visites gratuites.", { n: quota.free_total })}</span>
      </p>
    </div>
  );
}
