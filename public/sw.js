/* AlmaDwell service worker.
 *
 * Caching rules, chosen so no private data is ever stored on the device:
 *  - Pages (navigations): always network. Without a connection, the precached /offline page is shown.
 *    Page HTML is never cached: it can contain the student's own data.
 *  - /_next/static/*: hashed, immutable build files → cache first.
 *  - Public images, icons, brand assets and the manifest → stale-while-revalidate.
 *  - Everything else (RSC payloads, /api, Supabase and any other origin, non-GET requests) → network only,
 *    never cached.
 *
 * Updates: a new worker waits until the app asks it to take over (the « Mettre à jour » toast posts
 * SKIP_WAITING), then the page reloads once, so a running session never mixes two versions.
 * Push: the server (/api/push/send) sends { title, body, url, tag }; the « push » listener shows it and a tap
 * opens its page in the app.
 *
 * Bump VERSION whenever this file's logic or the precache list changes.
 */
const VERSION = "v4";
const SHELL_CACHE = `almadwell-shell-${VERSION}`;
const STATIC_CACHE = `almadwell-static-${VERSION}`;
const ASSET_CACHE = `almadwell-assets-${VERSION}`;
const KNOWN_CACHES = [SHELL_CACHE, STATIC_CACHE, ASSET_CACHE];
const OFFLINE_URL = "/offline";
const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/badge-96.png",
  "/brand/almadwell-mark.png",
  "/brand/almadwell-logo.png",
];
const MAX_STATIC_ENTRIES = 160;
const MAX_ASSET_ENTRIES = 80;
const PUBLIC_ASSET = /^\/(icons|brand|images)\//;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    await shell.addAll(PRECACHE.map((url) => new Request(url, { cache: "reload" })));
    // The offline page must render without network: also cache the CSS, JS and fonts its HTML references.
    const page = await shell.match(OFFLINE_URL);
    const html = page ? await page.text() : "";
    const files = [...new Set(html.match(/\/_next\/static\/[^"'\s)\\<>]+/g) ?? [])];
    const statics = await caches.open(STATIC_CACHE);
    await Promise.all(files.map((url) => statics.add(url).catch(() => undefined)));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !KNOWN_CACHES.includes(key)).map((key) => caches.delete(key)));
    // Lets page requests start while the worker boots (faster launches).
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});

// ── Push notifications ───────────────────────────────────────────────
self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  event.waitUntil((async () => {
    await self.registration.showNotification(data.title || "AlmaDwell", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      // Small monochrome icon in the Android status bar.
      badge: "/icons/badge-96.png",
      // Same notification id = replaced, never shown twice.
      tag: data.tag,
      data: { url: data.url || "/notifications" },
      vibrate: [80, 40, 80],
    });
    // Open windows refresh the bell badge and the notification list right away.
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of windows) client.postMessage({ type: "PUSH_RECEIVED" });
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/notifications", self.location.origin);
  // Internal pages only.
  const href = url.origin === self.location.origin ? url.href : new URL("/notifications", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
    // Reuse the open app window: go to the page first, then bring it to the front.
    // navigate() fails for a window this worker does not control yet: open a new one instead.
    const target = open ? await open.navigate(href).catch(() => null) : null;
    if (target) {
      await target.focus().catch(() => undefined);
      return;
    }
    await self.clients.openWindow(href);
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  // Other origins (Supabase API and storage, maps…) and the app API: straight to the network.
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigate(event));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE, MAX_STATIC_ENTRIES));
  } else if (PUBLIC_ASSET.test(url.pathname) || url.pathname === "/manifest.webmanifest" || url.pathname === "/favicon.ico") {
    event.respondWith(staleWhileRevalidate(event, ASSET_CACHE, MAX_ASSET_ENTRIES));
  }
  // Anything else falls through to the network untouched.
});

async function navigate(event) {
  try {
    const preloaded = await event.preloadResponse;
    if (preloaded) return preloaded;
    return await fetch(event.request);
  } catch {
    const offline = await caches.match(OFFLINE_URL, { cacheName: SHELL_CACHE });
    return offline ?? Response.error();
  }
}

function cacheable(response) {
  return response && response.ok && response.type === "basic";
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (cacheable(response)) {
    await cache.put(request, response.clone());
    void trim(cache, maxEntries);
  }
  return response;
}

async function staleWhileRevalidate(event, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(event.request);
  const refresh = fetch(event.request).then(async (response) => {
    if (cacheable(response)) {
      await cache.put(event.request, response.clone());
      await trim(cache, maxEntries);
    }
    return response;
  });
  if (cached) {
    event.waitUntil(refresh.catch(() => undefined));
    return cached;
  }
  return refresh;
}

// Keeps a cache bounded: drops the oldest entries first.
async function trim(cache, maxEntries) {
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - maxEntries)).map((key) => cache.delete(key)));
}
