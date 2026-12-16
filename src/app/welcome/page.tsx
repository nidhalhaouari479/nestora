import Link from "next/link";
import { AppShell } from "@/shared/presentation/components/AppShell";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { getT } from "@/shared/i18n/server";
import { StartButton } from "@/features/auth/presentation/StartButton";

export default async function WelcomePage() {
  const t = await getT();
  return (
    <AppShell>
      <main className="welcome-screen">
        <section className="welcome-hero">
          <p className="welcome-brand"><Wordmark onDark /></p>
          <div className="welcome-heading">
            <span className="photo-badge">{t("Vérifié · Près de ton campus")}</span>
            <h1>{t("Trouve le lieu où ta vie étudiante commence.")}</h1>
          </div>
        </section>
        <section className="welcome-bottom">
          <p>{t("Des logements vérifiés, des prix clairs et un parcours guidé jusqu’à ton emménagement.")}</p>
          <div className="welcome-actions">
            <StartButton />
            <Link className="secondary-button" href="/explore">{t("Explorer sans compte")}</Link>
          </div>
          <Link className="welcome-login" href="/auth/register">{t("Pas encore de compte ?")} <b>{t("Créer un compte")}</b></Link>
          <p className="welcome-language">Français · English · العربية</p>
        </section>
      </main>
    </AppShell>
  );
}
