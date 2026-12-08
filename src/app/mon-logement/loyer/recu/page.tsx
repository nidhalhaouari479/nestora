import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { RentReceiptView } from "@/features/rent/presentation/RentReceiptView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Confirmation de paiement")} · ${t("Mon loyer")}` };
}

// Printable confirmation of a validated month: ?mois=YYYY-MM (&print=1 opens the print dialog).
export default async function RentReceiptPage({ searchParams }: PageProps<"/mon-logement/loyer/recu">) {
  const query = await searchParams;
  const month = typeof query.mois === "string" && /^\d{4}-\d{2}$/.test(query.mois) ? query.mois : null;
  return (
    <AppShell>
      <main className="rent-screen">
        <RentReceiptView month={month} print={query.print === "1"} />
      </main>
    </AppShell>
  );
}
