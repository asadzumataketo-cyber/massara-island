# C3 島の削除

## 変更
- Edge Functionの delete_account と純粋判定 account.js、トランザクション用SQL、Nodeテストを追加。
- 合言葉は既存sha方式、島名は完全一致。防衛のbattle_untilと未精算の攻撃・防衛戦を拒否する。
- SQLで認証を再確認し、関連4表を同一トランザクションで削除。新規の孤立した戦闘・襲撃行を防ぐ外部キーをNOT VALIDで追加。
- 他の島に残るscout/cdキーは現状の対象一覧が実在行のみを読むため無害。コード使用回数は減らさない。

## 呼び出し
POST JSON: { "act": "delete_account", "id": "...", "secret": "...", "confirm": "現在の島名" }
成功: {"ok":true}。画面は成功後のみ端末の保存情報を消しタイトルへ戻す。

## 検品・保留
- 新規account.test.jsの3テストをNode 22で実行し、3件合格。ローカルの3対象ファイルとGitHub上のGit blob SHAが一致することを確認。既存テストを含むnpm test全件は未実行（リポジトリのcloneがネットワーク制限で不可、CI追加もAPIエラー）。実DBの競合テストも未実施。
- 本番には反映していない。Claudeが検証DBでmigration適用、権限、外部キーと既存データ、並行するbattle_start/battle_end/raid/redeemとの競合を確認してから取り込むこと。
- 既存戦闘精算は複数の独立したDB操作からなる。全ての操作との完全な原子性はこの変更だけでは保証できない。特に精算中にresultが書かれた直後の削除、旧raidとの競合を要確認。
- done=trueかつresult=nullの故障記録は削除を保留する。運用側で修復が必要。
- C4/C6の新規個人データ表はON DELETE CASCADEを利用すること。
- 指定の画面、本番DB、Claudeブランチは変更しない。
