# C4 通報・ブロック・名前のフィルター

- C3を親にした。ルートとEdge Functionに同一のnames.js/names-ng.jsを置き、joinを厳格化。名前変更actionは元のサーバーにないため追加していない。
- 通報は本人認証、相手の存在、reason、note最大300文字を確認。同じ相手への通報は日本時間の日付ごとに1回、DBの一意制約で並行リクエストも防止。
- ブロックは双方の新規対戦・偵察・スパイ・旧raidを拒否し、targets/listから除外。ランキングはid/secretを送った場合のみ名前をマスクする（旧公開ランキングは互換性のため残した）。
- 新規2表はRLS有効・ポリシーなし、島削除時に関連行をCASCADE。
- 名前フィルターは初期リストであり完全ではない。英語の単語境界で誤検知を抑える一方、意図的な表記回避の全検知は保証しない。既存の名前の検査、通報を確認・処分する運用、問い合わせ窓口、表示中の通報・ブロックUIを公開前に整備する。
- ブロック時点で進行中の戦闘は精算を許す。すべての並行競合を原子的に阻止する仕組みは未検証。

## API
すべてPOST JSON。id/secretは通常通り。report {target,reason:'name'|'cheat'|'other',note?:string}、block/unblock {target} は成功時 {ok:true}。blocks は {list:[{target,created_at}]}。rankingは個人化にid/secretを必ず添付すること。

## 検品・残作業
新規tests/names.test.js、tests/safety.test.jsの7件とC3の3件をローカルNode 22で実行し、10件合格。C4のテスト対象8ファイルとGitHubのblob SHA一致を確認。既存npm test全件・Deno型検査・SQL実DBテストは未実施。UI、本番Supabase、Claude側ファイルは変更なし。C3の検証と共に、検証環境でmigration適用・同時通報・ブロックからの直接アクセス・アカウント削除を確認してから取り込む。
