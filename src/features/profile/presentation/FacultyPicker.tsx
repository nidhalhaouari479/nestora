"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight, GraduationCap, Search, X } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import { useT } from "@/shared/i18n/client";
import type { TFunction } from "@/shared/i18n/translate";
import type { University } from "../application/profile";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function partnerLine(item: University, t: TFunction) {
  return t("Partenaire · −{pct} % pendant {months} mois", { pct: Number(item.partner_discount_pct), months: Number(item.partner_discount_months) });
}

function Thumb({ item }: { item: University }) {
  return (
    <span className="fp-thumb" aria-hidden="true"
      style={item.image_url ? { backgroundImage: `url('${item.image_url}')`, backgroundPosition: item.image_position ?? "center" } : undefined}>
      {!item.image_url && <GraduationCap size={20} />}
      {item.is_partner && <span className="fp-star">★</span>}
    </span>
  );
}

// Searchable list of faculties (radio group), used in a sheet.
export function FacultyList({ universities, value, onChange }: { universities: University[]; value: string; onChange: (id: string) => void }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const results = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return universities;
    return universities.filter((item) => normalize([item.name, item.short_name ?? "", ...(item.areas ?? [])].join(" ")).includes(term));
  }, [universities, query]);

  return (
    <>
      <label className="fp-search">
        <Search size={18} aria-hidden="true" />
        <span className="sr-only">{t("Rechercher une faculté")}</span>
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("Rechercher une faculté")} autoComplete="off" />
      </label>
      <ul className="fp-list" role="radiogroup" aria-label={t("Facultés")}>
        {results.map((item) => {
          const checked = item.id === value;
          return (
            <li key={item.id}>
              <button type="button" role="radio" aria-checked={checked} className={`fp-option${item.is_partner ? " is-partner" : ""}`} onClick={() => onChange(item.id)}>
                <Thumb item={item} />
                <span className="fp-text">
                  <strong>{item.name}</strong>
                  <small className={item.is_partner ? "is-partner" : undefined}>{item.is_partner ? partnerLine(item, t) : item.short_name || (item.areas ?? []).join(" · ") || t("Faculté")}</small>
                </span>
                {checked && <span className="fp-check" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>}
              </button>
            </li>
          );
        })}
        {results.length === 0 && <li className="fp-empty">{t("Aucune faculté trouvée.")}</li>}
      </ul>
    </>
  );
}

// Faculty field: a button that opens a searchable bottom sheet (no native <select>).
export function FacultyPicker({ universities, value, onChange }: { universities: University[]; value: string; onChange: (id: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const selected = universities.find((item) => item.id === value) ?? null;

  function choose(id: string) {
    onChange(id);
    setOpen(false);
  }

  return (
    <div className="pf-field">
      <span>{t("Faculté")}</span>
      <button type="button" className={`fp-trigger${selected ? "" : " is-empty"}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {selected ? <Thumb item={selected} /> : <span className="fp-thumb is-empty" aria-hidden="true"><GraduationCap size={20} /></span>}
        <span className="fp-text">
          <strong>{selected ? selected.name : t("Choisir ma faculté")}</strong>
          <small className={selected?.is_partner ? "is-partner" : undefined}>
            {selected ? (selected.is_partner ? partnerLine(selected, t) : selected.short_name || t("Faculté")) : t("Non renseignée")}
          </small>
        </span>
        <ChevronRight size={18} aria-hidden="true" className="ad-flip" />
      </button>

      {open && (
        <Dialog title={t("Ma faculté")} variant="sheet" onClose={() => setOpen(false)}>
          <button type="button" className="sheet-close" onClick={() => setOpen(false)} aria-label={t("Fermer")}><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text left">{t("Les facultés marquées ★ sont partenaires d’AlmaDwell : réduction sur votre loyer une fois votre faculté vérifiée.")}</p>
          <FacultyList universities={universities} value={value} onChange={choose} />
          {value && <button type="button" className="text-button fp-clear" onClick={() => choose("")}>{t("Retirer ma faculté")}</button>}
        </Dialog>
      )}
    </div>
  );
}
