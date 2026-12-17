"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bell, ChevronDown, Copy, Gift, House, Info, KeyRound, Mail, Phone, ShieldCheck } from "lucide-react";
import { useLocale, useSetLocale, useT } from "@/shared/i18n/client";
import { LOCALES, LOCALE_NAMES, type Locale } from "@/shared/i18n/locale";
import { formatTnd, loadWallet, type Wallet } from "@/features/wallet/application/wallet";
import { loadNotificationPreferences, saveNotificationPreferences, type NotificationPreferences } from "../application/account";
import { useProfileData } from "../application/use-profile";
import { EmailSheet, PasswordSheet, PhoneSheet } from "./ContactFlows";
import { FormIntro, FormMessage, LoadError, Loading, MenuRow, Sheet, SignedOut, SubHead } from "./parts";
import { PushToggle } from "@/features/notifications/presentation/PushToggle";

// Profil V4 sub-pages: sécurité, langue, notifications, parrainage, assistance, FAQ (renderProfileV4).

export const SUPPORT_EMAIL = "contact@almadwell.com";

// Copies text; falls back to selecting the field so the student can copy it manually.
async function copyText(value: string, field?: HTMLInputElement | HTMLTextAreaElement | null) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // fall through
  }
  if (field) {
    field.focus();
    field.select();
    try { return document.execCommand("copy"); } catch { return false; }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Sécurité du compte
// ---------------------------------------------------------------------------
export function ProfileSecurity() {
  const t = useT();
  const { state, refresh } = useProfileData();
  const [open, setOpen] = useState<null | "password" | "phone" | "email">(null);
  let content;
  if (state.status === "loading") content = <Loading />;
  else if (state.status === "anonymous") content = <SignedOut text={t("Connectez-vous pour gérer la sécurité de votre compte.")} />;
  else if (state.status === "error") content = <LoadError onRetry={refresh} />;
  else {
    const { profile, requests } = state.data;
    content = (
      <>
        <div className="profile-group">
          <MenuRow icon={<KeyRound size={22} aria-hidden="true" />} title={t("Modifier mon mot de passe")} onClick={() => setOpen("password")} />
          <MenuRow icon={<Phone size={22} aria-hidden="true" />} title={t("Modifier mon numéro de téléphone")} onClick={() => setOpen("phone")} />
          <MenuRow icon={<Mail size={22} aria-hidden="true" />} title={t("Modifier mon adresse e-mail")} onClick={() => setOpen("email")} />
        </div>
        <div className="profile-note">{t("Chaque modification est confirmée par votre mot de passe actuel ou par un code de vérification. Vous recevez une notification à chaque changement.")}</div>
        {open === "password" && <PasswordSheet email={profile.email} onClose={() => setOpen(null)} />}
        {open === "phone" && <PhoneSheet profile={profile} pending={requests?.phone_change ?? null} onClose={() => setOpen(null)} onChanged={refresh} />}
        {open === "email" && <EmailSheet profile={profile} pending={requests?.email_change ?? null} onClose={() => setOpen(null)} onChanged={refresh} />}
      </>
    );
  }
  return (
    <div className="profile-page">
      <SubHead title={t("Sécurité du compte")} />
      {content}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Langue de l'application
// ---------------------------------------------------------------------------
export function ProfileLanguage() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <div className="profile-page">
      <SubHead title={t("Langue de l’application")} />
      <form onSubmit={(event) => event.preventDefault()}>
        <fieldset className="profile-group pv4-langs">
          <legend className="sr-only">{t("Langue de l’application")}</legend>
          {LOCALES.map((item) => (
            <label key={item} className="pv4-lang">
              <span lang={item} dir={item === "ar" ? "rtl" : "ltr"}>{LOCALE_NAMES[item]}</span>
              <input type="radio" name="locale" value={item} checked={locale === item}
                onChange={() => { if (item !== locale) setLocale(item as Locale); }} />
            </label>
          ))}
        </fieldset>
        <p className="pv4-langnotice" role="status">{t("Votre langue est enregistrée automatiquement.")}</p>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Préférences de notification
// ---------------------------------------------------------------------------
export function ProfileNotifications() {
  const t = useT();
  const [prefs, setPrefs] = useState<NotificationPreferences | null | "loading">("loading");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadNotificationPreferences().then((value) => { if (alive) setPrefs(value); });
    return () => { alive = false; };
  }, []);

  async function toggle(key: "housing_updates" | "news", value: boolean) {
    if (prefs === "loading" || !prefs) return;
    const previous = prefs;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    setError(null);
    setStatus(null);
    try {
      await saveNotificationPreferences({ housing_updates: next.housing_updates, news: next.news });
      setStatus(t("Préférences enregistrées."));
    } catch (cause) {
      setPrefs(previous);
      setError(t(cause instanceof Error ? cause.message : "Enregistrement impossible. Réessayez."));
    }
  }

  const ready = prefs !== "loading" && prefs !== null;
  const rows: { key: "housing_updates" | "news"; title: string; text: string }[] = [
    { key: "housing_updates", title: "Suivi de mon logement", text: "Notifications liées aux étapes de votre logement." },
    { key: "news", title: "Actualités AlmaDwell", text: "Informations et actualités facultatives." },
  ];

  return (
    <div className="profile-page">
      <SubHead title={t("Notifications")} sub={t("Choisissez vos préférences de communication.")} />
      {prefs === "loading" ? <Loading /> : (
        <>
          <PushToggle />
          <div className="profile-group">
            {rows.map((row) => (
              <label key={row.key} className="profile-menu profile-pref">
                <div><strong>{t(row.title)}</strong><small>{t(row.text)}</small></div>
                <input type="checkbox" className="profile-toggle" role="switch" disabled={!ready}
                  checked={ready ? prefs[row.key] : row.key === "housing_updates"} onChange={(event) => toggle(row.key, event.target.checked)} />
              </label>
            ))}
          </div>
          <FormMessage error={error} status={status} />
          <div className="profile-note">
            {ready
              ? t("Les messages essentiels (sécurité du compte, paiements, dossier) restent toujours visibles dans votre centre de notifications.")
              : t("Cette fonction sera bientôt disponible.")}
          </div>
          <MenuRow href="/notifications" icon={<Bell size={20} aria-hidden="true" />} title={t("Voir mes notifications")} />
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Parrainer et gagner
// ---------------------------------------------------------------------------
function GiftArt() {
  return (
    <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
      <circle cx="50" cy="50" r="43" fill="#ffffff12" stroke="#ffffff28" />
      <rect x="22" y="40" width="56" height="38" rx="5" fill="#b9e9d6" stroke="#b9e9d6" />
      <rect x="18" y="34" width="64" height="14" rx="5" fill="#e0f7e8" stroke="#e0f7e8" />
      <path d="M50 35v43" stroke="#1c7d71" strokeWidth="6" />
      <path d="M50 34c-4-21-24-21-22-9 1 7 13 9 22 9Zm0 0c4-21 24-21 22-9-1 7-13 9-22 9Z" stroke="#f2c77e" strokeWidth="4" />
    </svg>
  );
}

// Code card shared by the referral page and the wallet: code, copy, share sheet.
export function ReferralCode({ wallet, compact = false }: { wallet: Wallet; compact?: boolean }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);
  const friend = Number(wallet.user_reward_tnd);
  const message = friend > 0
    ? t("Découvrez AlmaDwell pour trouver votre logement étudiant. Utilisez mon code {code} lors de votre réservation et recevez {amount} dans votre wallet.", { code: wallet.referral_code, amount: formatTnd(friend) })
    : t("Découvrez AlmaDwell pour trouver votre logement étudiant. Voici mon code de parrainage : {code}", { code: wallet.referral_code });

  async function copyCode() {
    const ok = await copyText(wallet.referral_code, input.current);
    setFeedback(t(ok ? "Copié !" : "Texte sélectionné. Copiez-le manuellement."));
  }

  return (
    <>
      {!compact && (
        <div className="pv5-code-label"><span>{t("Votre code personnel")}</span></div>
      )}
      <div className="pv5-code-box">
        <input ref={input} aria-label={t("Code de parrainage")} readOnly value={wallet.referral_code} />
        <button type="button" className="pv5-copy" onClick={copyCode}><Copy size={15} aria-hidden="true" />{t("Copier")}</button>
      </div>
      <button type="button" className="profile-btn is-primary pv5-share" onClick={() => { setShareFeedback(null); setSharing(true); }}>
        {t("Partager mon code")}<ArrowRight size={17} aria-hidden="true" className="ad-flip" />
      </button>
      {feedback && <p className="pv5-feedback" role="status">{feedback}</p>}
      {sharing && (
        <Sheet title={t("Partager mon code")} onClose={() => setSharing(false)}>
          <FormIntro icon={<Gift size={22} />} title={t("Invitez un ami")} text={t("Copiez le message ou partagez-le avec une application de votre choix.")} />
          <textarea ref={area} className="pv4-text" readOnly value={message} aria-label={t("Message d’invitation")} />
          <button type="button" className="profile-btn is-primary" onClick={async () => {
            const ok = await copyText(message, area.current);
            setShareFeedback(t(ok ? "Copié !" : "Texte sélectionné. Copiez-le manuellement."));
          }}>{t("Copier le message")}</button>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button type="button" className="profile-btn is-outline" onClick={() => { void navigator.share({ title: "AlmaDwell", text: message }).catch(() => undefined); }}>{t("Partager")}</button>
          )}
          {shareFeedback && <p className="pv5-feedback" role="status">{shareFeedback}</p>}
        </Sheet>
      )}
    </>
  );
}

export function ProfileReferral() {
  const t = useT();
  const [state, setState] = useState<{ status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; wallet: Wallet }>({ status: "loading" });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let alive = true;
    loadWallet()
      .then((wallet) => { if (alive) setState(wallet ? { status: "ready", wallet } : { status: "anonymous" }); })
      .catch(() => { if (alive) setState({ status: "error" }); });
    return () => { alive = false; };
  }, [version]);

  const flow = [
    { icon: Gift, title: "Partagez votre code", text: "Envoyez votre code personnel à un ami." },
    { icon: House, title: "Votre ami réserve son logement", text: "Il saisit votre code lors de sa réservation sur AlmaDwell." },
    { icon: ShieldCheck, title: "Paiement confirmé", text: "AlmaDwell confirme son paiement avant toute récompense." },
  ];

  let body;
  if (state.status === "loading") body = <Loading />;
  else if (state.status === "anonymous") body = <SignedOut text={t("Connectez-vous pour obtenir votre code de parrainage.")} />;
  else if (state.status === "error") body = <LoadError onRetry={() => { setState({ status: "loading" }); setVersion((value) => value + 1); }} />;
  else {
    const { wallet } = state;
    const owner = Number(wallet.owner_reward_tnd);
    const friend = Number(wallet.user_reward_tnd);
    body = (
      <div className="pv5-ref-page">
        <section className="pv5-hero">
          <span className="pv5-kicker">{t("Le programme de parrainage")}</span>
          <div className="pv5-art"><GiftArt /></div>
          <h2>{t("Invitez vos amis.")}</h2>
          <p>{t("Aidez-les à trouver leur logement étudiant. Vous êtes récompensés tous les deux une fois leur réservation confirmée.")}</p>
        </section>
        <section className="pv5-code-card">
          <ReferralCode wallet={wallet} />
        </section>
        <section className="pv5-how">
          <h3>{t("Comment ça marche ?")}</h3>
          <div className="pv5-flow">
            {flow.map((row) => (
              <div key={row.title} className="pv5-flow-row">
                <span className="pv5-flow-icon" aria-hidden="true"><row.icon size={18} /></span>
                <div><strong>{t(row.title)}</strong><p>{t(row.text)}</p></div>
              </div>
            ))}
          </div>
        </section>
        <div className="pv5-ref-terms">
          <Info size={17} aria-hidden="true" />
          <span>{owner > 0 || friend > 0
            ? t("Vous recevez {owner} et votre ami {friend} dans votre wallet, dès que l’équipe AlmaDwell confirme le paiement de sa réservation. Un code ne peut être utilisé qu’une fois par étudiant.", { owner: formatTnd(owner), friend: formatTnd(friend) })
            : t("Les récompenses sont créditées dans votre wallet dès que l’équipe AlmaDwell confirme le paiement de la réservation de votre ami.")}</span>
        </div>
        <Link href="/portefeuille" className="profile-menu profile-inline-link">
          <Gift size={20} aria-hidden="true" />
          <div><strong>{t("Voir mon wallet")}</strong><small>{t("Solde, gains et historique")}</small></div>
          <ArrowRight size={15} aria-hidden="true" className="ad-flip" />
        </Link>
      </div>
    );
  }

  return (
    <div className="profile-page">
      <SubHead title={t("Parrainer et gagner")} sub={t("Un nouveau chez-soi, ça se partage.")} />
      {body}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Contacter l'assistance
// ---------------------------------------------------------------------------
export function ProfileSupport() {
  const t = useT();
  const area = useRef<HTMLTextAreaElement>(null);
  const [drafting, setDrafting] = useState(false);
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  function openDraft() {
    setDraft(t("Bonjour,\nJe souhaite obtenir de l’aide concernant mon compte AlmaDwell.\n"));
    setFeedback(null);
    setDrafting(true);
  }

  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(t("Demande d’assistance AlmaDwell"))}&body=${encodeURIComponent(draft)}`;

  return (
    <div className="profile-page">
      <SubHead title={t("Contacter l’assistance")} />
      <section className="pv4-feature">
        <span className="pv4-icon" aria-hidden="true"><Mail size={24} /></span>
        <h2>{t("Assistance par e-mail")}</h2>
        <p>{t("Écrivez à l’équipe AlmaDwell :")}</p>
        <a className="pv4-mail" href={`mailto:${SUPPORT_EMAIL}`} dir="ltr">{SUPPORT_EMAIL}</a>
        <p>{t("Préparez votre message ici, puis envoyez-le depuis votre messagerie.")}</p>
        <button type="button" className="profile-btn is-primary" onClick={openDraft}><Mail size={17} aria-hidden="true" />{t("Préparer ma demande")}</button>
      </section>
      <div className="profile-note">{t("N’incluez pas de mot de passe, de pièce d’identité ni de coordonnées bancaires dans votre message.")}</div>
      <MenuRow href="/profil/faq" icon={<Info size={20} aria-hidden="true" />} title={t("FAQ — Questions fréquentes")} />
      {drafting && (
        <Sheet title={t("Préparer ma demande")} onClose={() => setDrafting(false)}>
          <label htmlFor="pf-support-draft">{t("Votre message")}</label>
          <textarea id="pf-support-draft" ref={area} className="pv4-text" maxLength={1500} value={draft} onChange={(event) => setDraft(event.target.value)} />
          <a className="profile-btn is-primary" href={mailto}><Mail size={17} aria-hidden="true" />{t("Ouvrir ma messagerie")}</a>
          <button type="button" className="profile-btn is-outline" onClick={async () => {
            const ok = await copyText(draft, area.current);
            setFeedback(t(ok ? "Copié !" : "Texte sélectionné. Copiez-le manuellement."));
          }}>{t("Copier le message")}</button>
          {feedback && <p className="pv5-feedback" role="status">{feedback}</p>}
        </Sheet>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// FAQ (pv4Faq : français, anglais, arabe)
// ---------------------------------------------------------------------------
type Triple = [string, string, string];
const FAQ: [Triple, Triple][] = [
  [["Mon paiement est-il confirmé après l’envoi du justificatif ?", "Is my payment confirmed after submitting proof?", "هل يتم تأكيد الدفع بعد إرسال الإثبات؟"],
    ["Non. Le paiement reste en vérification jusqu’à la validation par AlmaDwell.", "No. Payment remains under review until AlmaDwell approves it.", "لا. يبقى الدفع قيد التحقق حتى تصادق عليه AlmaDwell."]],
  [["Comment fonctionne l’option 24 h ?", "How does the 24-hour hold work?", "كيف يعمل خيار الحجز لمدة 24 ساعة؟"],
    ["Vous pouvez suivre la durée restante et le statut de votre option dans Options 24 h. Une option expirée n’est plus active.", "Track the remaining time and status in 24-hour holds. An expired hold is no longer active.", "يمكنك متابعة الوقت المتبقي والحالة في قسم خيارات 24 ساعة. الخيار المنتهي غير نشط."]],
  [["Comment suivre mon dossier ?", "How do I track my rental file?", "كيف أتابع ملف السكن؟"],
    ["Ouvrez Mon logement, puis Emménagement, pour consulter les étapes et les documents associés à votre dossier.", "Open Housing, then Move-in, to view your milestones and documents.", "افتح قسم السكن ثم الانتقال للسكن للاطلاع على المراحل والوثائق."]],
  [["Comment déclarer mon loyer ?", "How do I report a rent payment?", "كيف أصرّح بدفع الإيجار؟"],
    ["Dans Mon loyer, utilisez le mode de paiement autorisé et transmettez le justificatif correspondant. Un loyer prêt à être collecté n’est pas encore payé.", "In My rent, use the authorized payment method and submit the corresponding proof. Cash ready for collection is not a completed payment.", "في قسم الإيجار، استخدم طريقة الدفع المعتمدة وأرسل الإثبات المناسب. تجهيز المبلغ للتحصيل لا يعني إتمام الدفع."]],
  [["Puis-je demander un délai de paiement ?", "Can I request extra time to pay?", "هل يمكنني طلب مهلة للدفع؟"],
    ["Vous pouvez demander jusqu’à cinq jours après l’échéance initiale. La date officielle reste inchangée jusqu’à l’approbation de votre demande.", "You can request up to five days after the original due date. The official deadline does not change until approval.", "يمكنك طلب مهلة تصل إلى خمسة أيام بعد الموعد الأصلي. لا يتغير الموعد الرسمي حتى الموافقة."]],
  [["Où retrouver mes justificatifs ?", "Where can I find my documents?", "أين أجد إثباتات الدفع؟"],
    ["Les justificatifs mensuels sont accessibles dans Mon loyer. Les documents d’emménagement se trouvent dans Mes documents, au sein du dossier concerné.", "Monthly receipts are in My rent. Move-in documents are in My documents within the relevant rental file.", "تجد إثباتات الإيجار الشهرية في قسم الإيجار، ووثائق الانتقال في قسم وثائقي داخل الملف المعني."]],
];

export function ProfileFaq() {
  const t = useT();
  const locale = useLocale();
  const index = { fr: 0, en: 1, ar: 2 }[locale];
  return (
    <div className="profile-page">
      <SubHead title={t("FAQ — Questions fréquentes")} />
      <div className="pv4-faq">
        {FAQ.map(([question, answer], position) => (
          <details key={question[0]} open={position === 0}>
            <summary>{question[index]}<ChevronDown size={16} aria-hidden="true" /></summary>
            <p>{answer[index]}</p>
          </details>
        ))}
      </div>
      <MenuRow href="/profil/assistance" icon={<Mail size={20} aria-hidden="true" />} title={t("Contacter l’assistance")} />
    </div>
  );
}
