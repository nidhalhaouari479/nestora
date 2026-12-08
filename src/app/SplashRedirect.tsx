"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Total splash duration (ms) before navigating to the welcome page. Keep in sync with the CSS exit animation. */
const SPLASH_DURATION_MS = 1900;

export function SplashRedirect({ href }: { href: string }) {
  const router = useRouter();

  useEffect(() => {
    router.prefetch(href);
    const timer = window.setTimeout(() => router.replace(href), SPLASH_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [router, href]);

  return null;
}
