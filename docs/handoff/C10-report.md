# C10 PWA（スマホブラウザ版）

C7と独立し、Claude作業ブランチから分岐。index.html、game.jsには直接変更していない。

## 成果物
manifest.webmanifest、sw.js、pwa-register.js、power.js、scripts/icons.mjs、tests/pwa.test.js。
キャッシュは公開静的ファイルの明示的な許可リストのみ。Supabase API、第三者CDN、POST、クエリ付き通信は保存しない。CACHE_VERSIONを更新して古いキャッシュを削除する。アプリ利用中の強制更新は行わない。

## Claudeの取り込み手順
1. Node 22で npm install --no-save --package-lock=false sharp@0.34.5 を実行し、node scripts/icons.mjs で既存 assets/ui/app-icon.webp からPNG3点を作る。生成した assets/ui/pwa-192.png、pwa-512.png、pwa-maskable-512.png をコミットする。元絵は変更しない。
2. index.htmlのheadへ <link rel="manifest" href="manifest.webmanifest"> を追加。既存のtheme-colorを #14213d に、既存のapple-touch-iconのhrefを assets/ui/pwa-192.png に変更する。末尾のmodule scriptの前後に <script type="module" src="pwa-register.js"></script> を追加する。
3. game.jsの冒頭に import { shouldRender } from './power.js'; を追加。描画ループの requestAnimationFrame(loop); の直後、時間計算や通信処理を飛ばさない位置で描画分だけ if (!shouldRender()) return; を適用。現行ループの処理を確認して挿入する。
4. HTTPSでiOS Safariの「共有→ホーム画面に追加」、Android Chromeでインストールを実機確認する。

## 注意点
- PNG3点は生成スクリプトのみ。現環境ではsharpの取得とWebPの変換ができず、実際のPNGは未生成。インストール検証前に必ず生成する。
- three.js/OrbitControlsとGoogle Fontsが現在CDN参照のため、完全オフラインでの起動は保証しない。C7のローカル同梱と合わせる。ゲームの状態・戦闘はオンライン必須。
- 既存キャッシュを維持するため、静的ファイル変更時はバージョンを上げ、デプロイ順序を管理する。
- tests/pwa.test.jsを3件追加。manifest値・許可リストの静的チェック済み。npm test全件、sharp、PWA実機、SWブラウザ動作は未実行。コードの本流と本番環境を変更していない。

## CIによる追記
GitHub Actions run 47484160002 成功。元のapp-icon.webpからPNG3点を生成・寸法検査し、assets/ui/へ格納した。npm test全件成功（# tests 149 / # pass 149 / # fail 0）。実機検証とindex/gameへの接続は未実施。以前のPNG未生成・npm test未実施の記述はこの追記で更新する。
