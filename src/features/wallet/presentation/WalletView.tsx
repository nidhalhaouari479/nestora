"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Gift, Info, Ticket, UserRound, Users, WalletCards } from "lucide-react";
import { useIntlLocale, useT } from "@/shared/i18n/client";
import { ReferralCode } from "@/features/profile/presentation/ProfilePages";
import { LoadError, Loading, MainHead, Sheet, SignedOut, SubHead } from "@/features/profile/presentation/parts";
import { formatTnd, loadWallet, type Wallet, type WalletTransaction } from "../application/wallet";

// Wallet (AlmaDwell_Student_App_Audit.html › renderWallet, walletList, walletClick): balance, referral
// code and activity, read from student_wallet() (migration 202611250001). The balance only changes in
// the database: welcome amount, then referral rewards once a booking payment is confirmed.

type State = { status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; wallet: Wallet };

const ZONE = "Africa/Tunis";

const KINDS: Record<WalletTransaction["kind"], { title: string; icon: typeof Gift }> = {
  start_bonus: { title: "Bonus de bienvenue", icon: Gift },
  referral_owner: { title: "Parrainage récompensé", icon: Users },
  referral_user: { title: "Code de parrainage utilisé", icon: Ticket },
};

function useWallet() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    loadWallet()
      .then((wallet) => { if (alive) setState(wallet ? { status: "ready", wallet } : { status: "anonymous" }); })
      .catch(() => { if (alive) setState({ status: "error" }); });
    return () => { alive = false; };
  }, [version]);
  return { state, retry: () => { setState({ status: "loading" }); setVersion((value) => value + 1); } };
}

// The database label repeats the type: keep only what adds information.
function detailOf(item: WalletTransaction) {
  if (item.kind === "start_bonus") return "Crédité à l’ouverture de votre wallet";
  if (item.kind === "referral_owner") return "Un étudiant a réservé avec votre code";
  const listing = item.label.split(" · ").slice(1).join(" · ");
  return listing && listing !== "ton logement" ? listing : "Location confirmée";
}

function amountText(value: number) {
  const amount = Number(value);
  return `${amount >= 0 ? "+" : "−"}${formatTnd(Math.abs(amount))}`;
}

function WalletArt() {
  return (
    <span className="wallet-art" aria-hidden="true">
      <svg viewBox="0 0 130 105">
        <defs>
          <linearGradient id="wa-body" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#a9d9ed" /><stop offset="1" stopColor="#016abf" /></linearGradient>
          <linearGradient id="wa-coin" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#fff1a7" /><stop offset="1" stopColor="#e9b458" /></linearGradient>
        </defs>
        <circle cx="83" cy="25" r="21" fill="url(#wa-coin)" stroke="#ffe2a1" strokeWidth="2" />
        <circle cx="56" cy="31" r="18" fill="url(#wa-coin)" stroke="#ffe2a1" strokeWidth="2" />
        <path d="M81 15v20m-5-15h9m-9 10h9" stroke="#ad782d" strokeWidth="2.2" strokeLinecap="round" />
        <rect x="17" y="33" width="94" height="63" rx="15" fill="#00547c" transform="rotate(-5 64 64)" />
        <rect x="15" y="36" width="89" height="58" rx="13" fill="url(#wa-body)" transform="rotate(-5 60 65)" />
        <path d="M29 43h57" stroke="#e4f2f8" strokeWidth="2" opacity=".7" />
        <rect x="76" y="55" width="39" height="24" rx="8" fill="#e4f2f8" transform="rotate(-5 95 67)" />
        <circle cx="88" cy="67" r="5" fill="#00618c" />
        <path d="m18 17-5-7m-4 15-7-2" stroke="#f2cf82" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

function ActivityRow({ item, onOpen }: { item: WalletTransaction; onOpen: (item: WalletTransaction) => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const kind = KINDS[item.kind] ?? KINDS.start_bonus;
  const day = new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: "numeric", month: "short" }).format(new Date(item.created_at));
  return (
    <button type="button" className="wallet-activity-row" onClick={() => onOpen(item)}>
      <span aria-hidden="true"><kind.icon size={18} /></span>
      <span><strong>{t(kind.title)}</strong><small>{t(detailOf(item))} · {day}</small></span>
      <b dir="ltr" className={Number(item.amount_tnd) >= 0 ? "is-credit" : "is-debit"}>{amountText(item.amount_tnd)}</b>
    </button>
  );
}

function ActivitySheet({ item, onClose }: { item: WalletTransaction; onClose: () => void }) {
  const t = useT();
  const locale = useIntlLocale();
  const kind = KINDS[item.kind] ?? KINDS.start_bonus;
  const when = new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(item.created_at));
  return (
    <Sheet title={t("Détail du mouvement")} onClose={onClose}>
      <div className="wallet-details">
        <Check size={22} aria-hidden="true" />
        <strong dir="ltr">{amountText(item.amount_tnd)}</strong>
        <h3>{t(kind.title)}</h3>
        <p>{t(detailOf(item))}</p>
        <p>{when}</p>
        <p>{t("Solde après ce mouvement : {amount}", { amount: formatTnd(item.balance_after_tnd) })}</p>
      </div>
      <button type="button" className="profile-btn is-primary" onClick={onClose}>{t("Fermer")}</button>
    </Sheet>
  );
}

