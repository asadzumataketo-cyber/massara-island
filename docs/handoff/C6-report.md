# C6 プッシュ通知（サーバー準備）

- C5を親にしてpush.js・isl_push・3 action・テストを追加。
- iOSのAPNs用。通知の許可を得てからアプリ側で登録する。webは登録のみでWeb Push配送は未実装。
- battle_end精算成功後、防衛側の通知設定を確認してAPNsに送る。訓練完了・保護終了前は文言と共通送信関数のみ（定期処理は別）。
- APNS_KEY_ID, APNS_TEAM_ID, APNS_KEY, APNS_TOPIC が揃わなければ送らない。APNS_SANDBOX=trueで開発環境。ES256 JWTを45分キャッシュ。鍵や端末トークンをログに出さない。失敗は本来の精算に影響させない。
- 端末の登録はtoken単位のupsert、解除は本人のtokenのみ。削除時はCASCADE。端末移行時には旧登録を上書きする。端末ごとの通知許可確認と登録・解除、トークン再発行処理はアプリ側で実装する。
- 送信は最大20端末・2.5秒の通信タイムアウト。通知はベストエフォートで再配信キューなし。APNsの410応答による無効登録削除、送信回数制限、環境別トークン管理、通知設定と送信の競合は今後の運用課題。
- APNsはHTTP/2を要求する。Supabase Edge Runtimeから実際にHTTP/2接続できることを検証環境で確認する。不可なら別の認証済み配送サービスが必要。

## API
POST {act:'push_register'|'push_unregister',id,secret,platform:'ios'|'web',token} → {ok:true}
POST {act:'notify_set',id,secret,notify:{attacked?:boolean,troops?:boolean,shield?:boolean}} → 通常view + out.notify。view.notifyは既定値を含む。

## 検品
新規Nodeテスト5件を追加。関数の独立チェック（既定設定、文言、設定欠落、トークン）を実施。npm test全件、実DB、APNs配送、Deno型検査は未実行。鍵は未設定。本番環境・Claude作業中のファイルは未変更。
参考: https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns
