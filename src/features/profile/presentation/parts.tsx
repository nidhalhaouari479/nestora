"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, ChevronRight, X } from "lucide-react";
import { Wordmark } from "@/shared/presentation/components/BrandMark";
import { useT } from "@/shared/i18n/client";
import { usePhotoUrl } from "@/features/verification/application/verification";

// Shared pieces of the Profil V4 screens (AlmaDwell_Student_App_Audit.html, renderProfileV4).

// Main title of a tab (« Profil », « Wallet ») with the AlmaDwell wordmark.
export function MainHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <header className="profile-mainhead">
      <div>
        <h1>{title}</h1>
        {sub && <p className="pv2-sub">{sub}</p>}
      </div>
      <Wordmark className="profile-wordmark" />
    </header>
  );
}

// Sub-page header: « ← Profil », wordmark, title and optional subtitle.
export function SubHead({ title, sub, back = "/profil", backLabel }: { title: string; sub?: string; back?: string; backLabel?: string }) {
  const t = useT();
  return (
    <header className="profile-subhead">
      <div className="profile-subhead-top">
        <Link href={back} className="profile-back"><ArrowLeft size={16} aria-hidden="true" className="ad-flip" />{backLabel ?? t("Profil")}</Link>
        <Wordmark className="profile-wordmark" />
      </div>
      <h1>{title}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

// Row of a grouped list (link or button).
export function MenuRow({ icon, title, sub, href, onClick, tone }: {
  icon?: ReactNode; title: string; sub?: string; href?: string; onClick?: () => void; tone?: "danger";
}) {
  const body = (
    <>
      {icon}
      <div><strong>{title}</strong>{sub && <small>{sub}</small>}</div>
      <ChevronRight size={15} aria-hidden="true" className="ad-flip" />
    </>
  );
  const className = `profile-menu${tone ? ` is-${tone}` : ""}`;
  if (href) return <Link href={href} className={className}>{body}</Link>;
  return <button type="button" className={className} onClick={onClick}>{body}</button>;
}

export function initialsOf(first: string, last: string) {
  return `${first.trim().charAt(0)}${last.trim().charAt(0)}`.toUpperCase() || "AD";
}

// Round avatar: the profile photo (private bucket, signed URL) or the initials.
export function Avatar({ initials, photoPath, className = "" }: { initials: string; photoPath: string | null; className?: string }) {
  const t = useT();
  const url = usePhotoUrl(photoPath);
  return (
    <div className={`profile-avatar ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from a private bucket */}
      {url ? <img src={url} alt={t("Photo de profil")} /> : <span aria-hidden="true">{initials}</span>}
    </div>
  );
}

// Bottom sheet of the prototype (profileSheet): title bar, close button, scrollable body.
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const t = useT();
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);

  return (
    <div className="profile-overlay" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={panel} className="profile-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <span className="profile-sheet-handle" aria-hidden="true" />
        <div className="profile-sheet-bar">
          <strong id={titleId}>{title}</strong>
          <button type="button" className="profile-sheet-close" onClick={onClose} aria-label={t("Fermer")}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="profile-sheet-body">{children}</div>
      </div>
    </div>
  );
}

// Icon + title + text at the top of a sheet form (profile-form-intro).
export function FormIntro({ icon, title, text }: { icon: ReactNode; title: string; text?: string }) {
  return (
    <div className="profile-form-intro">
      <span className="profile-action-icon" aria-hidden="true">{icon}</span>
      <div><h2>{title}</h2>{text && <p>{text}</p>}</div>
    </div>
  );
}

// Centered confirmation of a finished action (profile-logout-dialog + profile-confirm-icon).
export function Done({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="profile-logout-dialog">
      <div className="profile-confirm-icon" aria-hidden="true">{icon}</div>
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

export function Loading() {
  const t = useT();
  return (
    <div className="profile-skeleton" aria-busy="true" aria-label={t("Chargement…")}>
      <span /><span /><span /><span />
    </div>
  );
}

export function SignedOut({ text }: { text: string }) {
  const t = useT();
  return (
    <div className="profile-session">
      <div className="profile-avatar" aria-hidden="true"><span>AD</span></div>
      <h2>{t("Vous n’êtes pas connecté")}</h2>
      <p>{text}</p>
      <Link href="/auth/login" className="profile-btn is-primary">{t("Se connecter")}</Link>
    </div>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div className="profile-session">
      <h2>{t("Impossible de charger votre profil pour le moment.")}</h2>
      <button type="button" className="profile-btn is-outline" onClick={onRetry}>{t("Réessayer")}</button>
    </div>
  );
}

// Inline error / status line under a form.
export function FormMessage({ error, status }: { error?: string | null; status?: string | null }) {
  if (error) return <p className="profile-form-error" role="alert">{error}</p>;
  if (status) return <p className="profile-form-ok" role="status">{status}</p>;
  return null;
}
