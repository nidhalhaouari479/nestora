"use client";

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Download, Share, SquarePlus } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { isStandalone } from "@/features/notifications/application/push";
import { useT } from "@/shared/i18n/client";

// Chrome / Edge / Samsung Internet event that allows showing the native install dialog from a button.
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const SNOOZE_KEY = "almadwell:install-prompt-at";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const DELAY_MS = 3000;
// No interruption on the splash, the offline page or while signing in / up.
const QUIET_PATHS = [/^\/$/, /^\/offline/, /^\/auth/, /^\/verify/];

function snoozed() {
  try {
    return Date.now() - Number(localStorage.getItem(SNOOZE_KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
}

function snooze() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
  } catch {
    // Private mode: the prompt may come back next visit.
  }
}

// iPhone / iPad Safari: no install event, the student adds the app from the Share menu.
function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  return ios && !/CriOS|FxiOS|EdgiOS|FBAN|FBAV|Instagram|Line\//i.test(ua);
}

// Website visitors (not the installed app) are invited to install AlmaDwell, once a week at most.
export function InstallPrompt() {
  const t = useT();
  const pathname = usePathname();
  const [installEvent, setInstallEvent] = useState<InstallEvent | null>(null);
  const [mode, setMode] = useState<"android" | "ios" | null>(null);

  useEffect(() => {
    if (isStandalone() || snoozed()) return;
    let timer = 0;
    function onInstallable(event: Event) {
      event.preventDefault(); // keep it for our button instead of Chrome's mini bar
      setInstallEvent(event as InstallEvent);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setMode("android"), DELAY_MS);
    }
    function onInstalled() {
      setMode(null);
      setInstallEvent(null);
    }
    window.addEventListener("beforeinstallprompt", onInstallable);
    window.addEventListener("appinstalled", onInstalled);
    if (isIosSafari()) timer = window.setTimeout(() => setMode("ios"), DELAY_MS);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", onInstallable);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!mode || QUIET_PATHS.some((pattern) => pattern.test(pathname))) return null;

  function close() {
    snooze();
    setMode(null);
  }

  async function install() {
    if (!installEvent) return close();
    await installEvent.prompt();
    const { outcome } = await installEvent.userChoice;
    setInstallEvent(null); // usable once
    setMode(null);
    if (outcome === "dismissed") snooze();
  }

  const icon = <img src="/icons/icon-192.png" alt="" width={64} height={64} className="install-icon" />;

  if (mode === "ios") {
    return (
      <Dialog variant="sheet" title={t("Installez l’application AlmaDwell")} onClose={close} icon={icon}>
        <p className="dialog-text">{t("Ajoutez AlmaDwell à votre écran d’accueil : ouverture en plein écran et notifications de votre logement.")}</p>
        <ol className="install-steps">
          <li><span aria-hidden="true"><Share size={18} /></span>{t("Touchez le bouton Partager de Safari")}</li>
          <li><span aria-hidden="true"><SquarePlus size={18} /></span>{t("Choisissez « Sur l’écran d’accueil »")}</li>
          <li><span aria-hidden="true">✓</span>{t("Touchez « Ajouter »")}</li>
        </ol>
        <button type="button" className="primary-button dialog-button" onClick={close}>{t("J’ai compris")}</button>
      </Dialog>
    );
  }

  return (
    <Dialog variant="sheet" title={t("Installez l’application AlmaDwell")} onClose={close} icon={icon}>
      <p className="dialog-text">{t("Ouverture en un geste depuis votre écran d’accueil, en plein écran, avec les notifications de votre logement.")}</p>
      <button type="button" className="primary-button dialog-button" onClick={install}><Download size={18} aria-hidden="true" />{t("Installer l’application")}</button>
      <button type="button" className="secondary-button dialog-button install-later" onClick={close}>{t("Plus tard")}</button>
    </Dialog>
  );
}
