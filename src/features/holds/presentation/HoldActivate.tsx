"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, Loader2, UserRound, UsersRound } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { dayTime } from "@/features/housing/application/visit-format";
import { STUDENT_HOLDS_LIMIT, clockOffset, getHoldOverview, placeHold, type HoldOverview } from "../application/holds";
import { SlotsFullDialog } from "./SlotsFullDialog";
import { StudentLimitDialog } from "./StudentLimitDialog";
import { useIdentityReady } from "@/features/verification/application/verification";
import { IdentityGate } from "@/features/verification/presentation/IdentityGate";

// Consent checkbox and « Activer l’option 24 h ».
export function HoldActivate({ listingId }: { listingId: string }) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; link?: { href: string; label: string } } | null>(null);
  const [full, setFull] = useState<{ nextExpiry: string | null; offset: number } | null>(null);
  const [limitReached, setLimitReached] = useState(false);
  const [overview, setOverview] = useState<HoldOverview | null>(null);
  // Identity document sent (pending or verified) is required, as for a visit (checked again by the database).
  const identity = useIdentityReady();
  const [identityRefused, setIdentityRefused] = useState(false);

  // Live counters: options already on this house (3 max) and this student's options (2 max).
  useEffect(() => {
    let alive = true;
    getHoldOverview(listingId).then((data) => { if (alive) setOverview(data); }, () => undefined);
    return () => { alive = false; };
  }, [listingId]);

  const slotsTotal = Math.min(overview?.slots_total ?? 3, 3);
  const houseCount = overview?.active_count ?? 0;
  const myLimit = overview?.my_limit ?? STUDENT_HOLDS_LIMIT;
  const myCount = overview?.my_active_count ?? 0;
  const alreadyMine = Boolean(overview?.my_hold_id);

  async function activate() {
    if (!accepted || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await placeHold(listingId);
      if (result.ok) {
        router.push(`/options/${result.id}`);
        return;
      }
      if (result.reason === "identity") {
        setIdentityRefused(true);
      } else if (result.reason === "anonymous") {
        setFeedback({ text: t("Créez votre compte pour activer une option 24 h."), link: { href: "/auth", label: t("Créer mon compte") } });
      } else if (result.reason === "suspended") {
        setFeedback({ text: t("Vos nouvelles options sont suspendues jusqu’au {date}.", { date: result.until ? dayTime(result.until, locale) : "—" }) });
      } else if (result.reason === "student_limit") {
        setLimitReached(true);
      } else if (result.reason === "slots_full") {
        const latest = await getHoldOverview(listingId);
        setFull({ nextExpiry: latest?.next_expiry ?? null, offset: latest ? clockOffset(latest.now) : 0 });
      } else {
        setFeedback({ text: result.message ? t(result.message) : t("Impossible d’activer votre option. Réessayez dans un instant.") });
      }
    } catch {
      setFeedback({ text: t("Impossible de joindre le service. Vérifiez votre connexion.") });
    } finally {
      setBusy(false);
    }
  }

  if (identityRefused || (identity === "missing" && !listingId.startsWith("demo-"))) return <IdentityGate action="hold" />;

  return (
    <>
      {overview && (
        <ul className="hz-counters" aria-label={t("Options en cours")}>
          <li className={houseCount >= slotsTotal ? "is-full" : undefined}>
            <UsersRound size={17} aria-hidden="true" />
            <span>{t("{n} / {total} options sur ce logement", { n: houseCount, total: slotsTotal })}</span>
          </li>
          <li className={!alreadyMine && myCount >= myLimit ? "is-full" : undefined}>
            <UserRound size={17} aria-hidden="true" />
            <span>{t("{n} / {total} de vos options actives", { n: myCount, total: myLimit })}</span>
          </li>
        </ul>
      )}

      <label className="hz-consent">
        <input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
        <span className="hz-consent-box" aria-hidden="true"><Check size={15} strokeWidth={3} /></span>
        <span className="hz-consent-copy"><strong>{t("J’ai compris que l’option est non exclusive et que je dois agir avant H−3.")}</strong> <small>{t("Cette confirmation est nécessaire pour activer le compteur.")}</small></span>
      </label>

      {feedback && (
        <p role="alert" className="hz-error">
          {feedback.text} {feedback.link && <Link href={feedback.link.href}>{feedback.link.label}</Link>}
        </p>
      )}

      <div className="hz-hold-sticky">
        <button type="button" className="hz-action" onClick={activate} disabled={!accepted || busy || identity === "checking"}>
          {busy && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}
          {t("Activer l’option 24 h")}
        </button>
        <p className="hz-footnote">{t("Gratuit · aucun paiement requis")}</p>
      </div>

      {limitReached && <StudentLimitDialog limit={myLimit} onClose={() => setLimitReached(false)} />}
      {full && <SlotsFullDialog nextExpiry={full.nextExpiry} offsetMs={full.offset} onClose={() => setFull(null)} />}
    </>
  );
}
