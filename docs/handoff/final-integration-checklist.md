# C1〜C10 検収用最終引き継ぎ（制作途中の状態）

2026-12-05。C1以外の9タスクはブランチ納品済み。C1は制作中。アプリの公開完了を意味しない。

## ブランチ一覧

| 仕事 | ブランチ | 確認時点の先頭コミット | 状態 |
|---|---|---|---|
| C2 | chatgpt/C2 | 8fbc1fcb5e1be2dc265011d956e66972277cc3fe | 静的HTML・掲載原稿。公開情報の差替え待ち |
| C3 | chatgpt/C3 | 47a8a165743cfe2ae1bf7685569828b6b62aa058 | C7の統合テスト合格、検証DB未確認 |
| C4 | chatgpt/C4 | d0e787cd8c270f010925c724ec8c05ea1e3d7fd7 | 同上、画面・運用接続待ち |
| C5 | chatgpt/C5 | 48dd0402ab8d8747f8df2a4088cc5283a8dc3d88 | 同上、兵上限と換算値は確認要 |
| C6 | chatgpt/C6 | 2989046af240f27259e31a4b0dbe938d1244a45b | 同上、実APNs未検証 |
| C7 | chatgpt/C7 | 35c1170e218c21eddedb287a6c9c7004b9678cc5 | npm ci・署名なしiOSビルド成功 |
| C8 | chatgpt/C8 | 56a3edb46306528c035099cc70bb5ef8fa6f2d57 | セリフ・図鑑原稿 |
| C9 | chatgpt/C9 | 1bf1d3f6017e42368b76194bbd6645d86fc85c7c | 将来イベント仕様。実装対象外 |
| C10 | chatgpt/C10 | a40c3f1616d34460b086023d306c1d064903a1af | テスト・アイコン生成成功、画面接続待ち |

C7にはC3〜C6の変更を含む。順番に差分を検収し、C7の取り込みで重複適用しない。C2、C8、C9、C10は独立。Claude本流の確認時点は22e31146da45d2d7daa67eab36c5a76b36319cc9。各ブランチの土台が異なるので、現在の本流と必ず差分確認・競合解消する。特にpackage.json、rules.js、サーバー、PWAキャッシュ、画面への接続をレビューする。

## 証跡
- C7 統合テスト174/174、Xcode成功: https://github.com/asadzumataketo-cyber/massara-island/actions/runs/47484035827
- Simulator App.app成果物: https://github.com/asadzumataketo-cyber/massara-island/actions/runs/47484383328
- 固定lockfileを使う最新CI成功: https://github.com/asadzumataketo-cyber/massara-island/actions/runs/47484626820
- C10 テスト149/149、PWAアイコン生成: https://github.com/asadzumataketo-cyber/massara-island/actions/runs/47484160002
- C10 最新CI成功: https://github.com/asadzumataketo-cyber/massara-island/actions/runs/47484418085

## 統合・β公開の判定チェック

- [ ] C1正式画像48点を指定ファイル名でmain/design-inboxに納品・検収（詳細はC1-checklist.md）。アプリ内の暫定素材を更新。
- [ ] C2/C7/C8/C9/C10の差分をレビューし本流へ取り込み。C3〜C6はC7内に含む。最新本流でnpm testとiOS CIを再実行。
- [ ] 検証用DBでC3/C4/C6のSQLを順番に適用。isl_以外の表は触らない。RLS、本人認証、削除・戦闘・報酬の競合、報告重複、ブロックの実効性をテスト。C3は既存の襲撃・精算の並行処理も要検証。
- [ ] UIから島の削除・通報・ブロック・ガチャ・通知登録解除が実際に使える。所有隊長を選ぶ仕組み、ガチャ再送時の二重消費、ブロック時の全表示、通知設定の反映を確認。
- [ ] 通報対応窓口・運用担当を決める。名前フィルターの誤検知、既存名、ランキングや履歴の表示を確認。
- [ ] 初回召喚、島の建設・採集・訓練、偵察30秒・戦闘90秒・延長30秒、結果反映、保護、ランキング、引継ぎ、削除を2端末で試す。
- [ ] iOSとAndroidのPWAインストール、オフライン時の案内、再接続、画面非表示時の描画停止、更新キャッシュを確認。
- [ ] iOSアプリのWeb資産同梱、縦画面、ノッチ余白、ネイティブ通知・振動、ショップ非表示、起動画面、実機での性能・発熱・クラッシュを確認。
- [ ] Apple Developer Program、専用Bundle ID、署名証明書、プロビジョニング、APNsとASCキーを安全に設定。TestFlightに署名済みビルドを手動アップロードし実機で確認。鍵はGitやチャットへ貼らない。
- [ ] 規約・プライバシー・サポートの事業者名と連絡先を埋め、公開URLを確認。提出版の実態に合う年齢区分、プライバシーラベル、暗号化申告、審査メモ、実機スクリーンショット。法務専門家の確認。
- [ ] βテストの問題を修正し、検証結果を承認してから本番DBに反映・App Store審査へ提出。公開の判断は運営者が行う。

## 保留事項
C1正式素材と画像転送、UI統合、実DB・APNs・署名・実機検証、運営情報の確定は未完了。C9は将来仕様でありβ時点の必須実装ではない。NodeテストとSimulatorビルド成功は本番の安全性やApp Store審査通過を保証しない。最新Claude本流で再検証を必ず行う。
