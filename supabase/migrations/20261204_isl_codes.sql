-- プロモコード（合言葉）。サーバーの service role だけが触る（RLS を有効にし、ポリシーは作らない）
create table isl_codes (code text primary key check (code = upper(code)), reward jsonb not null, max_uses int, uses int not null default 0, expires_at timestamptz, note text, created_at timestamptz default now());
create table isl_code_uses (player uuid not null references isl_players(id) on delete cascade, code text not null references isl_codes(code) on delete cascade, used_at timestamptz default now(), primary key (player, code));
alter table isl_codes enable row level security;
alter table isl_code_uses enable row level security;
