import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getLocale, getT } from "@/shared/i18n/server";
import { INTL_LOCALE } from "@/shared/i18n/locale";
import { getListingBySlug } from "@/features/listings/infrastructure/listings-repository";
import { formatSlot } from "@/features/visits/application/visit-dates";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Demande envoyée")} · AlmaDwell` };
}

const STEPS = [
  { title: "Demande reçue", text: "Vos disponibilités sont enregistrées", state: "done" },
  { title: "Choix de la date", text: "L’équipe retient une de vos dates", state: "current" },
  { title: "Visite confirmée", text: "Adresse et détails dans Mon logement", state: "todo" },
] as const;

export default async function VisitSentPage({ params, searchParams }: PageProps<"/logements/[slug]/visite/envoyee">) {
  const [{ slug }, query, t, locale] = await Promise.all([params, searchParams, getT(), getLocale()]);
  const listing = await getListingBySlug(slug);
  if (!listing) notFound();

  const date = typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : null;
  const slot = typeof query.slot === "string" ? query.slot : null;
  const count = typeof query.count === "string" ? Math.min(Math.max(Number.parseInt(query.count, 10) || 1, 1), 7) : 1;
  const day = date ? new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00Z`)) : null;
  const photo = listing.photos[0];

  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <div className="hz-sent-hero" style={{ backgroundImage: `url('${photo?.url ?? "/images/listings/studio-thumb.jpg"}')`, backgroundPosition: photo?.position }}>
          <span className="hz-sent-check" aria-hidden="true"><Check size={30} strokeWidth={3} /></span>
        </div>
        <div className="hz-sent">
          <span className="hz-kicker">{t("Demande envoyée")}</span>
          <h1>{t("Votre demande de visite est transmise.")}</h1>
          <p>{t("La date finale sera choisie parmi vos disponibilités. Vous recevrez la confirmation dans Mon logement.")}</p>
          <p className="hz-ref">
            {listing.title}
            {count > 1 ? ` · ${t("{n} disponibilités envoyées", { n: count })}` : day ? ` · ${day}${slot ? ` · ${formatSlot(slot)}` : ""}` : ""}
          </p>
          <ol className="hz-steps-list" aria-label={t("La suite")}>
            {STEPS.map((step, index) => (
              <li key={step.title} className={step.state} aria-current={step.state === "current" ? "step" : undefined}>
                <span aria-hidden="true">{step.state === "done" ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
                <span><strong>{t(step.title)}</strong><small>{t(step.text)}</small></span>
              </li>
            ))}
          </ol>
          <Link href="/mon-logement/visites" className="hz-action">{t("Suivre dans Mon logement")}</Link>
          <Link href="/explore" className="hz-action outline">{t("Continuer à explorer")}</Link>
        </div>
      </main>
    </AppShell>
  );
}
