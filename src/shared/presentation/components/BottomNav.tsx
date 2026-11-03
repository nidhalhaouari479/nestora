"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Heart, House, UserRound } from "lucide-react";

const ITEMS = [
  { href: "/explore", label: "Accueil", icon: House, match: ["/explore", "/search", "/logements"] },
  { href: "/mon-logement", label: "Mon logement", icon: Building2, match: ["/mon-logement", "/options", "/visites"] },
  { href: "/favoris", label: "Favoris", icon: Heart, match: ["/favoris"] },
  { href: "/profil", label: "Profil", icon: UserRound, match: ["/profil"] },
];

// Floating tab bar: the active tab's icon rises into a round bubble that slides between tabs.
export function BottomNav() {
  const pathname = usePathname();
  const activeIndex = ITEMS.findIndex(({ match }) => match.some((prefix) => pathname.startsWith(prefix)));
  const ActiveIcon = activeIndex >= 0 ? ITEMS[activeIndex].icon : null;

  return (
    <nav className="bottom-nav" aria-label="Navigation principale">
      <div className="bottom-nav-bar" style={{ "--nav-count": ITEMS.length, "--nav-index": Math.max(activeIndex, 0) } as React.CSSProperties}>
        {ActiveIcon && (
          <span className="bottom-nav-indicator" aria-hidden="true">
            <span className="bottom-nav-bump" />
            <span key={activeIndex} className="bottom-nav-bubble"><ActiveIcon size={22} strokeWidth={2} /></span>
          </span>
        )}
        {ITEMS.map(({ href, label, icon: Icon }, index) => {
          const isActive = index === activeIndex;
          return (
            <Link key={href} href={href} className="bottom-nav-item" aria-current={isActive ? "page" : undefined}>
              <span className="bottom-nav-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" /></span>
              <span className="bottom-nav-label">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