function ActivityList({ items, onOpen }: { items: WalletTransaction[]; onOpen: (item: WalletTransaction) => void }) {
  const t = useT();
  return (
    <div className="wallet-activity">
      {items.length
        ? items.map((item) => <ActivityRow key={item.id} item={item} onOpen={onOpen} />)
        : <div className="wallet-empty">{t("Aucune activité pour le moment. Vos crédits apparaîtront ici.")}</div>}
    </div>
  );
}

function Ready({ wallet }: { wallet: Wallet }) {
  const t = useT();
  const locale = useIntlLocale();
  const [info, setInfo] = useState(false);
  const [detail, setDetail] = useState<WalletTransaction | null>(null);
  const balance = Number(wallet.balance_tnd);
  const earned = wallet.transactions.reduce((sum, item) => sum + Math.max(Number(item.amount_tnd), 0), 0);
  const digits = Number.isInteger(balance) ? 0 : 2;
  const balanceText = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: 2 }).format(balance);

  return (
    <>
      <section className="wallet-hero" aria-label={t("Solde disponible")}>
        <div className="wallet-hero-head">
          <span aria-hidden="true"><WalletCards size={19} /></span>
          <span>Wallet AlmaDwell</span>
          <button type="button" onClick={() => setInfo(true)} aria-label={t("À propos du wallet")}><Info size={19} aria-hidden="true" /></button>
        </div>
        <div className="wallet-balance">
          <small>{t("Solde disponible")}</small>
          <strong dir="ltr">{balanceText} <span>TND</span></strong>
          <WalletArt />
        </div>
        <div className="wallet-metrics">
          <div className="wallet-metric"><WalletCards size={24} aria-hidden="true" /><div><small>{t("Total gagné")}</small><strong dir="ltr">{formatTnd(earned)}</strong></div></div>
          <div className="wallet-metric"><UserRound size={24} aria-hidden="true" /><div><small>{t("Parrainages validés")}</small><strong>{wallet.referrals_rewarded}</strong></div></div>
        </div>
      </section>

      <section className="wallet-invite" aria-labelledby="wallet-invite-title">
        <div className="wallet-invite-head">
          <span aria-hidden="true"><Gift size={21} /></span>
          <div>
            <h2 id="wallet-invite-title">{t("Invitez vos amis")}</h2>
            <p>{t("Partagez votre code. Les récompenses sont créditées dès que le paiement de réservation de votre ami est confirmé.")}</p>
          </div>
        </div>
        <ReferralCode wallet={wallet} compact />
        {wallet.referrals_pending > 0 && <p className="pv5-feedback">{t("{n} parrainage(s) en attente de confirmation.", { n: wallet.referrals_pending })}</p>}
      </section>

      {wallet.used_code && (
        <p className="profile-note">
          {wallet.used_code.status === "rewarded"
            ? t("Vous avez utilisé le code {code} · {amount} ajoutés à votre wallet.", { code: wallet.used_code.code, amount: formatTnd(wallet.used_code.reward_tnd) })
            : t("Vous avez utilisé le code {code} · {amount} arrivent dès la confirmation de votre paiement.", { code: wallet.used_code.code, amount: formatTnd(wallet.used_code.reward_tnd) })}
        </p>
      )}

      <div className="wallet-titleline">
        <h2>{t("Dernières activités")}</h2>
        {wallet.transactions.length > 0 && (
          <Link href="/portefeuille/historique">{t("Voir tout")}<ChevronRight size={14} aria-hidden="true" className="ad-flip" /></Link>
        )}
      </div>
      <ActivityList items={wallet.transactions.slice(0, 3)} onOpen={setDetail} />
      <p className="wallet-demo-note">{t("Les crédits sont ajoutés automatiquement par AlmaDwell.")}</p>

      {info && (
        <Sheet title={t("À propos du wallet")} onClose={() => setInfo(false)}>
          <div className="wallet-details">
            <WalletCards size={22} aria-hidden="true" />
            <h3>{t("Votre solde AlmaDwell")}</h3>
            <p>{t("Retrouvez vos crédits et parrainages : bonus de bienvenue, puis récompenses de parrainage créditées dès que l’équipe AlmaDwell confirme le paiement de réservation.")}</p>
          </div>
          <button type="button" className="profile-btn is-primary" onClick={() => setInfo(false)}>{t("Fermer")}</button>
        </Sheet>
      )}
      {detail && <ActivitySheet item={detail} onClose={() => setDetail(null)} />}
    </>
  );
}

