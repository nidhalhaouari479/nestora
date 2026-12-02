"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Copy, Gift, KeyRound, Share2, Sparkles, Ticket, Users, WalletCards } from "lucide-react";
import { formatTnd, loadWallet, type Wallet, type WalletTransaction } from "../application/wallet";

type State = { status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; wallet: Wallet };

const ZONE = "Africa/Tunis";

const KINDS: Record<WalletTransaction["kind"], { title: string; tone: "sand" | "teal" | "blue"; icon: typeof Gift }> = {
  start_bonus: { title: "Bonus de bienvenue", tone: "sand", icon: Gift },
  referral_owner: { title: "Parrainage récompensé", tone: "teal", icon: Users },
  referral_user: { title: "Code de parrainage utilisé", tone: "blue", icon: Ticket },
};

// The database label repeats the type: keep only what adds information.
function detail(item: WalletTransaction) {
  if (item.kind === "start_bonus") return "Crédité à l’ouverture de ton wallet";
  if (item.kind === "referral_owner") return "Un étudiant a loué avec ton code";
  const listing = item.label.split(" · ").slice(1).join(" · ");
  return listing && listing !== "ton logement" ? listing : "Location confirmée";
}

function day(iso: string) {
  return new Intl.DateTimeFormat("fr-FR", { timeZone: ZONE, day: "numeric", month: "short" }).format(new Date(iso));
}

