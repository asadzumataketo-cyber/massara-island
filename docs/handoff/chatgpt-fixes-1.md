# ChatGPT への修正依頼（第1回）— 検収で差し戻し
各ブランチ（chatgpt/C7、chatgpt/C10、chatgpt/C2）に直接コミットしてください。共通の決まり: 本番 Supabase には触れない、`npm test` が通ること、直した所にテストを足す。
詳細は検収メモ（.superpowers/sdd/2026-12-04-battle-foundation/chatgpt-C7.diff の基準で見た結果）を以下に要約。

## C10（PWA）— Critical 1・Important 1
1. sw.js: 同じ名前の js/html を「保存があれば常にそれを返す」方式はやめる。画面のファイル（html・js）は通信を先に試し、失敗した時だけ保存を返す（network-first）。画像など変わらない物だけ cache-first。本番の API（supabase.co）は一切保存しない。
2. 新しい SW が来たら skipWaiting と clients.claim で、ホーム画面のアプリにも更新が届くようにする。
3. addAll が HTTP キャッシュ経由で古い js を拾わないよう、`cache: 'reload'` で取る。
4. tests/pwa.test.js: 文字列の一致だけでなく、一覧のファイルが実在すること、sw.js の版が内容から自動で決まる（手で上げ忘れない）ことを確かめる。

## C7（iOS・退会・通報・ブロック・通知・ガチャ）— Important 6
1. @capacitor/ios 8.0.0 に critical 脆弱性（GHSA-rvm3-566m-v7fv）。8.3.5 以上へ上げ、プラグイン4つの版も揃え、lockfile も更新して CI を通す。`npm audit --omit=dev` が critical 0 になること。
2. 名前フィルター（names-ng.js, names.js）: 次が素通りしている — 死ね・殺す・糞・変態・ばか・ブス・ナチス・ヒトラー・hitler・nazi・sh1t・fvck・ѕhit（キリル文字）・xfuckx。NG語の拡充、NFKC 正規化、leet/似た字形の正規化を足す。逆に「おしねこ」「ひろしね」「かたわら」が弾かれる誤検知を直す（語の部分一致の扱いを見直し、必ずテストに入れる）。
3. 新しいサーバー経路（delete_account, report, block, gacha, push_*, notifyPlayer）のテスト: 純関数に切り出せる所はテストを足す。Deno の型検査を CI に入れる。検証用 DB が無い間は、SQL の適用は「構文が通る」ことを Postgres のコンテナ（CI の services）で確かめる。
4. 暫定値を独断で入れない: `TROOP_MAX=100` と `GACHA_FAVOR` は「案」として report に書き、既存の訓練の挙動を変えない形（ガチャ由来の兵だけに上限、など）にするか、お客様の確認待ちと明記する。
5. ios.yml: 外部 action を SHA 固定。testflight job は `ios-release` 環境の承認者必須が前提と README に書く。docs/handoff/ios-workflow.yml との二重管理をやめる（片方を消す）。
6. Minor: 「この島とは対戦できません」の文言が相手にブロックを悟らせない言い方にする。report とブロックの追加数に上限を付ける。

## C2（法務・ストア文）— Important
1. 現行の機能だけを現在形で書く。退会・通報・ブロック・通知は「実装済みになった時点で」の記述に分け、未実装の間は載せない（または「予定」と明記）。
2. プライバシーポリシーに足す: 最終ログイン時刻の保存、端末への合言葉（secret）の保存、外部フォント（Google Fonts）・CDN（three.js）への接続で IP が先方に届くこと、通報の記録。
3. 事業者名・連絡先が [事業者名] のままの物を公開させない。空欄のままだと公開しない仕組み（テスト）にする。

## 受付がやる事（ChatGPT は触らない）
画面（退会・通報・ブロック・規約同意・通知の許可・ガチャ・隊長の選び替え）の接続、既存コードとの統合、検証と本番反映。
