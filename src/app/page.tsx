import Link from "next/link";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { BrandMark } from "@/shared/presentation/components/BrandMark";
import { SplashRedirect } from "./SplashRedirect";
import { getT } from "@/shared/i18n/server";

export default async function SplashPage() {
  const t = await getT();
  return (
    <AppShell>
      <main className="splash-screen">
        <div className="splash-brand">
          <BrandMark size="lg" variant="full" />
          <h1 className="sr-only">AlmaDwell</h1>
          <p>{t("Ton prochain chapitre commence ici.")}</p>
        </div>
        <div className="splash-photo" role="img" aria-label={t("Vue sur les maisons blanches et la mer à Tunis")} />
        <Link aria-label={t("Continuer vers la page bienvenue")} href="/welcome" className="splash-link" />
        <SplashRedirect href="/welcome" />
      </main>
    </AppShell>
  );
}