function month(iso: string) {
  const label = new Intl.DateTimeFormat("fr-FR", { timeZone: ZONE, month: "long", year: "numeric" }).format(new Date(iso));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// "20,50" + "TND" displayed separately in the balance card.
function amountParts(value: number) {
  const amount = Number(value);
  return new Intl.NumberFormat("fr-FR", { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount);
}

function groupByMonth(items: WalletTransaction[]) {
  const groups: { label: string; items: WalletTransaction[] }[] = [];
  for (const item of items) {
    const label = month(item.created_at);
    const last = groups[groups.length - 1];
    if (last?.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

function Skeleton() {
  return (
    <div className="wt-skeleton" aria-busy="true" aria-label="Chargement de ton wallet">
      <span className="wt-skel wt-skel-hero" />
      <span className="wt-skel wt-skel-card" />
      <span className="wt-skel wt-skel-line" />
      <span className="wt-skel wt-skel-row" />
      <span className="wt-skel wt-skel-row" />
    </div>
  );
}

export function WalletView() {
  const [state, setState] = useState<State>({ status: "loading" });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    loadWallet()
      .then((wallet) => { if (alive) setState(wallet ? { status: "ready", wallet } : { status: "anonymous" }); })
      .catch(() => { if (alive) setState({ status: "error" }); });
    return () => { alive = false; };
  }, []);

  if (state.status === "loading") return <Skeleton />;
  if (state.status === "anonymous") {
    return (
      <section className="mh-empty">
        <span className="mh-empty-icon" aria-hidden="true"><WalletCards size={26} /></span>
        <h2>Ton wallet Nestora</h2>
        <p>Connecte-toi pour voir ton solde, ton code de parrainage et l’historique de tes gains.</p>
        <Link href="/auth" className="primary-button">Se connecter</Link>
      </section>
    );
  }
  if (state.status === "error") {
    return <div className="empty-state"><p>Impossible de charger ton wallet pour le moment.</p><button type="button" className="secondary-button" onClick={() => window.location.reload()}>Réessayer</button></div>;
  }

  const { wallet } = state;
  const earned = wallet.transactions.reduce((sum, item) => sum + Math.max(Number(item.amount_tnd), 0), 0);
  const owner = Number(wallet.owner_reward_tnd);
  const friend = Number(wallet.user_reward_tnd);
  const message = `Je loue mon logement étudiant avec Nestora. Utilise mon code ${wallet.referral_code} lors de ta réservation${friend > 0 ? ` et reçois ${formatTnd(friend)} dans ton wallet` : ""} !`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(wallet.referral_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function share() {
    if (navigator.share) await navigator.share({ title: "Mon code Nestora", text: message }).catch(() => undefined);
    else await copy();
  }

  return (
    <>
      <section className="wt-hero" aria-label="Solde du wallet">
        <div className="wt-hero-top">
          <span className="wt-hero-icon" aria-hidden="true"><WalletCards size={20} /></span>
          <span>Wallet Nestora</span>
        </div>
        <p className="wt-hero-label">Solde disponible</p>
        <p className="wt-hero-amount"><strong>{amountParts(wallet.balance_tnd)}</strong><span>TND</span></p>
        <dl className="wt-hero-stats">
          <div><dt>Total gagné</dt><dd>{formatTnd(earned)}</dd></div>
          <div>
            <dt>Parrainages</dt>
            <dd>{wallet.referrals_rewarded}{wallet.referrals_pending > 0 && <small> · {wallet.referrals_pending} en attente</small>}</dd>
          </div>
        </dl>
      </section>

      <section className="wt-invite" aria-labelledby="wt-invite-title">
        <div className="wt-invite-head">
          <span className="wt-invite-icon" aria-hidden="true"><Sparkles size={20} /></span>
          <div>
            <h2 id="wt-invite-title">Invite tes amis</h2>
            <p>Gagnez tous les deux quand ton ami loue avec ton code.</p>
          </div>
        </div>

        {(owner > 0 || friend > 0) && (
          <ul className="wt-rewards">
            <li><small>Pour toi</small><strong>+{formatTnd(owner)}</strong></li>
            <li><small>Pour ton ami</small><strong>+{formatTnd(friend)}</strong></li>
          </ul>
        )}

        <div className="wt-ticket">
          <div>
            <small>Ton code</small>
            <strong aria-label={`Code ${wallet.referral_code.split("").join(" ")}`}>{wallet.referral_code}</strong>
          </div>
          <button type="button" className={`wt-copy${copied ? " is-done" : ""}`} onClick={copy} aria-live="polite">
            {copied ? <><Check size={16} aria-hidden="true" />Copié</> : <><Copy size={16} aria-hidden="true" />Copier</>}
          </button>
        </div>

        <button type="button" className="primary-button wt-share" onClick={share}><Share2 size={18} aria-hidden="true" />Partager mon code</button>

        <ol className="wt-steps" aria-label="Comment ça marche">
          <li><span aria-hidden="true"><Share2 size={15} /></span><p><strong>Partage ton code</strong>à un ami qui cherche un logement.</p></li>
          <li><span aria-hidden="true"><KeyRound size={15} /></span><p><strong>Il loue avec Nestora</strong>et saisit ton code lors de l’Instant Booking.</p></li>
          <li><span aria-hidden="true"><Gift size={15} /></span><p><strong>Vous êtes crédités</strong>dès que l’équipe confirme son paiement.</p></li>
        </ol>
      </section>

      {wallet.used_code && (
        <p className={`mh-notice tone-${wallet.used_code.status === "rewarded" ? "teal" : "blue"}`}>
          <Ticket size={16} aria-hidden="true" />
          <span>
            Tu as utilisé le code <strong>{wallet.used_code.code}</strong>
            {wallet.used_code.status === "rewarded"
              ? ` · ${formatTnd(wallet.used_code.reward_tnd)} ajoutés à ton wallet.`
              : ` · ${formatTnd(wallet.used_code.reward_tnd)} arrivent dès la confirmation de ton paiement.`}
          </span>
        </p>
      )}

      <div className="wt-history-head">
        <h2 className="mh-section-title">Historique</h2>
        {wallet.transactions.length > 0 && <span>{wallet.transactions.length} mouvement{wallet.transactions.length > 1 ? "s" : ""}</span>}
      </div>

      {wallet.transactions.length === 0 ? (
        <section className="wt-history-empty">
          <span aria-hidden="true"><WalletCards size={24} /></span>
          <p><strong>Aucun mouvement pour l’instant</strong>Partage ton code : chaque location réalisée avec lui crédite ton wallet.</p>
        </section>
      ) : (
        groupByMonth(wallet.transactions).map((group) => (
          <section key={group.label} className="wt-month" aria-label={group.label}>
            <h3>{group.label}</h3>
            <ul>
              {group.items.map((item) => {
                const kind = KINDS[item.kind] ?? KINDS.start_bonus;
                const Icon = kind.icon;
                const amount = Number(item.amount_tnd);
                return (
                  <li key={item.id}>
                    <span className={`wt-tx-icon tone-${kind.tone}`} aria-hidden="true"><Icon size={18} /></span>
                    <span className="wt-tx-copy">
                      <strong>{kind.title}</strong>
                      <small>{detail(item)}</small>
                    </span>
                    <span className="wt-tx-amount">
                      <b className={amount >= 0 ? "is-credit" : "is-debit"}>{amount >= 0 ? "+" : "−"}{formatTnd(Math.abs(amount))}</b>
                      <small>{day(item.created_at)}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </>
  );
}
