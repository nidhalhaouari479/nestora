import { WifiOff } from "lucide-react";
import { StatusScreen } from "@/shared/presentation/components/StatusScreen";
import { ReloadButton } from "@/shared/presentation/components/ReloadButton";
import { getT } from "@/shared/i18n/server";

// Shown by the service worker when a page is opened without a connection (precached at install).
// Only « Réessayer »: any other link would need the network too.
export default async function OfflinePage() {
  const t = await getT();
  return (
    <StatusScreen icon={<WifiOff size={30} />} title={t("Tu es hors ligne.")}
      text={t("Vérifie ta connexion internet, puis réessaie.")}>
      <ReloadButton label={t("Réessayer")} />
    </StatusScreen>
  );
}
