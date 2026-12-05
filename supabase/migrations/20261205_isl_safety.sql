-- 通報・ブロック：サーバーのservice roleだけが操作する。
create table public.isl_reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.isl_players(id) on delete cascade,
  target uuid not null references public.isl_players(id) on delete cascade,
  reason text not null check (reason in ('name','cheat','other')),
  note text not null default '' check (char_length(note)<=300),
  created_at timestamptz not null default now(),
  report_day date generated always as ((created_at at time zone 'Asia/Tokyo')::date) stored,
  handled boolean not null default false,
  check (reporter<>target),
  unique(reporter,target,report_day)
);
alter table public.isl_reports enable row level security;
create index isl_reports_target_idx on public.isl_reports(target);
create index isl_reports_handled_idx on public.isl_reports(handled,created_at);
create table public.isl_blocks (
  player uuid not null references public.isl_players(id) on delete cascade,
  target uuid not null references public.isl_players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(player,target),
  check (player<>target)
);
alter table public.isl_blocks enable row level security;
create index isl_blocks_target_idx on public.isl_blocks(target);
