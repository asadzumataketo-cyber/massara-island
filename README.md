# まっさら島

何もない島から素材を集めて街をつくり、友達の島を偵察・スパイ・略奪する非同期対戦ゲーム。

- 画面: `index.html` / `game.js`（three.js、ビルド不要の静的サイト。Vercelでそのまま公開）
- ルール: `rules.js`（画面とサーバーで共有。数値調整はここ）
- サーバー: `supabase/functions/island/`（Supabase Edge Function。判定はすべてここ）
  - `rules.js` を変えたら `supabase/functions/island/rules.js` にもコピーして再デプロイする
- データ: Supabase の `isl_players` / `isl_raids`（Edge Function からのみ読み書き）
