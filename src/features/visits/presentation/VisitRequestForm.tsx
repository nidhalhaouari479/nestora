"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, CalendarDays, Loader2 } from "lucide-react";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { IDENTITY_REQUIRED_MESSAGE, useIdentityReady } from "@/features/verification/application/verification";
import { IdentityGate } from "@/features/verification/presentation/IdentityGate";
import { useActiveVisit } from "../application/active-visit";
import { SlotActivity } from "./SlotActivity";
import { VisitQuotaNote } from "./VisitQuotaNote";
import { VISIT_REQUIRED_DAYS, VISIT_SLOTS, formatVisitDate, upcomingVisitDays, type AvailableSlots, type VisitActivity, type VisitClock, type VisitSlotId } from "../application/visit-dates";

// rescheduleId: the student changes the dates of this existing visit request instead of creating a new one.
type Props = { listingId: string; slug: string; clock: VisitClock; available: AvailableSlots; activity: VisitActivity; rescheduleId?: string };

// Selected day (ISO date) → chosen slot, or null while the student has not picked one yet.
type Choices = Record<string, VisitSlotId | null>;

export function VisitRequestForm({ listingId, slug, clock, available, activity, rescheduleId }: Props) {
  const router = useRouter();
  const days = useMemo(() => upcomingVisitDays(clock.today), [clock.today]);
  const activeVisit = useActiveVisit(listingId);
  const identity = useIdentityReady();
  const [choices, setChoices] = useState<Choices>({});
  const [page, setPage] = useState(0);
  const pendingDayRef = useRef<string | null>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  const daysRef = useRef<HTMLDivElement>(null);
  const [daysEdge, setDaysEdge] = useState({ start: true, end: false });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; needsAccount?: boolean; needsIdentity?: boolean } | null>(null);

  // Fewer free days than required: the student proposes all of them.
  const requiredDays = Math.min(VISIT_REQUIRED_DAYS, days.filter((day) => available[day.iso]?.length).length);
  const selected = Object.keys(choices).sort();
  const missingSlots = selected.filter((iso) => !choices[iso]).length;
  const missingDays = requiredDays - selected.length;
  const alreadyRequested = !rescheduleId && activeVisit === "requested";
  const ready = !alreadyRequested && requiredDays > 0 && missingDays === 0 && missingSlots === 0;

  function toggleDay(iso: string) {
    setFeedback(null);
    if (!(iso in choices) && selected.length < requiredDays) pendingDayRef.current = iso;
    setChoices((current) => {
      const next = { ...current };
      if (iso in next) delete next[iso];
      else if (Object.keys(next).length < requiredDays) next[iso] = null;
      return next;
    });
  }

  function chooseSlot(iso: string, slot: VisitSlotId) {
    setFeedback(null);
    setChoices((current) => ({ ...current, [iso]: slot }));
  }

  // Carousel: one panel per selected day, navigated with the arrows or by swiping.
  const lastPage = Math.max(selected.length - 1, 0);
  const currentPage = Math.min(page, lastPage);

  function goTo(index: number) {
    const track = trackRef.current;
    const target = Math.min(Math.max(index, 0), lastPage);
    setPage(target);
    track?.scrollTo({ left: target * track.clientWidth, behavior: "smooth" });
  }

  // The 7-day row scrolls sideways: arrows move it by about three days.
  function scrollDays(direction: 1 | -1) {
    const row = daysRef.current;
    row?.scrollBy({ left: direction * row.clientWidth * 0.8, behavior: "smooth" });
  }

  function onDaysScroll() {
    const row = daysRef.current;
    if (row) setDaysEdge({ start: row.scrollLeft <= 2, end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 2 });
  }

  // Desktop mouse wheel scrolls the day row horizontally.
  useEffect(() => {
    const row = daysRef.current;
    if (!row) return;
    onDaysScroll();
    const onWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) <= Math.abs(event.deltaX) || row.scrollWidth <= row.clientWidth) return;
      event.preventDefault();
      row.scrollBy({ left: event.deltaY });
    };
    row.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("resize", onDaysScroll);
    return () => {
      row.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onDaysScroll);
    };
  }, []);

  function onTrackScroll() {
    const track = trackRef.current;
    if (track && track.clientWidth) setPage(Math.round(track.scrollLeft / track.clientWidth));
  }

  // A newly added day opens its panel so the student can pick its slot right away.
  const selectedKey = selected.join();
  useEffect(() => {
    const day = pendingDayRef.current;
    if (!day) return;
    pendingDayRef.current = null;
    const index = selectedKey.split(",").indexOf(day);
    const track = trackRef.current;
    if (index >= 0 && track) track.scrollTo({ left: index * track.clientWidth, behavior: "smooth" });
  }, [selectedKey]);

  async function submit() {
    if (!ready || isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    const proposals = selected.map((iso) => {
      const slot = VISIT_SLOTS.find((item) => item.id === choices[iso])!;
      return { date: iso, start: slot.start, end: slot.end };
    });
    const confirmation = `/logements/${slug}/visite/envoyee?date=${proposals[0].date}&slot=${choices[proposals[0].date]}&count=${proposals.length}`;

    // Demo listings (Supabase not configured) only preview the flow.
    if (listingId.startsWith("demo-")) {
      router.push(confirmation);
      return;
    }

    try {
      const supabase = getSupabaseBrowserClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setFeedback({ message: "Crée ton compte pour envoyer ta demande de visite.", needsAccount: true });
        return;
      }
      if (rescheduleId) {
        // Same checks as a new request (database trigger); the request goes back to "Demandée".
        const { error } = await supabase.rpc("student_reschedule_visit", { p_id: rescheduleId, p_slots: proposals } as never);
        if (error) {
          const known = ["modifiée", "jours", "créneau", "Créneau", "disponible", "Choisis", "Un seul"].some((word) => error.message.includes(word));
          const missing = error.code === "PGRST202" || error.message.includes("student_reschedule_visit");
          setFeedback({ message: missing ? "Le changement de date n’est pas encore disponible. Réessaie plus tard." : known ? error.message : "Impossible d’envoyer tes nouvelles dates. Réessaie dans un instant." });
          return;
        }
        router.push(`/mon-logement/visites/${rescheduleId}`);
        router.refresh();
        return;
      }
      // preferred_dates and slot_start / slot_end are derived from proposed_slots by the database.
      const { error } = await supabase.from("visit_requests").insert({
        listing_id: listingId,
        student_id: session.user.id,
        proposed_slots: proposals,
        preferred_dates: proposals.map((item) => item.date),
        slot_start: proposals[0].start,
        slot_end: proposals[0].end,
      } as never);
      if (error?.message === "identity_required") {
        setFeedback({ message: IDENTITY_REQUIRED_MESSAGE, needsIdentity: true });
        return;
      }
      if (error) {
        const known = ["visites actives", "demande de visite en cours", "jours", "créneau", "Créneau", "dates", "disponible", "Choisis"].some((word) => error.message.includes(word));
        setFeedback({ message: known ? error.message : "Impossible d’envoyer ta demande. Réessaie dans un instant." });
        return;
      }
      router.push(confirmation);
    } catch {
      setFeedback({ message: "Impossible de joindre le service. Vérifie ta connexion." });
    } finally {
      setIsSubmitting(false);
    }
  }

  // Identity document required before any visit request (checked again by the database).
  if (identity === "missing" && !listingId.startsWith("demo-")) return <IdentityGate action="visit" />;

  return (
    <>
      <section className="visit-block" aria-labelledby="dates-title">
        <div className="choices-head">
          <h2 id="dates-title">Choisis tes jours disponibles <small>({selected.length}/{requiredDays})</small></h2>
          <div className="choices-nav">
            <button type="button" className="choices-arrow" onClick={() => scrollDays(-1)} disabled={daysEdge.start} aria-label="Jours précédents">
              <ArrowLeft size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
            <button type="button" className="choices-arrow" onClick={() => scrollDays(1)} disabled={daysEdge.end} aria-label="Jours suivants">
              <ArrowRight size={16} strokeWidth={2.6} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="date-options" role="group" aria-labelledby="dates-title" ref={daysRef} onScroll={onDaysScroll}>
          {days.map((day) => {
            const full = !available[day.iso]?.length;
            return (
              <button key={day.iso} type="button" className="date-option" aria-pressed={day.iso in choices} onClick={() => toggleDay(day.iso)}
                disabled={full || (!(day.iso in choices) && missingDays === 0)} data-full={full || undefined}
                aria-label={`${day.isToday ? `Aujourd’hui, ${formatVisitDate(day.iso)}` : formatVisitDate(day.iso)}${full ? " — complet" : ""}`}>
                <span>{day.day}</span>
                <strong>{day.date}</strong>
                <span>{full ? "COMPLET" : day.month}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="choices-card" aria-labelledby="choices-title" aria-live="polite">
        <div className="choices-head">
          <h2 id="choices-title">Un créneau pour chaque jour</h2>
          {selected.length > 1 && (
            <div className="choices-nav">
              <button type="button" className="choices-arrow" onClick={() => goTo(currentPage - 1)} disabled={currentPage === 0} aria-label="Jour précédent">
                <ArrowLeft size={16} strokeWidth={2.6} aria-hidden="true" />
              </button>
              <span>{currentPage + 1}/{selected.length}</span>
              <button type="button" className="choices-arrow" onClick={() => goTo(currentPage + 1)} disabled={currentPage === lastPage} aria-label="Jour suivant">
                <ArrowRight size={16} strokeWidth={2.6} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
        {requiredDays === 0 ? (
          <p className="choices-empty">Aucun créneau libre pour ce logement dans les 7 prochains jours. Reviens bientôt : de nouveaux créneaux s’ouvrent chaque jour.</p>
        ) : selected.length === 0 ? (
          <p className="choices-empty">Sélectionne {requiredDays} jour{requiredDays > 1 ? "s" : ""} ci-dessus.</p>
        ) : (
          <ol className="day-slots" ref={trackRef} onScroll={onTrackScroll}>
            {selected.map((iso, index) => {
              const titleId = `slot-${iso}`;
              return (
                <li key={iso} aria-label={`Jour ${index + 1} sur ${selected.length}`}>
                  <p id={titleId}><span>{index + 1}</span>{formatVisitDate(iso)}{!choices[iso] && <em>Choisis un créneau</em>}</p>
                  <div className="slot-options" role="radiogroup" aria-labelledby={titleId}>
                    {VISIT_SLOTS.filter((item) => available[iso]?.includes(item.id)).map((item) => (
                      <button key={item.id} type="button" role="radio" aria-checked={choices[iso] === item.id} className="slot-option"
                        onClick={() => chooseSlot(iso, item.id)}>
                        {item.start} – {item.end}
                      </button>
                    ))}
                  </div>
                  {choices[iso] && <SlotActivity activity={activity} date={iso} slot={choices[iso]!} />}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <VisitQuotaNote />

      <div className="manual-note">
        <CalendarDays size={22} aria-hidden="true" />
        {rescheduleId
          ? <p><strong>Nouvelle confirmation</strong><span>Ton ancien rendez-vous est libéré. Notre équipe retient une de tes nouvelles dates, qui apparaîtra dans Mon logement.</span></p>
          : <p><strong>Confirmation manuelle</strong><span>Notre équipe retient une de tes dates. Le créneau final apparaîtra dans Mon logement.</span></p>}
      </div>

      {alreadyRequested && (
        <p role="status" className="auth-feedback error visit-feedback">
          Tu as déjà demandé une visite pour ce logement. <Link href="/mon-logement">Voir Mon logement</Link>
        </p>
      )}

      {feedback && (
        <p role="alert" className="auth-feedback error visit-feedback">
          {feedback.message} {feedback.needsAccount && <Link href="/auth">Créer mon compte</Link>}{feedback.needsIdentity && <Link href="/profil/verification#identity">Vérifier mon identité</Link>}
        </p>
      )}

      <button type="button" className="primary-button visit-submit" onClick={submit} disabled={!ready || isSubmitting}>
        {isSubmitting && <Loader2 className="spin-icon" size={18} aria-hidden="true" />}
        {alreadyRequested
          ? "Visite déjà demandée"
          : requiredDays === 0
          ? "Aucun créneau disponible"
          : missingDays > 0
          ? `Choisis encore ${missingDays} jour${missingDays > 1 ? "s" : ""}`
          : missingSlots > 0
            ? `Choisis encore ${missingSlots} créneau${missingSlots > 1 ? "x" : ""}`
            : rescheduleId
              ? `Envoyer mes nouvelles disponibilités`
              : `Envoyer mes ${requiredDays} disponibilité${requiredDays > 1 ? "s" : ""}`}
      </button>
    </>
  );
}
