"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/shared/i18n/client";
import { FAVORITE_TOAST_EVENT, setFavorite, type FavoriteToastDetail } from "../application/favorites";

// "Logement ajouté aux favoris" / "Logement retiré des favoris · Annuler" after a heart tap.
export function FavoriteToast() {
  const t = useT();
  const [toast, setToast] = useState<FavoriteToastDetail | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    function onToast(event: Event) {
      const detail = (event as CustomEvent<FavoriteToastDetail>).detail;
      window.clearTimeout(timer.current);
      setToast(detail);
      timer.current = window.setTimeout(() => setToast(null), 6500);
    }
    window.addEventListener(FAVORITE_TOAST_EVENT, onToast);
    return () => {
      window.removeEventListener(FAVORITE_TOAST_EVENT, onToast);
      window.clearTimeout(timer.current);
    };
  }, []);

  function undo() {
    if (!toast) return;
    window.clearTimeout(timer.current);
    void setFavorite(toast.listingId, true, false);
    setToast(null);
  }

  return (
    <div className="dc-toast-region" role="status" aria-live="polite">
      {toast && (
        <div className="dc-toast">
          <span>{toast.removed ? t("Logement retiré des favoris") : t("Logement ajouté aux favoris")}</span>
          {toast.removed && <button type="button" onClick={undo}>{t("Annuler")}</button>}
        </div>
      )}
    </div>
  );
}
