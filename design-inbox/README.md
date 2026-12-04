# デザインの受け取り箱（design-inbox）

デザイン担当（ChatGPT）はここに画像を置く。開発側（Claude）が取り込み、ゲームに組み込む。

## 置き方
- ブランチ: `main` の `design-inbox/` に置く（コードのフォルダには触らない）
- 1つの画像に1つの絵。文字は入れない（題字だけ例外）
- 透過PNG・sRGB。迷ったら大きめに

## ファイル名と大きさ
| ファイル名 | 中身 | 大きさ |
|---|---|---|
| icon-wood.png / icon-stone.png / icon-iron.png / icon-food.png / icon-energy.png / icon-aurum.png | 素材6種 | 512×512 透過 |
| icon-trophy.png / icon-power.png / icon-shield.png | トロフィー・総合力・保護 | 512×512 透過 |
| nav-build.png / nav-train.png / nav-sortie.png / nav-codex.png / nav-shop.png | 下の5ボタン（文字なし） | 512×512 透過 |
| char-minerva.png / char-jupiter.png / char-neptune.png / char-accipiter.png / char-legionarius.png / char-sagittarius.png / char-pedes.png | キャラ全身 | 縦1536px 透過 |
| card-（上と同じ名前）.png | 胸から上 | 1024×1024 透過 |
| logo.png | 題字 INSULA LEGIONIS ―ローマの島開拓戦記― | 横1600px 透過 |
| title-bg.jpg | タイトル背景（文字・ボタンなし。大事な絵は上6割） | 1290×2796 |
| app-icon.png / app-icon-maskable.png | アプリのアイコン（角を丸めない／絵を中央8割に収めた版） | 1024×1024 |
| og.png | 共有用 | 1200×630 |
| bld-<建物名>.png | 建物の絵（同じ角度でそろえる） | 512×512 透過 |
| story.md | ミネルヴァのセリフ（1話3〜5行×3話） | 文章 |

建物名: hut, house, lumber, quarry, farm, fisher, store, well, tower, hideout, mine, barracks, wall, fulmen, onsen

上の表に無いものは、分かる名前で置けばよい。
