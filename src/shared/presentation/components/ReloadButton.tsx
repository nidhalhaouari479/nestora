"use client";

import { RefreshCw } from "lucide-react";

// Reloads the current address: on the offline page, the service worker then serves the real page again.
export function ReloadButton({ label }: { label: string }) {
  return (
    <button type="button" className="primary-button" onClick={() => window.location.reload()}>
      <RefreshCw size={18} aria-hidden="true" />{label}
    </button>
  );
}
