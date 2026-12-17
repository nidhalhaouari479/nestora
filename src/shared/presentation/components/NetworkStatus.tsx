"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { useT } from "@/shared/i18n/client";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

// Pill under the status bar: « Pas de connexion internet » while offline, then « Connexion rétablie » for a moment.
export function NetworkStatus() {
  const t = useT();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  const [back, setBack] = useState(false);

  useEffect(() => {
    let timer = 0;
    function onOnline() {
      setBack(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBack(false), 2600);
    }
    function onOffline() {
      window.clearTimeout(timer);
      setBack(false);
    }
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  return (
    <div className="net-status-region" role="status" aria-live="polite">
      {!online ? (
        <span className="net-status is-offline"><WifiOff size={15} aria-hidden="true" />{t("Pas de connexion internet")}</span>
      ) : back ? (
        <span className="net-status is-online"><Wifi size={15} aria-hidden="true" />{t("Connexion rétablie")}</span>
      ) : null}
    </div>
  );
}
