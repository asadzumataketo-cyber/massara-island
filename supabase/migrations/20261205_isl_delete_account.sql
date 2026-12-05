-- 島の削除：認証・確認・戦闘判定・関連データ削除を単一トランザクションで行う。
-- 既存データの孤立行は別途調査する。NOT VALIDでも新規参照と削除時の整合性は守る。
alter table public.isl_battles add constraint isl_battles_delete_attacker_fk foreign key (attacker) references public.isl_players(id) on delete cascade not valid;
alter table public.isl_battles add constraint isl_battles_delete_defender_fk foreign key (defender) references public.isl_players(id) on delete cascade not valid;
alter table public.isl_raids add constraint isl_raids_delete_attacker_fk foreign key (attacker) references public.isl_players(id) on delete cascade not valid;
alter table public.isl_raids add constraint isl_raids_delete_defender_fk foreign key (defender) references public.isl_players(id) on delete cascade not valid;

create or replace function public.isl_delete_account(p_id uuid, p_secret_hash text, p_confirm text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  p public.isl_players%rowtype;
begin
  select * into p from public.isl_players where id = p_id for update;
  if not found or p.secret_hash is distinct from p_secret_hash then return 'auth'; end if;
  if p_confirm is distinct from p.name then return 'confirm'; end if;
  if p.battle_until > clock_timestamp() or exists (
    select 1 from public.isl_battles
    where (attacker = p_id or defender = p_id)
      and (done is not true or result is null)
  ) then return 'battle'; end if;
  delete from public.isl_battles where attacker = p_id or defender = p_id;
  delete from public.isl_raids where attacker = p_id or defender = p_id;
  delete from public.isl_code_uses where player = p_id;
  delete from public.isl_players where id = p_id;
  return 'ok';
end;
$$;
revoke execute on function public.isl_delete_account(uuid,text,text) from public, anon, authenticated;
grant execute on function public.isl_delete_account(uuid,text,text) to service_role;
