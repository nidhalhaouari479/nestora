"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { IDENTITY_REQUIRED_MESSAGE, useIdentityReady } from "@/features/verification/application/verification";
import { IdentityGate } from "@/features/verification/presentation/IdentityGate";
import { useActiveVisit } from "../application/active-visit";
import { SlotActivity } from "./SlotActivity";
import { VisitQuotaNote } from "./VisitQuotaNote";
import { VISIT_REQUIRED_DAYS, VISIT_SLOTS, upcomingVisitDays, type AvailableSlots, type VisitActivity, type VisitClock, type VisitSlotId } from "../application/visit-dates";

// rescheduleId: the student changes the dates of this existing visit request instead of creating a new one.
type Props = { listingId: string; slug: string; clock: VisitClock; available: AvailableSlots; activity: VisitActivity; rescheduleId?: string };

// One ranked preference: a day and a one-hour slot (one preference per day, as the database requires).
type Pick = { iso: string; slot: VisitSlotId } | null;

const RANK_TITLES = ["{n}. Choisissez votre premier choix", "{n}. Choisissez votre deuxième choix", "{n}. Choisissez votre troisième choix"];

// Day of a YYYY-MM-DD date, read at noon UTC so it never shifts.
const noon = (iso: string) => new Date(`${iso}T12:00:00Z`);

