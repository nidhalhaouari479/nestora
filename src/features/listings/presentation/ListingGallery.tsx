"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, House, Play, Share2, X } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import type { ListingPhoto } from "../domain/listing";
import { FavoriteButton } from "./FavoriteButton";

type Props = {
  listingId: string;
  title: string;
  photos: ListingPhoto[];
  videoUrl?: string | null;
};

// Détail du logement — swipeable photos, dots, "1 / 5" counter, a full-screen viewer and, when the house
// has one, a « Vidéo » button that plays the presentation video full screen.
export function ListingGallery({ listingId, title, photos, videoUrl = null }: Props) {
  const t = useT();
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [viewer, setViewer] = useState(false);
  const [video, setVideo] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);

  function handleScroll() {
    const track = trackRef.current;
    if (track) setIndex(Math.min(photos.length - 1, Math.max(0, Math.round(Math.abs(track.scrollLeft) / track.clientWidth))));
  }

  const goTo = useCallback((next: number) => {
    const target = Math.min(photos.length - 1, Math.max(0, next));
    setIndex(target);
    const track = trackRef.current;
    if (!track) return;
    const rtl = getComputedStyle(track).direction === "rtl";
    track.scrollTo({ left: (rtl ? -1 : 1) * target * track.clientWidth, behavior: "smooth" });
  }, [photos.length]);

  function goBack() {
    const fromApp = document.referrer.startsWith(window.location.origin);
    if (fromApp && window.history.length > 1) router.back();
    else router.push("/explore");
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareNote(t("Lien copié"));
        window.setTimeout(() => setShareNote(null), 1800);
      }
    } catch {
      // Share sheet dismissed.
    }
  }

  return (
    <header className="dc-pd-top" aria-label={t("Photographies du logement")}>
      <div className="dc-pd-gallery">
        {photos.length > 0 ? (
          <div className="dc-pd-track" ref={trackRef} onScroll={handleScroll}>
            {photos.map((photo, photoIndex) => (
              <button key={photo.url + photoIndex} type="button" className="dc-pd-photo" onClick={() => { setIndex(photoIndex); setViewer(true); }}
                aria-label={`${t("Ouvrir la galerie")} · ${photoIndex + 1} / ${photos.length}`}>
                <span role="img" aria-label={photo.alt || title} style={{ backgroundImage: `url('${photo.url}')`, backgroundPosition: photo.position }} />
              </button>
            ))}
          </div>
        ) : (
          <span className="dc-photo-fallback"><House size={34} strokeWidth={1.5} aria-hidden="true" />{t("Photo non disponible")}</span>
        )}
        {photos.length > 1 && (
          <div className="dc-pd-dots">
            {photos.map((photo, photoIndex) => (
              <button key={photo.url + photoIndex} type="button" className="dc-pd-dot" aria-current={photoIndex === index}
                aria-label={t("Photo {n}", { n: photoIndex + 1 })} onClick={() => goTo(photoIndex)}><span /></button>
            ))}
          </div>
        )}
        {videoUrl && (
          <button type="button" className="dc-pd-video-button" onClick={() => setVideo(true)} aria-label={t("Voir la vidéo du logement")}>
            <span aria-hidden="true"><Play size={13} fill="currentColor" /></span>{t("Vidéo")}
          </button>
        )}
        {photos.length > 0 && (
          <button type="button" className="dc-pd-counter" onClick={() => setViewer(true)} aria-label={t("Ouvrir la galerie")}>
            {index + 1} / {photos.length}
          </button>
        )}
      </div>

      <nav className="dc-pd-actions" aria-label={t("Actions sur le logement")}>
        <button type="button" className="dc-pd-circle" onClick={goBack} aria-label={t("Retour")}><ArrowLeft className="dc-flip" size={20} aria-hidden="true" /></button>
        <span className="dc-pd-actions-end">
          <button type="button" className="dc-pd-circle" onClick={share} aria-label={t("Partager")}><Share2 size={19} aria-hidden="true" /></button>
          <FavoriteButton listingId={listingId} className="dc-pd-circle" size={20} />
        </span>
      </nav>
      {shareNote && <span className="dc-pd-share-note" role="status">{shareNote}</span>}

      {/* Portal: inside the header the fixed viewer stayed under the page content (header stacking context). */}
      {viewer && photos.length > 0 && createPortal(
        <PhotoViewer photos={photos} title={title} index={index} onChange={goTo} onClose={() => setViewer(false)} />,
        document.body,
      )}
      {video && videoUrl && createPortal(
        <VideoViewer url={videoUrl} poster={photos[0]?.url} onClose={() => setVideo(false)} />,
        document.body,
      )}
    </header>
  );
}

