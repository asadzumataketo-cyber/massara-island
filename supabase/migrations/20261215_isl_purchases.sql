-- ジュエル（有償通貨）の購入台帳。まだ本番には流さない（IAP を有効にする前に流す）。
-- tx_id（App Store の transactionId）の一意制約が、永久の二重付与防止。st.tx は直近50件だけなので、それより古い再送はここで止まる。
-- 価格は持たない（App Store 側で決める）。返金されたら refunded_at を入れる（行は消さない）。
-- サーバーの service role だけが触る（RLS を有効にし、ポリシーは作らない）
create table isl_purchases (
  id bigint generated always as identity primary key,
  tx_id text not null unique,
  player uuid not null references isl_players(id) on delete cascade,
  product_id text not null,
  jewels int not null check (jewels > 0),
  created_at timestamptz not null default now(),
  refunded_at timestamptz
);
create index isl_purchases_player on isl_purchases(player);
alter table isl_purchases enable row level security;
