/* eslint-disable @next/next/no-img-element */

// AlmaDwell logo (graduation-cap house). "full" adds the AlmaDwell lettering under the mark.
export function BrandMark({ size = "md", variant = "mark" }: { size?: "sm" | "md" | "lg"; variant?: "mark" | "full" }) {
  const sizes = { sm: 40, md: 96, lg: 112 };
  const px = sizes[size];
  if (variant === "full") {
    return <img src="/brand/almadwell-logo.png" alt="AlmaDwell" width={px * 1.6} height={px * 1.25} className="brand-logo-full" />;
  }
  return <img src="/brand/almadwell-mark.png" alt="" aria-hidden="true" width={px} height={px} className="brand-logo-mark" />;
}

// Text wordmark used in headers: « Alma » navy + « Dwell » blue (white / cyan on dark surfaces).
export function Wordmark({ onDark = false, className = "" }: { onDark?: boolean; className?: string }) {
  return (
    <span className={`ad-wordmark${onDark ? " on-dark" : ""}${className ? ` ${className}` : ""}`} role="img" aria-label="AlmaDwell">
      <span className="ad-wordmark-alma">Alma</span><span className="ad-wordmark-dwell">Dwell</span>
    </span>
  );
}
