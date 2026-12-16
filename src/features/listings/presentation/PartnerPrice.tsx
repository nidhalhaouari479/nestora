"use client";

import { useIntlLocale, useT } from "@/shared/i18n/client";
import type { Listing } from "../domain/listing";
import { currentPrice, formatAmount } from "../application/listing-format";
import { partnerPrice, usePartnerOffer } from "../application/partner-offer";

type Prices = Pick<Listing, "id" | "priceTnd" | "salePriceTnd">;

// Monthly rent of the house page. Verified partner faculty: new rent in gold, base rent in black.
export function ListingRentPrice({ listing }: { listing: Prices }) {
  const t = useT();
  const intl = useIntlLocale();
  const partner = partnerPrice(usePartnerOffer(), listing);

  if (partner) {
    return (
      <>
        <p className="dc-pd-cost-main is-partner" dir="ltr">
          <span className="dc-partner-star" aria-hidden="true">★</span>{formatAmount(partner.price, intl)} <span>TND / {t("mois")}</span>
        </p>
        <p className="dc-pd-cost-base">
          <s aria-label={t("Au lieu de {prix}", { prix: `${formatAmount(partner.base, intl)} TND` })} dir="ltr">{formatAmount(partner.base, intl)} TND</s>
          <span className="dc-pd-partner-chip">{t("−{pct} % · {months} premiers mois", { pct: partner.pct, months: partner.months })}</span>
        </p>
      </>
    );
  }

  return (
    <>
      <p className="dc-pd-cost-main" dir="ltr">
        {formatAmount(currentPrice(listing), intl)} <span>TND / {t("mois")}</span>
      </p>
      {listing.salePriceTnd !== null && (
        <s className="dc-pd-cost-old" aria-label={t("Au lieu de {prix}", { prix: `${formatAmount(listing.priceTnd, intl)} TND` })}>
          {formatAmount(listing.priceTnd, intl)} TND
        </s>
      )}
    </>
  );
}

// Under the cost rows: the discount already applied for this student, otherwise the generic partner note.
export function PartnerFacultyNote({ listing, fallback }: { listing: Prices; fallback: string | null }) {
  const t = useT();
  const intl = useIntlLocale();
  const partner = partnerPrice(usePartnerOffer(), listing);
  if (partner) {
    return (
      <p className="dc-pd-partner is-applied">
        ★ {t("Votre faculté {faculty} est vérifiée : −{pct} % sur votre loyer pendant les {months} premiers mois, soit {price} TND / mois puis {base} TND.", {
          faculty: partner.faculty, pct: partner.pct, months: partner.months,
          price: formatAmount(partner.price, intl), base: formatAmount(partner.base, intl),
        })}
      </p>
    );
  }
  return fallback ? <p className="dc-pd-partner">★ {fallback}</p> : null;
}
