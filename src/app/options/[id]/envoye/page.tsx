import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { getT } from "@/shared/i18n/server";
import { BookingSent } from "@/features/holds/presentation/BookingSent";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Instant Booking envoyé")} · AlmaDwell` };
}

// Status right after the Instant Booking.
export default async function BookingSentPage({ params }: PageProps<"/options/[id]/envoye">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <BookingSent id={id} />
      </main>
    </AppShell>
  );
}
