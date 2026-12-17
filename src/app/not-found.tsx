import Link from "next/link";
import { MapPinOff } from "lucide-react";
import { StatusScreen } from "@/shared/presentation/components/StatusScreen";
import { getT } from "@/shared/i18n/server";

export default async function NotFound() {
  const t = await getT();
  return (
    <StatusScreen icon={<MapPinOff size={30} />} title={t("Page introuvable")} text={t("Ce lien a peut-être expiré ou la page a été déplacée.")}>
      <Link className="primary-button" href="/explore">{t("Retour à l’accueil")}</Link>
    </StatusScreen>
  );
}
