import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { ConfirmChoice } from "@/features/holds/presentation/ConfirmChoice";
import { HzHeader } from "@/features/housing/presentation/HousingParts";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Confirmer le logement")} · AlmaDwell` };
}

// Choose Instant Booking or a visit.
export default async function ConfirmHoldPage({ params }: PageProps<"/options/[id]/confirmer">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <HzHeader title="Confirmer le logement" back={`/options/${id}`} crumb="Mon option" />
        <ConfirmChoice id={id} />
      </main>
    </AppShell>
  );
}
