"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { useT } from "@/shared/i18n/client";

// Bottom sheet opened from an « Historique » list (prototype « Détail de la visite » / « Détail de l'option »):
// blurred page behind, grabber, small title, round close button. Escape and the backdrop close it.
export function HzSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      // A dialog opened from the sheet (e.g. « Votre décision ») closes first.
      if (event.key === "Escape" && document.querySelectorAll('[aria-modal="true"]').length <= 1) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.documentElement.classList.add("hz-sheet-open");
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.classList.remove("hz-sheet-open");
      previous?.focus();
    };
  }, [onClose]);

  return (
    <div className="hz-sheet-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} className="hz-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <span className="hz-sheet-grabber" aria-hidden="true" />
        <div className="hz-sheet-head">
          <h2 id={titleId}>{t(title)}</h2>
          <button type="button" className="hz-sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={19} aria-hidden="true" /></button>
        </div>
        <div className="hz-sheet-body">{children}</div>
      </div>
    </div>
  );
}