export function WalletView() {
  const t = useT();
  const { state, retry } = useWallet();
  return (
    <div className="wallet-page">
      <MainHead title={t("Wallet")} />
      {state.status === "loading" ? <Loading />
        : state.status === "anonymous" ? <SignedOut text={t("Connectez-vous pour voir votre solde, votre code de parrainage et l’historique de vos gains.")} />
          : state.status === "error" ? <LoadError onRetry={retry} />
            : <Ready wallet={state.wallet} />}
    </div>
  );
}

function groupByMonth(items: WalletTransaction[], locale: string) {
  const groups: { label: string; items: WalletTransaction[] }[] = [];
  for (const item of items) {
    const text = new Intl.DateTimeFormat(locale, { timeZone: ZONE, month: "long", year: "numeric" }).format(new Date(item.created_at));
    const label = text.charAt(0).toUpperCase() + text.slice(1);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

export function WalletHistory() {
  const t = useT();
  const locale = useIntlLocale();
  const { state, retry } = useWallet();
  const [detail, setDetail] = useState<WalletTransaction | null>(null);
  return (
    <div className="wallet-page">
      <SubHead title={t("Historique du wallet")} back="/portefeuille" backLabel={t("Wallet")} />
      {state.status === "loading" ? <Loading />
        : state.status === "anonymous" ? <SignedOut text={t("Connectez-vous pour voir l’historique de votre wallet.")} />
          : state.status === "error" ? <LoadError onRetry={retry} />
            : state.wallet.transactions.length === 0 ? <ActivityList items={[]} onOpen={setDetail} />
              : groupByMonth(state.wallet.transactions, locale).map((group) => (
                <section key={group.label} className="wallet-month" aria-label={group.label}>
                  <h3>{group.label}</h3>
                  <ActivityList items={group.items} onOpen={setDetail} />
                </section>
              ))}
      {detail && <ActivitySheet item={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
