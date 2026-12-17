# AlmaDwell on Android: PWA and APK (Trusted Web Activity)

The student app is a Progressive Web App. Android users can install it straight from Chrome
(« Installer l'application »), and the same site can be wrapped as an APK / AAB for the Play Store
with [PWABuilder](https://www.pwabuilder.com) as a **Trusted Web Activity** (TWA). The TWA opens the
live site full screen, with no browser bar, so web deploys update the Android app without a new build.

## What is in place

| Piece | Where | Notes |
| --- | --- | --- |
| Manifest | `src/app/manifest.ts` → `/manifest.webmanifest` | `id`, `start_url` and `scope` are `/`, `display: standalone`, portrait, launcher shortcuts |
| Colours | `src/shared/presentation/app-theme.ts` | Status bar / splash colour, shared by the manifest and the root viewport |
| Icons | `public/icons/` | `icon-192/512` (any), `icon-maskable-192/512` (logo inside the 80 % safe zone), `apple-touch-icon` |
| Service worker | `public/sw.js`, registered by `ServiceWorkerRegister` | Production only (`next build && next start`) |
| Offline page | `src/app/offline/page.tsx` | Precached, shown when a page is opened without a connection |
| Connection pill | `NetworkStatus` | « Pas de connexion internet » / « Connexion rétablie » |
| Update prompt | `ServiceWorkerRegister` | « Nouvelle version disponible » → reloads once on the new version |
| Screen transitions | `PageTransition` + `template.tsx` files | React `<ViewTransition>`; skipped by browsers that don't support it |
| Asset Links | `src/app/.well-known/assetlinks.json/route.ts` | Driven by environment variables (below) |

### Caching policy (no private data on the device)

- **Pages**: always fetched from the network and **never cached** (they can contain the student's data). Offline → `/offline`.
- **`/_next/static/*`** (hashed build files): cache first.
- **Public images, icons, brand assets, manifest**: stale-while-revalidate.
- **Everything else**: RSC payloads, `/api/*`, Supabase (API, auth, storage) and any other origin are network only and never cached.

Bump `VERSION` in `public/sw.js` whenever its logic or precache list changes. Installed users then get
the update toast and old caches are deleted on activation. `/sw.js` is served with `Cache-Control: no-cache`
(see `next.config.ts`), so browsers always see the latest worker.

## 1. Deploy over HTTPS

PWA installation, service workers and TWA verification all require HTTPS on the final domain
(e.g. `https://app.almadwell.com`). Check after deploying:

1. `https://<domain>/manifest.webmanifest` returns the manifest.
2. Chrome DevTools → **Application** → *Manifest*: no errors, icons and maskable icons shown.
3. *Service workers*: `/sw.js` is **activated and running**.
4. Lighthouse (mobile) or the PWABuilder report card shows the app as installable.

> The service worker is not registered in `next dev`. To test locally: `npm run build && npm start`,
> then open `http://localhost:3000` (localhost counts as secure).

## 2. Generate the Android package with PWABuilder

1. Open <https://www.pwabuilder.com>, enter `https://<domain>/` and start the analysis.
2. **Package for stores → Android → Generate package**, with these options:
   - **Package ID**: e.g. `com.almadwell.app`. It is permanent once published on Play.
   - **App name** `AlmaDwell`, **Launcher name** `AlmaDwell`.
   - **App version** `1.0.0` / **Version code** `1`. Increase both for every new upload.
   - **Host** `<domain>`, **Start URL** `/`.
   - **Display mode** `standalone`, **Orientation** `portrait`.
   - **Theme / status bar / navigation bar / background colour**: `#edf6fa` (same as the manifest).
   - **Splash screen fade out**: default.
   - **Signing key**: *Create new* the first time. **Keep the generated keystore and its passwords safe**:
     every later update must be signed with the same key.
   - **Fallback behaviour**: *Custom Tabs*.
   - Leave Play Billing, location delegation and Meta Quest **off**. Notification delegation is only
     useful once web push is added.
3. Download the zip. It contains:
   - `app-release-signed.apk`: install directly on a phone for testing.
   - `app-release-bundle.aab`: the file uploaded to Google Play.
   - `assetlinks.json` and `signing-key-info.txt`: package name and SHA-256 fingerprint.
   - `signing.keystore`: store it outside the repository (password manager / secure vault).

## 3. Digital Asset Links (removes the browser bar)

Without a valid `/.well-known/assetlinks.json`, the TWA falls back to a Custom Tab with a URL bar.
The route reads two environment variables, so nothing is hard-coded in the repository:

```bash
ANDROID_PACKAGE_NAME=com.almadwell.app
# Comma-separated SHA-256 fingerprints, e.g. the PWABuilder signing key and, once the app is on Play,
# the « App signing key » from Play Console → Setup → App integrity.
ANDROID_SHA256_CERT_FINGERPRINTS=AB:CD:...:EF,12:34:...:56
```

1. Copy the package name and fingerprint from the PWABuilder `assetlinks.json`.
2. Set both variables on the hosting platform (production environment) and redeploy.
3. Check `https://<domain>/.well-known/assetlinks.json`, then Google's validator:
   `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://<domain>&relation=delegate_permission/common.handle_all_urls`
4. **Google Play App Signing** re-signs the app with Google's key. Add that key's SHA-256 to
   `ANDROID_SHA256_CERT_FINGERPRINTS` (comma-separated) and redeploy. Otherwise the Play version shows a URL bar.

Without the variables the route returns `[]`, which links nothing and has no side effect.

## 4. Test on a phone

```bash
adb install app-release-signed.apk
```

Check: no URL bar, status bar in the app colour, splash with the logo, back gesture navigates inside the app,
airplane mode shows the « Pas de connexion internet » pill and the offline page.

## 5. Publish on Google Play

1. Play Console → create the app → upload `app-release-bundle.aab` (internal testing track first).
2. Store listing: short and full description, 512 × 512 icon (`public/icons/icon-512.png`), feature graphic,
   and phone screenshots taken from a phone with **real, presentable listings** (not test data).
3. After the first upload, add the Play **App signing key** fingerprint (step 3.4).

## Updating

- **Web changes** (pages, styles, features): deploy the site. The installed PWA and the TWA pick them up;
  if `sw.js` changed, students see « Nouvelle version disponible ».
- **New APK/AAB needed only** when the package identity changes: icons, app name, colours, package ID, or a
  Play policy requirement. Regenerate with PWABuilder using the **same keystore** and a higher version code.
- Never change the manifest `id`, `start_url` or `scope` casually: Android uses them to recognise the installed app.

## Push notifications

Students receive their notifications on the phone, even when the app is closed.

**How it works**

1. Website visitors see « Installez l'application AlmaDwell » (Android: native install dialog; iPhone Safari:
   Share → Sur l'écran d'accueil steps). At most once a week after « Plus tard » (`InstallPrompt`).
2. In the installed app, a signed-in student is asked « Activez les notifications » (`PushPrompt`, at most every
   3 days after « Plus tard »). The same switch is in Profil → Notifications (`PushToggle`).
3. Subscribe / unsubscribe (`features/notifications/application/push.ts`) saves the device in
   `push_subscriptions` through the RPCs `push_subscribe` / `push_unsubscribe`. Sign-out unsubscribes the device.
4. Every new row in `notifications` (existing triggers) calls `/api/push/send` through `pg_net`. The route sends
   the push with `web-push` and removes subscriptions the browser dropped (404/410).
5. The service worker's `push` listener shows it; a tap opens the notification's page in the app.

Pushes follow the preferences: visits and options only with « Suivi de mon logement », announcements only
with « Actualités »; account, payment, rent and rental-file messages are always sent.

**Setup (once per environment)**

1. Environment variables (already generated in `.env.local` for local use; copy them to the hosting platform):
   `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:contact@<domain>`, required by
   Apple), `PUSH_WEBHOOK_SECRET`. Never change the VAPID keys afterwards: existing subscriptions would stop working.
2. Apply `supabase/migrations/202612170001_push_notifications.sql` in the Supabase SQL editor.
3. Point the database at the deployed site (same secret as `PUSH_WEBHOOK_SECRET`):

   ```sql
   insert into public.push_settings (id, dispatch_url, secret)
   values (true, 'https://<domain>/api/push/send', '<PUSH_WEBHOOK_SECRET>')
   on conflict (id) do update set dispatch_url = excluded.dispatch_url, secret = excluded.secret;
   ```

   The database must reach this URL, so use the deployed HTTPS site (not localhost).
4. Check: Supabase → `net._http_response` shows the calls (status 200 = sent).

**Platforms**: Android Chrome (website and installed app) and the PWABuilder APK; iPhone only on iOS 16.4+ once the
app is added to the home screen. Push needs the production build (the service worker is off in `next dev`).

## Optional additions

- **Manifest screenshots** (`screenshots` with `form_factor: "narrow"`, 1080 × 2400 PNG in `public/screenshots/`)
  enable Chrome's richer install sheet on Android. Add them once the listings are real.
