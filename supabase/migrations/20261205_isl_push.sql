-- 通知登録は本人認証済みEdge Functionのservice roleからのみ行う。
create table public.isl_push (
  player uuid not null references public.isl_players(id) on delete cascade,
  token text primary key check (char_length(token) between 16 and 512),
  platform text not null check (platform in ('ios','web')),
  created_at timestamptz not null default now()
);
alter table public.isl_push enable row level security;
revoke all on public.isl_push from anon, authenticated;
grant select,insert,update,delete on public.isl_push to service_role;
create index isl_push_player_idx on public.isl_push(player);
