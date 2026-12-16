-- AlmaDwell · Le wallet est réservé aux étudiants (après 202611250001, 202611250002 et 202612140002).
-- Les clients (propriétaires) et l'équipe n'ont aucune relation avec le wallet : ni portefeuille, ni
-- montant de départ, ni code de parrainage. Même règle que 202612120001 : tout compte relié à un client
-- (landlords.user_id) ou à l'équipe (staff_members.user_id) n'est pas un étudiant.
--
--   • ensure_wallet / wallet_credit ne créent ni ne créditent plus de portefeuille pour ces comptes ;
--   • les portefeuilles existants des clients et de l'équipe sont SUPPRIMÉS, avec leurs mouvements
--     (montant de départ, gains éventuels). Leurs codes de parrainage n'existent donc plus ;
--   • les parrainages « en attente » faits avec le code d'un client ou de l'équipe sont annulés
--     (le code de l'étudiant qui l'a saisi est libéré pour une prochaine location) ;
--   • un compte qui devient client ou membre de l'équipe perd son portefeuille automatiquement
--     (un compte client est d'abord créé dans Auth, puis relié à sa fiche client).

-- ---------------------------------------------------------------------------
-- 1. Qui a droit à un portefeuille
-- ---------------------------------------------------------------------------
create or replace function public.is_wallet_student(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user is not null
    and not exists (select 1 from public.staff_members s where s.user_id = p_user)
    and not exists (select 1 from public.landlords l where l.user_id = p_user);
$$;
revoke execute on function public.is_wallet_student(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Création et crédit : étudiants seulement (même corps que 202611250001, plus la règle)
-- ---------------------------------------------------------------------------
create or replace function public.ensure_wallet(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_start numeric(12,2);
  v_rows integer := 0;
begin
  if p_user is null or not public.is_wallet_student(p_user) or exists (select 1 from public.wallets where user_id = p_user) then
    return;
  end if;
  v_start := coalesce((select start_wallet from public.app_settings where id), 0);

  -- Retry on the (rare) collision of a random code.
  for attempt in 1..20 loop
    begin
      insert into public.wallets (user_id, referral_code, balance_tnd, start_amount_tnd)
      values (p_user, public.generate_referral_code(), v_start, v_start)
      on conflict (user_id) do nothing;
      get diagnostics v_rows = row_count;
      exit;
    exception when unique_violation then
      if attempt = 20 then
        raise;
      end if;
    end;
  end loop;

  if v_rows = 1 and v_start > 0 then
    insert into public.wallet_transactions (user_id, kind, amount_tnd, balance_after_tnd, label)
    values (p_user, 'start_bonus', v_start, v_start, 'Bonus de bienvenue');
  end if;
end;
$$;

create or replace function public.wallet_credit(p_user uuid, p_kind text, p_amount numeric, p_label text, p_referral uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_balance numeric(12,2);
begin
  if p_user is null or p_amount is null or p_amount <= 0 or not public.is_wallet_student(p_user) then
    return;
  end if;
  perform public.ensure_wallet(p_user);
  update public.wallets set balance_tnd = balance_tnd + p_amount, updated_at = now()
  where user_id = p_user
  returning balance_tnd into v_balance;
  if v_balance is null then
    return;
  end if;
  insert into public.wallet_transactions (user_id, kind, amount_tnd, balance_after_tnd, label, referral_id)
  values (p_user, p_kind, p_amount, v_balance, left(p_label, 200), p_referral);
end;
$$;

revoke execute on function public.ensure_wallet(uuid) from public, anon, authenticated;
revoke execute on function public.wallet_credit(uuid, text, numeric, text, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Nettoyage des comptes clients et équipe
-- ---------------------------------------------------------------------------
update public.referrals set status = 'cancelled', cancelled_at = now()
where status = 'pending' and not public.is_wallet_student(owner_id);

-- wallet_transactions.user_id references wallets: the movements go with the wallet (on delete cascade).
delete from public.wallets w where not public.is_wallet_student(w.user_id);

-- ---------------------------------------------------------------------------
-- 4. Un compte relié à un client ou à l'équipe perd son portefeuille
-- ---------------------------------------------------------------------------
create or replace function public.drop_wallet_of_non_student()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.user_id is not null then
    update public.referrals set status = 'cancelled', cancelled_at = now()
    where status = 'pending' and owner_id = new.user_id;
    delete from public.wallets where user_id = new.user_id;
  end if;
  return new;
end;
$$;
revoke execute on function public.drop_wallet_of_non_student() from public, anon, authenticated;

drop trigger if exists landlords_drop_wallet on public.landlords;
create trigger landlords_drop_wallet
after insert or update of user_id on public.landlords
for each row execute function public.drop_wallet_of_non_student();

drop trigger if exists staff_members_drop_wallet on public.staff_members;
create trigger staff_members_drop_wallet
after insert or update of user_id on public.staff_members
for each row execute function public.drop_wallet_of_non_student();

notify pgrst, 'reload schema';
