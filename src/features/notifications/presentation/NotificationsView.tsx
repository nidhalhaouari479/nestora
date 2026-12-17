"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/shared/i18n/client";
import { SubHead } from "@/features/profile/presentation/parts";
import {
  AlarmClock, Ban, BadgeCheck, Bell, CalendarCheck, CalendarDays, CalendarX, CheckCheck, Clock3, FileText, Flag, House,
  KeyRound, Loader2, Lock, Mail, Megaphone, Phone, WalletCards, XCircle, type LucideIcon,
} from "lucide-react";
import {
  NOTIFICATION_CATEGORIES, formatWhen, isToday, loadNotifications, markNotificationsRead, onPushReceived, typeInfo,
  type AppNotification, type NotificationCategory, type NotificationIcon,
} from "../application/notifications";

const ICONS: Record<NotificationIcon, LucideIcon> = {
  calendar: CalendarDays, "calendar-check": CalendarCheck, "calendar-x": CalendarX, clock: Clock3, alarm: AlarmClock, ban: Ban,
  home: House, wallet: WalletCards, "badge-check": BadgeCheck, "x-circle": XCircle, file: FileText, key: KeyRound, flag: Flag,
  lock: Lock, phone: Phone, mail: Mail, megaphone: Megaphone,
};

type State = { status: "loading" } | { status: "anonymous" } | { status: "error" } | { status: "ready"; unread: number; items: AppNotification[] };

function NotificationCard({ item, onOpen }: { item: AppNotification; onOpen: (item: AppNotification) => void }) {
  const t = useT();
  const info = typeInfo(item.type);
  const Icon = ICONS[info.icon];
  const unread = !item.read_at;
  return (
    <li>
      <button type="button" className={`nt-card tone-${info.tone}${unread ? " is-unread" : ""}`} onClick={() => onOpen(item)}>
        <span className="nt-icon" aria-hidden="true"><Icon size={20} /></span>
        <span className="nt-copy">
          <small className="nt-type">{t(info.label)}</small>
          <strong>{item.title}</strong>
          <span>{item.body ? `${item.body} · ` : ""}{formatWhen(item.created_at, t)}</span>
        </span>
        {unread && <span className="nt-dot" aria-label={t("Non lue")} />}
      </button>
    </li>
  );
}

export function NotificationsView() {
  const t = useT();
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "loading" });
  const [category, setCategory] = useState<NotificationCategory | "all">("all");

  const refresh = useCallback(async () => {
    try {
      const data = await loadNotifications();
      setState(data ? { status: "ready", ...data } : { status: "anonymous" });
    } catch {
      setState({ status: "error" });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
    // A push received while the list is open appears at once.
    return onPushReceived(() => void refresh());
  }, [refresh]);

  const visible = useMemo(() => {
    if (state.status !== "ready") return [];
    return category === "all" ? state.items : state.items.filter((item) => typeInfo(item.type).category === category);
  }, [state, category]);

  // "Aujourd’hui" then "Plus tôt" (empty groups are hidden).
  const groups = useMemo(() => {
    const now = new Date();
    const today = visible.filter((item) => isToday(item.created_at, now));
    const earlier = visible.filter((item) => !isToday(item.created_at, now));
    return [
      { id: "today", label: "Aujourd’hui", items: today },
      { id: "earlier", label: "Plus tôt", items: earlier },
    ].filter((group) => group.items.length > 0);
  }, [visible]);

  const counts = useMemo(() => {
    const result: Partial<Record<NotificationCategory, number>> = {};
    if (state.status === "ready") for (const item of state.items) result[typeInfo(item.type).category] = (result[typeInfo(item.type).category] ?? 0) + 1;
    return result;
  }, [state]);

  function markLocally(ids: string[] | null) {
    setState((current) => current.status !== "ready" ? current : {
      ...current,
      unread: ids ? Math.max(current.unread - current.items.filter((item) => !item.read_at && ids.includes(item.id)).length, 0) : 0,
      items: current.items.map((item) => (!ids || ids.includes(item.id)) && !item.read_at ? { ...item, read_at: new Date().toISOString() } : item),
    });
  }

  async function open(item: AppNotification) {
    if (!item.read_at) {
      markLocally([item.id]);
      void markNotificationsRead([item.id]).catch(() => undefined);
    }
    if (item.link) router.push(item.link);
  }

  async function markAll() {
    markLocally(null);
    await markNotificationsRead().catch(() => undefined);
  }

  const head = (
    <SubHead title={t("Notifications")} back="/explore" backLabel={t("Accueil")} />
  );
  if (state.status === "loading") return <div className="profile-page">{head}<p className="housing-loading"><Loader2 className="spin-icon" size={20} aria-hidden="true" />{t("Chargement…")}</p></div>;
  if (state.status === "anonymous") {
    return <div className="profile-page">{head}<div className="empty-state"><p>{t("Connectez-vous pour recevoir vos notifications de visites, options et paiements.")}</p><Link href="/auth" className="secondary-button">{t("Se connecter")}</Link></div></div>;
  }
  if (state.status === "error") {
    return <div className="profile-page">{head}<div className="empty-state"><p>{t("Impossible de charger vos notifications.")}</p><button type="button" className="secondary-button" onClick={() => { setState({ status: "loading" }); void refresh(); }}>{t("Réessayer")}</button></div></div>;
  }

  return (
    <div className="profile-page">
      {head}
      <div className="nt-toolbar">
        <span className="mh-badge tone-blue">{t(state.unread > 1 ? "{n} nouvelles" : "{n} nouvelle", { n: state.unread })}</span>
        {state.unread > 0 && <button type="button" className="text-button nt-mark-all" onClick={markAll}><CheckCheck size={16} aria-hidden="true" />{t("Tout marquer comme lu")}</button>}
      </div>

      {state.items.length > 0 && (
        <div className="nt-filters" role="tablist" aria-label={t("Filtrer par type")}>
          {NOTIFICATION_CATEGORIES.filter((item) => item.id === "all" || counts[item.id]).map((item) => (
            <button key={item.id} type="button" role="tab" aria-selected={category === item.id} onClick={() => setCategory(item.id)}>
              {t(item.label)}{item.id !== "all" && <small>{counts[item.id]}</small>}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <section className="mh-empty">
          <span className="mh-empty-icon" aria-hidden="true"><Bell size={26} /></span>
          <h2>{t("Aucune notification")}</h2>
          <p>{t("Vous serez prévenu ici à chaque étape : visites, options 24 h, paiements, dossier et sécurité du compte.")}</p>
        </section>
      ) : (
        groups.map((group) => (
          <section key={group.id} className="nt-group" aria-labelledby={`nt-group-${group.id}`}>
            <h2 id={`nt-group-${group.id}`} className="nt-group-title">{t(group.label)}</h2>
            <ul className="nt-list">{group.items.map((item) => <NotificationCard key={item.id} item={item} onOpen={open} />)}</ul>
          </section>
        ))
      )}
    </div>
  );
}
