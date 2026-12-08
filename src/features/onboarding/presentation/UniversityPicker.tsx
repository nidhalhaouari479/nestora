"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Check, ChevronRight, Search } from "lucide-react";
import { useT } from "@/shared/i18n/client";
import { getSupabaseBrowserClient } from "@/shared/infrastructure/supabase/browser-client";
import { getSelectedUniversity, normalizeSearch, saveSelectedUniversity } from "../application/universities";
import type { University } from "../domain/university";

// Choix de l'université — the faculty the student lives around (filters the catalogue, saved on the profile).
export function UniversityPicker({ universities }: { universities: University[] }) {
  const t = useT();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // A faculty already chosen = the student came from the app to change it, so "back" returns there.
  // First choice right after sign-up: no way back to the (already used) verification code.
  const [hasSaved, setHasSaved] = useState(false);
  const [missingOpen, setMissingOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = getSelectedUniversity();
      if (saved && universities.some((university) => university.id === saved)) setSelectedId(saved);
      setHasSaved(Boolean(saved));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [universities]);

  const results = useMemo(() => {
    const term = normalizeSearch(query);
    if (!term) return universities;
    return universities.filter((university) =>
      normalizeSearch([university.name, university.shortName, ...university.areas].join(" ")).includes(term));
  }, [query, universities]);

  const selected = universities.find((university) => university.id === selectedId) ?? null;

  function goBack() {
    const fromApp = document.referrer.startsWith(window.location.origin)
      && !/\/(verify|auth)(\/|\?|$)/.test(new URL(document.referrer).pathname);
    if (fromApp && window.history.length > 1) router.back();
    else router.push("/explore");
  }

  async function handleContinue() {
    if (!selectedId || saving) return;
    setSaving(true);
    saveSelectedUniversity(selectedId);
    try {
      const supabase = getSupabaseBrowserClient();
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        await supabase.from("student_profiles").update({ university_id: selectedId } as never).eq("user_id", data.user.id);
      }
    } catch {
      // The choice is still kept locally; the profile is synced on the next change.
    }
    router.push("/explore");
    router.refresh();
  }

  return (
    <div className="dc-uni">
      <header className="dc-uni-top">
        {hasSaved ? (
          <button type="button" className="dc-round" onClick={goBack} aria-label={t("Retour")}>
            <ArrowLeft className="dc-flip" size={20} aria-hidden="true" />
          </button>
        ) : <span className="dc-uni-spacer" aria-hidden="true" />}
        <p className="dc-uni-step">{t("Votre profil")}<small>{t("1 sur 1")}</small></p>
        <span className="dc-uni-spacer" aria-hidden="true" />
      </header>
      <div className="dc-uni-progress" aria-hidden="true"><i /></div>

      <div className="dc-uni-content">
        <p className="dc-uni-eyebrow">{t("Personnalisez votre expérience")}</p>
        <h1 className="dc-uni-title">{t("Autour de quelle université veux-tu vivre ?")}</h1>
        <p className="dc-uni-subtitle">{t("Choisissez votre établissement pour personnaliser votre recherche. Vous pourrez modifier ce choix plus tard.")}</p>

        <label className="dc-uni-search">
          <Search size={19} aria-hidden="true" />
          <span className="sr-only">{t("Rechercher une université")}</span>
          <input type="search" autoComplete="off" placeholder={t("Rechercher une université")} value={query}
            onChange={(event) => setQuery(event.target.value)} />
        </label>

        <div className="dc-uni-list-head">
          <h2 id="dc-uni-list-title">{t("Choisissez votre université")}</h2>
          <span aria-live="polite">{results.length === 1 ? t("1 université") : t("{n} universités", { n: results.length })}</span>
        </div>

        <ul className="dc-uni-list" role="radiogroup" aria-labelledby="dc-uni-list-title">
          {results.map((university) => {
            const isSelected = university.id === selectedId;
            return (
              <li key={university.id}>
                <button className={`dc-uni-row${isSelected ? " selected" : ""}`} type="button" role="radio" aria-checked={isSelected}
                  onClick={() => setSelectedId(university.id)}>
                  <span className="dc-uni-thumb" aria-hidden="true"
                    style={{ backgroundImage: `url('${university.image}')`, backgroundPosition: university.imagePosition }} />
                  <span className="dc-uni-copy">
                    <strong>{university.name}{university.partner && <span className="dc-uni-star" aria-label={t("Faculté partenaire")}> ★</span>}</strong>
                    {university.partner
                      ? <span className="is-partner">{t("Partenaire AlmaDwell · −{pct} % sur votre loyer pendant {months} mois", { pct: university.partner.discountPct, months: university.partner.discountMonths })}</span>
                      : <span>{university.areas.join(" · ")}</span>}
                  </span>
                  <span className="dc-uni-select" aria-hidden="true">
                    {isSelected ? <Check size={16} strokeWidth={3} /> : <ChevronRight className="dc-flip" size={16} />}
                  </span>
                </button>
              </li>
            );
          })}
          {results.length === 0 && <li className="dc-uni-empty">{t("Aucune université trouvée.")}</li>}
        </ul>

        <button type="button" className="dc-uni-missing" aria-expanded={missingOpen} onClick={() => setMissingOpen((open) => !open)}>
          {t("Je ne trouve pas mon université")}
        </button>
        {missingOpen && (
          <p className="dc-uni-missing-note" role="status">
            {t("Votre établissement n’est pas encore proposé. Choisissez l’université la plus proche de votre campus : l’équipe AlmaDwell ajoute régulièrement de nouveaux établissements.")}
          </p>
        )}
      </div>

      <div className="dc-uni-footer">
        <button className="dc-uni-cta" type="button" onClick={handleContinue} disabled={!selected || saving}>
          <span className="dc-uni-cta-copy">
            <b>{t("Valider mon université")}</b>
            <small>{selected ? t("près de {nom}", { nom: selected.shortName }) : t("Sélectionnez un établissement")}</small>
          </span>
          <ArrowRight className="dc-flip" size={22} aria-hidden="true" />
        </button>
        <p className="dc-uni-helper">{t("Vous pourrez modifier ce choix dans votre profil.")}</p>
      </div>
    </div>
  );
}
