"use client";

import { useEffect, useRef, useState } from "react";
import { BellRing, Check } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { useT } from "@/shared/i18n/client";
import { getPushState, isStandalone, subscribeUser, syncPushSubscription } from "../application/push";

const SNOOZE_KEY = "almadwell:push-prompt-at";
const SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;
const DELAY_MS = 2500;

function snoozed() {
  try {
    return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
}

// In the installed app, a signed-in student who has not answered yet is asked to turn on notifications
// (every 3 days at most after « Plus tard »). When the permission is already granted, this device is
// silently kept subscribed and linked to the signed-in account (also in the browser).
export function PushPrompt() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scheduled = useRef(false);

  useEffect(() => {
    let alive = true;
    let timer = 0;
    const supabase = getSupabaseBrowserClient();

    async function check() {
      try {
        const state = await getPushState();
        if (!alive) return;
        if (state === "on" || state === "off") {
          await syncPushSubscription();
          return;
        }
        if (state !== "default" || scheduled.current || !isStandalone() || snoozed()) return;
        const { data: { session } } = await supabase.auth.getSession();
        if (!session || !alive) return;
        scheduled.current = true;
        timer = window.setTimeout(() => setOpen(true), DELAY_MS);
      } catch {
        // Push unavailable (migration not applied, offline…): the app works without it.
      }
    }

    void check();
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN") void check();
    });
    return () => {
      alive = false;
      window.clearTimeout(timer);
      data.subscription.unsubscribe();
    };
  }, []);

  if (!open) return null;

  function later() {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now()));
    } catch {
      // Private mode: asked again next launch.
    }
    setOpen(false);
  }

  async function enable() {
    setBusy(true);
    setError(null);
    try {
      const state = await subscribeUser();
      if (state === "on") {
        setDone(true);
        window.setTimeout(() => setOpen(false), 1400);
      } else {
        // Refused in the system dialog: the browser will not ask again, nothing more to show.
        setOpen(false);
      }
    } catch (cause) {
      setError(t(cause instanceof Error ? cause.message : "Les notifications push sont indisponibles pour le moment."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog variant="sheet" title={done ? t("Notifications activées") : t("Activez les notifications")} onClose={later}
      icon={<span className="push-prompt-icon">{done ? <Check size={30} /> : <BellRing size={30} />}</span>}>
      <p className="dialog-text">
        {done
          ? t("Vous serez prévenu sur ce téléphone à chaque étape importante.")
          : t("Soyez prévenu dès qu’une visite est confirmée, qu’une option arrive à échéance ou qu’un paiement est validé.")}
      </p>
      {error && <p className="dialog-text push-prompt-error" role="alert">{error}</p>}
      {!done && (
        <>
          <button type="button" className="primary-button dialog-button" onClick={enable} disabled={busy}>
            <BellRing size={18} aria-hidden="true" />{t("Activer les notifications")}
          </button>
          <button type="button" className="secondary-button dialog-button install-later" onClick={later} disabled={busy}>{t("Plus tard")}</button>
        </>
      )}
    </Dialog>
  );
}
