"use client";

import { useEffect, useState } from "react";
import { useT } from "@/shared/i18n/client";
import { SearchBar } from "./SearchBar";

// Accueil: once the hero search scrolls away, a compact header with the search field takes over.
export function StickyDiscoverHeader({ sentinelId }: { sentinelId: string }) {
  const t = useT();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sentinel = document.getElementById(sentinelId);
    if (!sentinel) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0));
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [sentinelId]);

  return (
    <div className={`dc-sticky ${visible ? "is-visible" : ""}`} aria-hidden={!visible} inert={!visible}>
      <p className="dc-sticky-title">{t("Votre nouveau chapitre")}</p>
      <SearchBar className="dc-search compact" />
    </div>
  );
}
