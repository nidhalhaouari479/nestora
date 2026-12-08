import { connection } from "next/server";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { UniversityPicker } from "@/features/onboarding/presentation/UniversityPicker";
import { getUniversities } from "@/features/onboarding/infrastructure/universities-repository";

export default async function UniversityPage() {
  // Order and partner offers are edited in the backoffice: read them on every request, never from a build-time snapshot.
  await connection();
  const universities = await getUniversities();
  return (
    <AppShell>
      <main className="min-h-dvh bg-cream text-ink">
        <UniversityPicker universities={universities} />
      </main>
    </AppShell>
  );
}
