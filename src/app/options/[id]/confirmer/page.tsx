import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { ConfirmChoice } from "@/features/holds/presentation/ConfirmChoice";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Confirmer le logement")} · AlmaDwell` };
}

// Choose Instant Booking or a visit (prototype flow « path »).
export default async function ConfirmHoldPage({ params }: PageProps<"/options/[id]/confirmer">) {
  const [{ id }, t] = await Promise.all([params, getT()]);
  return (
    <AppShell>
      <main className="hz-screen hz-plain hz-hold-page hz-path-page">
        <header className="hz-hold-bar">
          <Link className="hz-round" href={`/options/${id}`} aria-label={t("Retour")}><ChevronLeft size={21} aria-hidden="true" /></Link>
          <p>{t("Confirmer le logement")}</p>
          <span aria-hidden="true" />
        </header>
        <ConfirmChoice id={id} />
      </main>
    </AppShell>
  );
}
