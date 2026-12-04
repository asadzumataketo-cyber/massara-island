-- 直接戦闘の記録と、守る側の「戦闘中」の期限
create table isl_battles (id uuid primary key default gen_random_uuid(), attacker uuid not null, defender uuid not null, seed int not null, snap jsonb not null, army jsonb not null, created_at timestamptz default now(), ends_at timestamptz not null, done boolean default false, result jsonb);
alter table isl_battles enable row level security;
alter table isl_players add column battle_until timestamptz;
