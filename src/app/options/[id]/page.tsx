import type { Metadata } from "next";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BottomNav } from "@/shared/presentation/components/BottomNav";
import { getT } from "@/shared/i18n/server";
import { HoldView } from "@/features/holds/presentation/HoldView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return { title: `${t("Mon option")} · AlmaDwell` };
}

// The student's 24 h option (state read from the database).
export default async function HoldPage({ params }: PageProps<"/options/[id]">) {
  const { id } = await params;
  return (
    <AppShell>
      <main className="hz-screen hz-plain">
        <HoldView id={id} />
      </main>
      <BottomNav />
    </AppShell>
  );
}
