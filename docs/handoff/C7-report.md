# C7 iPhoneアプリ化・Macなしビルド

## 変更
C6を土台にCapacitor 8系（固定8.0.0）、Node 22、iOS、PushNotifications、Haptics、three.js r128、esbuild、sharpを追加。www/は公開ファイルだけ生成。three.jsとOrbitControlsをnpmから同梱し、Google FontsはOSフォントへフォールバック。元index.html/game.jsは変更せずwww版のみショップ非表示、PWA登録除去。既存画面はsafe-areaを使っているので保持。

macOSでcap add ios --packagemanager SPM後にprepare:iosを実行し、縦画面、暗号化宣言、濃紺の起動画面、暫定アイコン、APNsコールバック・署名用entitlementsを設定。iOSプロジェクト自体はCI生成方式。

## ローカル（macOS）またはCI
npm install（初回はnpm lockfileを生成・検証してコミット。現環境で生成できず未収録）
npm test
npm run build:www
npx cap add ios --packagemanager SPM
npm run prepare:ios
npx cap sync ios
xcodebuild -project ios/App/App.xcodeproj -scheme App -configuration Debug -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build

## ネイティブ機能の接続
認証済みのcall(act,body)を渡して、設定画面の通知許可操作から globalThis.LegionisNative?.enablePush(call) を呼ぶ。拒否時はゲームを続行。解除はdisablePush(call)、通知をすべてOFFにする操作もnotify_setで行う。前景の通知受信で振動、ゲーム内イベントでも attackHaptic() を呼べる。初回起動時に勝手に許可を求めない。通知のトークン未取得・再発行・端末移行の扱いは実機確認。

## Apple側で必要な作業
1. Apple Developer Program登録（既存契約があれば利用）。本ゲーム専用Bundle IDを作る。com.example.insulalegionisは仮値で公開不可。
2. Certificates, Identifiers & ProfilesでApp IDを作成しPush Notifications capabilityを有効化。
3. Apple Distribution証明書と秘密鍵入りp12、App Store配布用プロビジョニングプロファイルを用意（信頼できるMacや署名管理環境で作成）。App Store Connectでアプリレコードを作成。
4. App Store ConnectのAPIキー（Key ID、Issuer ID、p8）とAPNs用の別のキーを用意。鍵そのものをGitやチャットに貼らない。APNsはC6の環境変数として検証環境に設定し、実機の開発/本番環境を区別する。
5. GitHubの保護されたEnvironment ios-releaseに署名用・ASC用のsecretsとvarsを設定。手動実行の明示的なupload入力がある場合だけTestFlight用ビルドを送る。証明書、プロファイル、APIキーは運営者が管理。公開App Storeへの提出・リリースは別操作。
6. C2の文章とURL、C3/C4の削除・通報UI、C6の実機通知、ショップ非表示、C1の最終アイコンを確認してから申請。免除暗号化の宣言は最終ビルドの使用技術に合わせ再確認。

## 検品・保留
- package/config、公開ファイルallowlist、ネイティブ接続口の静的テスト3件を追加。npm install、npm test全件、Xcode、署名、実機、アップロードは未検証。ネットワーク制限により依存関係とlockfileの取得不可、Mac実行環境なし。
- CIの実行に必要なworkflowは別ファイルで用意。権限で.github/workflowsへの登録が拒否される場合はdocs/handoff/ios-workflow.ymlをClaude側でコピーする。
- 今のapp-icon.webpは小さな仮画像なので、App Store提出用には1024pxの正式原画を使うこと。
- 本番Supabase、既存画面ファイル、Claude作業ブランチを変更していない。

参考: https://capacitorjs.com/docs/v8/getting-started/environment-setup
https://capacitorjs.com/docs/v8/apis/push-notifications
https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/

## 2026-12-05 統合検証の追記
- GitHub Actions run 47484035827（C7 a0d7e58）：npm test 174件全合格、npm install、www生成、cap add ios、prepare:ios、cap sync ios、Xcodeの署名なしSimulatorビルドすべて成功（BUILD SUCCEEDED）。TestFlightは指定されていないためスキップ。
- 初回CIのボットデータ互換性エラーはC5/C6/C7で修正済み。Claude担当のボット生成器・seed SQLは未変更。
- .github/workflows/ios.ymlに正式に登録済み。実機・本番APNs・署名付きビルド・実DBは未検証。リリース時はC2/C8/C9/C10を別途取り込む。
- 署名用のsecretsは必要な各stepだけに限定した。公開ブランチで秘密鍵をログ出力しない。ios-release環境の承認・ブランチ制限を運営者が設定すること。
- 以前のCI未実施の記載はこの追記で更新する。

- run 47484383328も全テスト・Simulatorビルド・成果物保存に成功。npm installから生成したpackage-lock.jsonを検査してリポジトリに格納した。以降はnpm ciを使用する。シミュレーター用App.appは同runのArtifacts「legionis-ios-simulator」に保存済み（実機用IPAではない）。
