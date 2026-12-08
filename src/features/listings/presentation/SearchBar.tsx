"use client";

import { type FormEvent, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { useT } from "@/shared/i18n/client";

type Props = {
  defaultValue?: string;
  // Query string of the other active filters, kept when searching.
  filterQuery?: string;
  className?: string;
};

// AlmaDwell search field: magnifier, query, arrow button → /search?q=…
export function SearchBar({ defaultValue = "", filterQuery = "", className = "dc-search" }: Props) {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState(defaultValue);
  const inputId = useId();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new URLSearchParams(filterQuery);
    if (value.trim()) params.set("q", value.trim());
    else params.delete("q");
    const query = params.toString();
    router.push(query ? `/search?${query}` : "/search");
  }

  return (
    <form role="search" className={className} onSubmit={handleSubmit}>
      <Search size={19} className="dc-search-icon" aria-hidden="true" />
      <label className="sr-only" htmlFor={inputId}>{t("Rechercher un logement")}</label>
      <input id={inputId} type="search" placeholder={t("Quartier, ville, type de logement…")} value={value}
        onChange={(event) => setValue(event.target.value)} enterKeyHint="search" />
      <button type="submit" aria-label={t("Rechercher")}><ArrowRight size={19} aria-hidden="true" /></button>
    </form>
  );
}
