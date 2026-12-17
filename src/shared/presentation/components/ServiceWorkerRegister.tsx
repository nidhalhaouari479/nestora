"use client";

import { useEffect, useRef, useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";

// Registers /sw.js (production only) and offers the update when a new version is deployed:
// the new worker waits, the student taps « Mettre à jour », the app reloads once on the new version.
export function ServiceWorkerRegister() {
  const t = useT();
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const accepted = useRef(false);

  useEffect(() => {
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    const sw = navigator.serviceWorker;
    let registration: ServiceWorkerRegistration | null = null;

    // Reload only after the student accepted the update (not when the very first worker takes control).
    function onControllerChange() {
      if (!accepted.current) return;
      accepted.current = false;
      window.location.reload();
    }
    function watch(worker: ServiceWorker | null) {
      worker?.addEventListener("statechange", () => {
        if (worker.state === "installed" && sw.controller) setWaiting(worker);
      });
    }
    function onUpdateFound() {
      watch(registration?.installing ?? null);
    }
    // Installed apps stay open for days: look for a new version each time the app comes back to the foreground.
    function onVisible() {
      if (document.visibilityState === "visible") registration?.update().catch(() => undefined);
    }

    sw.addEventListener("controllerchange", onControllerChange);
    document.addEventListener("visibilitychange", onVisible);
    sw.register("/sw.js", { scope: "/", updateViaCache: "none" }).then((value) => {
      registration = value;
      if (value.waiting && sw.controller) setWaiting(value.waiting);
      watch(value.installing);
      value.addEventListener("updatefound", onUpdateFound);
    }).catch(() => undefined);

    return () => {
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", onVisible);
      registration?.removeEventListener("updatefound", onUpdateFound);
    };
  }, []);

  if (!waiting) return null;

  function update() {
    accepted.current = true;
    waiting?.postMessage({ type: "SKIP_WAITING" });
  }

  return (
    <div className="app-toast app-toast-update" role="status">
      <RefreshCw size={18} aria-hidden="true" />
      <span>{t("Nouvelle version disponible")}</span>
      <button type="button" className="app-toast-action" onClick={update} aria-label={t("Mettre à jour l’application")}>{t("Mettre à jour")}</button>
      <button type="button" className="app-toast-close" onClick={() => setWaiting(null)} aria-label={t("Plus tard")}><X size={16} aria-hidden="true" /></button>
    </div>
  );
}
