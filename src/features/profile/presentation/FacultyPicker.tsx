"use client";

import { useMemo, useState } from "react";
import { Check, ChevronRight, GraduationCap, Search, X } from "lucide-react";
import { Dialog } from "@/features/holds/presentation/Dialog";
import type { University } from "../application/profile";

function normalize(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function partnerLine(item: University) {
  return `Partenaire · −${Number(item.partner_discount_pct)} % pendant ${item.partner_discount_months} mois`;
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

// Faculty field of the profile: a button that opens a searchable bottom sheet (no native <select>).
export function FacultyPicker({ universities, value, onChange }: { universities: University[]; value: string; onChange: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = universities.find((item) => item.id === value) ?? null;

  const results = useMemo(() => {
    const term = normalize(query.trim());
    if (!term) return universities;
    return universities.filter((item) => normalize([item.name, item.short_name ?? "", ...(item.areas ?? [])].join(" ")).includes(term));
  }, [universities, query]);

  function choose(id: string) {
    onChange(id);
    setOpen(false);
    setQuery("");
  }

  return (
    <div className="pf-field">
      <span>Faculté</span>
      <button type="button" className={`fp-trigger${selected ? "" : " is-empty"}`} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {selected ? <Thumb item={selected} /> : <span className="fp-thumb is-empty" aria-hidden="true"><GraduationCap size={20} /></span>}
        <span className="fp-text">
          <strong>{selected ? selected.name : "Choisir ma faculté"}</strong>
          <small className={selected?.is_partner ? "is-partner" : undefined}>
            {selected ? (selected.is_partner ? partnerLine(selected) : selected.short_name || "Faculté") : "Non renseignée"}
          </small>
        </span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      {open && (
        <Dialog title="Ma faculté" variant="sheet" onClose={() => setOpen(false)}>
          <button type="button" className="sheet-close" onClick={() => setOpen(false)} aria-label="Fermer"><X size={20} aria-hidden="true" /></button>
          <p className="dialog-text left">Les facultés marquées <span className="fp-star-inline">★</span> sont partenaires de Nestora : réduction sur ton loyer une fois ta faculté vérifiée.</p>

          <label className="fp-search">
            <Search size={18} aria-hidden="true" />
            <span className="sr-only">Rechercher une faculté</span>
            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une faculté" autoComplete="off" />
          </label>

          <ul className="fp-list" role="radiogroup" aria-label="Facultés">
            {results.map((item) => {
              const checked = item.id === value;
              return (
                <li key={item.id}>
                  <button type="button" role="radio" aria-checked={checked} className={`fp-option${item.is_partner ? " is-partner" : ""}`} onClick={() => choose(item.id)}>
                    <Thumb item={item} />
                    <span className="fp-text">
                      <strong>{item.name}</strong>
                      <small className={item.is_partner ? "is-partner" : undefined}>{item.is_partner ? partnerLine(item) : item.short_name || (item.areas ?? []).join(" · ") || "Faculté"}</small>
                    </span>
                    {checked && <span className="fp-check" aria-hidden="true"><Check size={16} strokeWidth={3} /></span>}
                  </button>
                </li>
              );
            })}
            {results.length === 0 && <li className="fp-empty">Aucune faculté trouvée.</li>}
          </ul>

          {value && <button type="button" className="text-button fp-clear" onClick={() => choose("")}>Retirer ma faculté</button>}
        </Dialog>
      )}
    </div>
  );
}
