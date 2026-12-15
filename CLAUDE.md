# まっさら島（massara-island）

何もない島で素材を集めて街を育て、他のプレイヤーの島を偵察・スパイ・略奪する**非同期対戦**ゲーム。全国配信が目標。「クオリティの高いクソゲー」（理不尽だけど笑える事件）がコンセプト。

## 返答のルール
- 返答・途中経過・質問はすべて日本語。英語の文章は使わない（コマンドやエラー文の引用は可）。

## 構成
- `index.html` / `game.js`：画面。three.js r128（CDN）、ビルドなしの静的サイト。Vercel でそのまま公開。
- `rules.js`：数値とルール。画面とサーバーで**同じファイルを共有**。
  - 変更したら `supabase/functions/island/rules.js` にもコピーして、Edge Function を再デプロイすること。
- `supabase/functions/island/index.ts`：サーバー（Supabase Edge Function `island`、verify_jwt は false）。採取・建築・開拓・偵察・スパイ・略奪の判定はすべてここ。画面側は表示と操作だけ。
- `.vercelignore`：`supabase/` と README は公開しない。

## サーバーとデータ
- Supabase プロジェクト：`efootball-friends-league`（ref `ybotqkapbsfkkrlibkyh`）に**同居**。無料プランの上限のため。
  - リーグのテーブルには触らない。ゲーム用は `isl_` で始まるものだけ。
- テーブル：`isl_players`（st に島の状態を JSON で保存、ver で楽観ロック）、`isl_raids`（攻撃の履歴）。RLS 有効・ポリシーなし＝Edge Function（service role）からのみ読み書き。
- ログイン：Supabase Auth は使っていない。`join` で id と secret を発行し、secret は SHA-256 で保存。端末の localStorage に保存、「引き継ぎコード」（id.secret）で別端末に移せる。
- API：`POST https://ybotqkapbsfkkrlibkyh.supabase.co/functions/v1/island` に `{act, id, secret, ...}`。
  - act：join / state / gather / build / demolish / expand / scout / spy / raid / targets / history / ranking
- 時間経過：`settle()` がアクセスのたびに前回からの経過分（最大8時間）を進める。

## ゲームの決まりごと（現状）
- 新規は8時間、攻め込まれた後は壊された割合に応じて2時間または6時間の保護（数値は rules.js）。攻撃すると自分の保護は消える。
- スパイ失敗で村人が寝返る、カラス・家出・宝箱・温泉などのランダム事件はわざと理不尽にしている。

## 今後の候補
- ガチャ（建物の「設計図」が出る。建てるには素材が必要）
- 相手の島を見に行く画面、通知
- 本格公開前：Supabase を専用プロジェクトへ移す、正式なログイン、課金（確率表示・コンプガチャ禁止などの法令確認）

## 動作確認のしかた
- テスト用の島を `join` で作り、SQL で保護を外したり素材を足したりして攻撃を試す。終わったらテスト用の島は消す。