function PhotoViewer({ photos, title, index, onChange, onClose }: {
  photos: ListingPhoto[]; title: string; index: number; onChange: (index: number) => void; onClose: () => void;
}) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const photo = photos[index];

  const latest = useRef({ index, onChange, onClose });
  useEffect(() => { latest.current = { index, onChange, onClose }; }, [index, onChange, onClose]);

  useEffect(() => {
    closeRef.current?.focus();
    const rtl = document.documentElement.dir === "rtl";
    function onKey(event: KeyboardEvent) {
      const { index: current, onChange: change, onClose: close } = latest.current;
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") change(current + (rtl ? -1 : 1));
      if (event.key === "ArrowLeft") change(current + (rtl ? 1 : -1));
    }
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    swipe.current = { x: event.clientX, y: event.clientY };
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!swipe.current) return;
    const dx = event.clientX - swipe.current.x;
    const dy = event.clientY - swipe.current.y;
    swipe.current = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      const rtl = document.documentElement.dir === "rtl";
      onChange(index + ((dx < 0) !== rtl ? 1 : -1));
    }
  }

  return (
    <div className="dc-viewer" role="dialog" aria-modal="true" aria-label={t("Photos du logement")}>
      <div className="dc-viewer-head">
        <strong>{t("Photos du logement")}</strong>
        <button ref={closeRef} type="button" className="dc-pd-circle" onClick={onClose} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="dc-viewer-stage" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { swipe.current = null; }}>
        <span className="dc-viewer-img" role="img" aria-label={photo.alt || title} style={{ backgroundImage: `url('${photo.url}')` }} />
      </div>
      <div className="dc-viewer-controls">
        <button type="button" onClick={() => onChange(index - 1)} disabled={index === 0} aria-label={t("Photo précédente")}><ArrowLeft className="dc-flip" size={20} aria-hidden="true" /></button>
        <strong aria-live="polite">{index + 1} / {photos.length}</strong>
        <button type="button" onClick={() => onChange(index + 1)} disabled={index === photos.length - 1} aria-label={t("Photo suivante")}><ArrowRight className="dc-flip" size={20} aria-hidden="true" /></button>
      </div>
    </div>
  );
}

// Full-screen player of the presentation video (native controls, plays inline on iOS).
function VideoViewer({ url, poster, onClose }: { url: string; poster?: string; onClose: () => void }) {
  const t = useT();
  const closeRef = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);

  const latestClose = useRef(onClose);
  useEffect(() => { latestClose.current = onClose; }, [onClose]);

  useEffect(() => {
    closeRef.current?.focus();
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") latestClose.current();
    }
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, []);

  return (
    <div className="dc-viewer dc-video-viewer" role="dialog" aria-modal="true" aria-label={t("Vidéo du logement")}>
      <div className="dc-viewer-head">
        <strong>{t("Vidéo du logement")}</strong>
        <button ref={closeRef} type="button" className="dc-pd-circle" onClick={onClose} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
      </div>
      <div className="dc-video-stage">
        {failed
          ? <p className="dc-video-error">{t("Cette vidéo ne peut pas être lue sur votre appareil pour le moment.")}</p>
          : <video src={url} poster={poster} controls autoPlay playsInline preload="metadata" onError={() => setFailed(true)} />}
      </div>
    </div>
  );
}
