"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Building2, Heart, House, UserRound, WalletCards } from "lucide-react";
import { useProfileIncomplete } from "@/features/verification/application/verification";
import { useT } from "@/shared/i18n/client";

const ITEMS = [
  { href: "/explore", label: "Accueil", icon: House, match: ["/explore", "/search", "/logements"] },
  { href: "/mon-logement", label: "Logement", icon: Building2, match: ["/mon-logement", "/options", "/visites"] },
  { href: "/favoris", label: "Favoris", icon: Heart, match: ["/favoris"] },
  { href: "/portefeuille", label: "Wallet", icon: WalletCards, match: ["/portefeuille"] },
  { href: "/profil", label: "Profil", icon: UserRound, match: ["/profil"] },
];

const PROFILE_HREF = "/profil";

function Alert() {
  return <span className="bottom-nav-alert" aria-hidden="true">!</span>;
}

// Floating tab bar: the active tab's icon rises into a round bubble that slides between tabs.
// A « ! » marks the Profil tab while the profile verification is not complete.
export function BottomNav() {
  const pathname = usePathname();
  const t = useT();
  const incomplete = useProfileIncomplete();
  const activeIndex = ITEMS.findIndex(({ match }) => match.some((prefix) => pathname.startsWith(prefix)));
  const ActiveIcon = activeIndex >= 0 ? ITEMS[activeIndex].icon : null;
  const activeAlert = incomplete && ITEMS[activeIndex]?.href === PROFILE_HREF;

  return (
    <nav className="bottom-nav" aria-label={t("Navigation principale")}>
      <div className="bottom-nav-bar" style={{ "--nav-count": ITEMS.length, "--nav-index": Math.max(activeIndex, 0) } as React.CSSProperties}>
        {ActiveIcon && (
          <span className="bottom-nav-indicator" aria-hidden="true">
            <span className="bottom-nav-bump" />
            <span key={activeIndex} className="bottom-nav-bubble"><ActiveIcon size={22} strokeWidth={2} />{activeAlert && <Alert />}</span>
          </span>
        )}
        {ITEMS.map(({ href, label, icon: Icon }, index) => {
          const isActive = index === activeIndex;
          const alert = incomplete && href === PROFILE_HREF;
          return (
            <Link key={href} href={href} className="bottom-nav-item" aria-current={isActive ? "page" : undefined}
              aria-label={alert ? `${t(label)} · ${t("profil à compléter")}` : undefined}>
              <span className="bottom-nav-icon"><Icon size={22} strokeWidth={1.8} aria-hidden="true" />{alert && !isActive && <Alert />}</span>
              <span className="bottom-nav-label">{t(label)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
