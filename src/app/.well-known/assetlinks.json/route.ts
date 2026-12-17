// Digital Asset Links for the Android app (Trusted Web Activity built with PWABuilder): proves that the
// APK and this site belong together, so Android opens the app full screen without the browser URL bar.
// Configured by environment, never hard-coded (see docs/ANDROID_TWA.md):
//   ANDROID_PACKAGE_NAME             e.g. com.almadwell.app
//   ANDROID_SHA256_CERT_FINGERPRINTS comma-separated SHA-256 fingerprints (upload key and Play app signing key)
// Without them the list is empty, which links nothing.
export function GET() {
  const packageName = process.env.ANDROID_PACKAGE_NAME?.trim();
  const fingerprints = (process.env.ANDROID_SHA256_CERT_FINGERPRINTS ?? "")
    .split(",")
    .map((value) => value.trim().toUpperCase())
    .filter(Boolean);
  const statements = packageName && fingerprints.length > 0
    ? [{
      relation: ["delegate_permission/common.handle_all_urls"],
      target: { namespace: "android_app", package_name: packageName, sha256_cert_fingerprints: fingerprints },
    }]
    : [];
  return Response.json(statements, { headers: { "Cache-Control": "public, max-age=3600" } });
}
