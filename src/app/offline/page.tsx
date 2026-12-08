import Link from "next/link";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { getT } from "@/shared/i18n/server";

export default async function OfflinePage() {
  const t = await getT();
  return (
    <main className="grid min-h-dvh place-items-center bg-cream px-8 text-center text-ink">
      <div className="max-w-sm space-y-5">
        <p className="text-2xl"><Wordmark /></p>
        <h1 className="text-3xl font-black">{t("Tu es hors ligne.")}</h1>
        <p className="text-muted">{t("Certaines pages restent disponibles. Reviens quand ta connexion est rétablie.")}</p>
        <Link className="inline-flex rounded-2xl bg-teal px-6 py-4 font-bold text-white" href="/welcome">
          {t("Retour accueil")}
        </Link>
      </div>
    </main>
  );
}
