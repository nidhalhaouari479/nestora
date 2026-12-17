"use client";

import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";

// Web Push on this device: subscribe / unsubscribe, saved in Supabase with the student's session
// (RPC push_subscribe / push_unsubscribe, migration 202612170001). The service worker (public/sw.js)
// shows the pushes; the server sends them from /api/push/send.

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushState = "unsupported" | "denied" | "default" | "off" | "on";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = window.atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
  return bytes;
}

// Installed from the home screen (Android PWA / APK, iPhone « Sur l'écran d'accueil »).
export function isStandalone() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// The service worker is registered in production only, so push is unavailable in `next dev`.
async function registration() {
  if (!VAPID_PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

export async function getPushState(): Promise<PushState> {
  const reg = await registration();
  if (!reg) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "default") return "default";
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}

async function hasSession() {
  const { data: { session } } = await getSupabaseBrowserClient().auth.getSession();
  return !!session;
}

// Existing subscription, else a new one. The browser's push service (Google FCM on Android Chrome) sometimes
// refuses the first registration (« push service error »): drop any stale subscription and retry once.
async function createSubscription(reg: ServiceWorkerRegistration) {
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  const options = { userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) };
  try {
    return await reg.pushManager.subscribe(options);
  } catch {
    await new Promise((resolve) => window.setTimeout(resolve, 1200));
    try {
      return await reg.pushManager.subscribe(options);
    } catch {
      throw new Error("Le service de notifications de ce téléphone ne répond pas. Vérifiez la connexion et les services Google, puis réessayez.");
    }
  }
}

async function save(subscription: PushSubscription) {
  const json = subscription.toJSON();
  const { error } = await getSupabaseBrowserClient().rpc("push_subscribe", {
    p_endpoint: subscription.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent,
  } as never);
  if (error) throw new Error("Les notifications push sont indisponibles pour le moment.");
}

// Asks the permission if needed (call from a tap), subscribes this device and links it to the account.
export async function subscribeUser(): Promise<PushState> {
  const reg = await registration();
  if (!reg) return "unsupported";
  if (!(await hasSession())) throw new Error("Connectez-vous pour activer les notifications.");
  const permission = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (permission !== "granted") return permission === "denied" ? "denied" : "default";
  await save(await createSubscription(reg));
  return "on";
}

// Stops pushes on this device (toggle off, or sign-out so the next account never gets them).
export async function unsubscribeUser(): Promise<PushState> {
  const reg = await registration();
  const subscription = await reg?.pushManager.getSubscription();
  if (!subscription) return reg ? "off" : "unsupported";
  if (await hasSession()) {
    await getSupabaseBrowserClient().rpc("push_unsubscribe", { p_endpoint: subscription.endpoint } as never);
  }
  await subscription.unsubscribe();
  return "off";
}

// On each launch / sign-in: when the permission is already granted, make sure this device is subscribed
// and linked to the signed-in account (new login, subscription renewed by the browser…). Never prompts.
export async function syncPushSubscription() {
  const reg = await registration();
  if (!reg || Notification.permission !== "granted" || !(await hasSession())) return;
  await save(await createSubscription(reg));
}