// Prototype « Demander une visite »: three ranked preferences, a 7-day strip, the free slots of the day,
// and the activity around the chosen slot.
export function VisitRequestForm({ listingId, slug, clock, available, activity, rescheduleId }: Props) {
  const t = useT();
  const locale = useIntlLocale();
  const router = useRouter();
  const days = useMemo(() => upcomingVisitDays(clock.today), [clock.today]);
  const activeVisit = useActiveVisit(listingId);
  const identity = useIdentityReady();
  // Fewer free days than required: the student proposes all of them.
  const requiredDays = Math.min(VISIT_REQUIRED_DAYS, days.filter((day) => available[day.iso]?.length).length);
  const [picks, setPicks] = useState<Pick[]>(() => Array.from({ length: requiredDays }, () => null));
  const [rank, setRank] = useState(0);
  const [dayIndex, setDayIndex] = useState(() => Math.max(0, days.findIndex((day) => available[day.iso]?.length)));
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; needsAccount?: boolean; needsIdentity?: boolean } | null>(null);

  const chosen = picks.filter((pick): pick is NonNullable<Pick> => Boolean(pick));
  const alreadyRequested = !rescheduleId && activeVisit === "requested";
  const ready = !alreadyRequested && requiredDays > 0 && chosen.length === requiredDays;
  const day = days[dayIndex];
  const slots = VISIT_SLOTS.filter((item) => available[day?.iso]?.includes(item.id));
  const usedBy = (iso: string) => picks.findIndex((pick, index) => index !== rank && pick?.iso === iso);
  const format = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options }).format(noon(iso));
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

  function choose(slot: VisitSlotId) {
    if (!day) return;
    setFeedback(null);
    const next = picks.map((pick, index) => (index === rank ? { iso: day.iso, slot } : pick));
    setPicks(next);
    const empty = next.findIndex((pick) => !pick);
    if (empty >= 0) setRank(empty);
  }

  async function submit() {
    if (!ready || isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    const proposals = chosen.map((pick) => {
      const slot = VISIT_SLOTS.find((item) => item.id === pick.slot)!;
      return { date: pick.iso, start: slot.start, end: slot.end };
    });
    // Demo listings (Supabase not configured) only preview the flow.
    if (listingId.startsWith("demo-")) {
      router.push("/mon-logement/visites");
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setFeedback({ message: t("Créez votre compte pour envoyer votre demande de visite."), needsAccount: true });
        return;
      }
      if (rescheduleId) {
        // Same checks as a new request (database trigger); the request goes back to "Demandée".
        const { error } = await supabase.rpc("student_reschedule_visit", { p_id: rescheduleId, p_slots: proposals } as never);
        if (error) {
          const known = ["modifiée", "jours", "créneau", "Créneau", "disponible", "Choisis", "Un seul"].some((word) => error.message.includes(word));
          const missing = error.code === "PGRST202" || error.message.includes("student_reschedule_visit");
          setFeedback({ message: missing ? t("Le changement de date n’est pas encore disponible. Réessayez plus tard.") : known ? t(error.message) : t("Impossible d’envoyer vos nouvelles dates. Réessayez dans un instant.") });
          return;
        }
        router.push(`/mon-logement/visites/${rescheduleId}`);
        router.refresh();
        return;
      }
      // preferred_dates and slot_start / slot_end are derived from proposed_slots by the database.
      const { data: created, error } = await supabase.from("visit_requests").insert({
        listing_id: listingId,
        student_id: session.user.id,
        proposed_slots: proposals,
        preferred_dates: proposals.map((item) => item.date),
        slot_start: proposals[0].start,
        slot_end: proposals[0].end,
      } as never).select("id").maybeSingle();
      if (error?.message === "identity_required") {
        setFeedback({ message: t(IDENTITY_REQUIRED_MESSAGE), needsIdentity: true });
        return;
      }
      if (error) {
        const known = ["visites actives", "demande de visite en cours", "jours", "créneau", "Créneau", "dates", "disponible", "Choisis"].some((word) => error.message.includes(word));
        setFeedback({ message: known ? t(error.message) : t("Impossible d’envoyer votre demande. Réessayez dans un instant.") });
        return;
      }
      // Straight to « Suivi de ma visite » (no intermediate « Demande envoyée » page).
      const visitId = (created as { id: string } | null)?.id;
      router.push(visitId ? `/mon-logement/visites/${visitId}` : "/mon-logement/visites");
      router.refresh();
    } catch {
      setFeedback({ message: t("Impossible de joindre le service. Vérifiez votre connexion.") });
    } finally {
      setIsSubmitting(false);
    }
  }

  // Identity document required before any visit request (checked again by the database).
  if (identity === "missing" && !listingId.startsWith("demo-")) return <IdentityGate action="visit" />;

  if (requiredDays === 0) {
    return <section className="hz-empty"><p>{t("Aucun créneau libre pour ce logement dans les 7 prochains jours. Revenez bientôt : de nouveaux créneaux s’ouvrent chaque jour.")}</p></section>;
  }

  const current = picks[rank];
  const remaining = requiredDays - chosen.length;
  return (
    <>
      <section className="vr-prefs" aria-labelledby="vr-pick-title">
        <h2 id="vr-pick-title" className="vr-title">{t(requiredDays === 1 ? "Choisissez votre créneau" : "Choisissez {n} créneaux préférés", { n: requiredDays })}</h2>
        <p className="vr-intro">{t("Un créneau par jour. L’équipe retient la date finale parmi vos préférences, selon la disponibilité du propriétaire.")}</p>
        <div className="vr-priorities" role="group" aria-label={t("Vos préférences")} style={{ "--vr-count": requiredDays } as React.CSSProperties}>
          {picks.map((pick, index) => (
            <button key={index} type="button" className={`vr-priority${index === rank ? " active" : ""}${pick ? " filled" : ""}`} aria-pressed={index === rank} onClick={() => setRank(index)}>
              <small>{t("Choix {n}", { n: index + 1 })}</small>
              {pick ? <><strong>{format(pick.iso, { day: "numeric", month: "short" })}</strong><span>{pick.slot.replace("-", " – ")}</span></> : <span>{t("À sélectionner")}</span>}
            </button>
          ))}
        </div>
        <p className="vr-counter" aria-live="polite">{t("{n} / {total} préférences sélectionnées", { n: chosen.length, total: requiredDays })}</p>
      </section>

      <section className="vr-picker" aria-labelledby="vr-picker-title">
        <div className="vr-picker-head">
          <h3 id="vr-picker-title">{t(RANK_TITLES[rank] ?? "Choix {n}", { n: rank + 1 })}</h3>
          <span>{t("Créneaux disponibles uniquement")}</span>
        </div>
        <div className="vr-dates" role="group" aria-label={t("Jours")}>
          {days.map((item, index) => {
            const count = available[item.iso]?.length ?? 0;
            return (
              <button key={item.iso} type="button" className={`vr-date${index === dayIndex ? " active" : ""}`} aria-pressed={index === dayIndex}
                disabled={!count} onClick={() => setDayIndex(index)} aria-label={`${capital(format(item.iso, { weekday: "long", day: "numeric", month: "long" }))} · ${count ? t(count === 1 ? "{n} créneau" : "{n} créneaux", { n: count }) : t("Complet")}`}>
                <span>{item.isToday ? t("Auj.") : format(item.iso, { weekday: "short" })}</span>
                <strong>{format(item.iso, { day: "numeric" })}</strong>
                <em>{format(item.iso, { month: "short" })}</em>
                <small>{count ? t(count === 1 ? "{n} créneau" : "{n} créneaux", { n: count }) : t("Complet")}</small>
              </button>
            );
          })}
        </div>
        {day && (
          <>
            <p className="vr-slot-label">{capital(format(day.iso, { weekday: "long", day: "numeric", month: "long" }))}<small>{t(slots.length === 1 ? "{n} créneau proposé" : "{n} créneaux proposés", { n: slots.length })}</small></p>
            <div className="vr-slots" role="radiogroup" aria-labelledby="vr-picker-title">
              {slots.map((item) => {
                const other = usedBy(day.iso);
                const selected = current?.iso === day.iso && current.slot === item.id;
                return (
                  <button key={item.id} type="button" role="radio" aria-checked={selected} className={`vr-slot${selected ? " selected" : ""}`}
                    disabled={other >= 0} onClick={() => choose(item.id)}>
                    <span>{item.start} – {item.end}</span>
                    {(other >= 0 || selected) && <small>{other >= 0 ? t("Jour déjà choisi (choix {n})", { n: other + 1 }) : t("Sélectionné")}</small>}
                  </button>
                );
              })}
            </div>
          </>
        )}
        <SlotActivity activity={activity} date={current?.iso ?? null} slot={current?.slot ?? null} />
      </section>

      <VisitQuotaNote />

      <p className="vr-next">
        <strong>{t(rescheduleId ? "Nouvelle confirmation" : "Après l’envoi")}</strong>
        {t(rescheduleId
          ? "Votre ancien rendez-vous est libéré. L’équipe retient une de vos nouvelles dates, qui apparaîtra dans Mon logement."
          : "Le propriétaire examinera vos préférences. Retrouvez le suivi dans Mon logement.")}
      </p>

      {alreadyRequested && (
        <p role="status" className="hz-error">
          {t("Vous avez déjà demandé une visite pour ce logement.")} <Link href="/mon-logement/visites">{t("Mes visites")}</Link>
        </p>
      )}
      {feedback && (
        <p role="alert" className="hz-error">
          {feedback.message} {feedback.needsAccount && <Link href="/auth">{t("Créer mon compte")}</Link>}{feedback.needsIdentity && <Link href="/profil/verification#identity">{t("Vérifier mon identité")}</Link>}
        </p>
      )}

      <footer className="vr-actions">
        <button type="button" className="vr-cta" onClick={submit} disabled={!ready || isSubmitting}>
          {isSubmitting && <Loader2 className="spin-icon" size={17} aria-hidden="true" />}
          {alreadyRequested
            ? t("Visite déjà demandée")
            : remaining > 0
              ? t(remaining === 1 ? "Choisissez encore {n} créneau" : "Choisissez encore {n} créneaux", { n: remaining })
              : rescheduleId ? t("Envoyer mes nouvelles disponibilités") : t(requiredDays === 1 ? "Envoyer mon choix" : "Envoyer mes {n} choix", { n: requiredDays })}
          {ready && <ArrowRight size={17} aria-hidden="true" />}
        </button>
        <Link href={rescheduleId ? `/mon-logement/visites/${rescheduleId}` : `/logements/${slug}`} className="vr-cta outline">{t(rescheduleId ? "Retour à ma visite" : "Retour au logement")}</Link>
      </footer>
    </>
  );
}
