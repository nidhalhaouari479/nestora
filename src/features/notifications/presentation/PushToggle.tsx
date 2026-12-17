"use client";

import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/client";
import { getPushState, isStandalone, subscribeUser, unsubscribeUser, type PushState } from "../application/push";

// « Notifications sur ce téléphone » switch (Profil → Notifications): subscribe / unsubscribe this device.
export function PushToggle() {
  const t = useT();
  const [state, setState] = useState<PushState | "loading">("loading");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getPushState().then((value) => { if (alive) setState(value); }).catch(() => { if (alive) setState("unsupported"); });
    return () => { alive = false; };
  }, []);

  async function toggle(on: boolean) {
    setBusy(true);
    setError(null);
    try {
      setState(on ? await subscribeUser() : await unsubscribeUser());
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : "Les notifications push sont indisponibles pour le moment."));
    } finally {
      setBusy(false);
    }
  }

  const hint = state === "on" ? "Activées sur cet appareil, même quand l’application est fermée."
    : state === "denied" ? "Bloquées : autorisez les notifications d’AlmaDwell dans les réglages du téléphone."
      : state === "unsupported"
        ? (isStandalone() ? "Non disponibles sur cet appareil." : "Installez l’application sur votre écran d’accueil pour les recevoir.")
        : "Recevez les alertes de votre logement sur ce téléphone.";

  return (
    <div className="profile-group">
      <label className="profile-menu profile-pref">
        <div>
          <strong>{t("Notifications sur ce téléphone")}</strong>
          <small>{state === "loading" ? "…" : t(hint)}</small>
          {error && <small className="push-toggle-error" role="alert">{error}</small>}
        </div>
        <input type="checkbox" className="profile-toggle" role="switch" checked={state === "on"}
          disabled={busy || state === "loading" || state === "unsupported" || state === "denied"}
          onChange={(event) => toggle(event.target.checked)} />
      </label>
    </div>
  );
}
