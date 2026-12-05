# C1 制作台帳・検収基準

2026-12-05 時点。指定元は `claude/battle-chaos-design:design-inbox/README.md`。画像48点と文章1点。画像納品先は **main の design-inbox/** に限定。コード本流に画像を直接組み込まない。

## 状況
- main登録済み：仮素材14点。正式な高精細素材としては未検収。
- 別途ZIP：legionis_C1_individual_assets.zip（char-minerva.png, card-minerva.png, icon-wood.png）。寸法とRGBA透過を確認。木は既存ファイルの差替え候補。ZIP3点はmainに未登録。ミネルヴァの絵と木は検収前。
- mainとZIPを合わせて異なるファイル名16/48、欠品32/48。既存仮素材も正式版への差替え・検収が残る。画像48点の正式納品完了とは扱わない。
- story.mdはC8のdocs/story/story.mdから案内3話を取り込む。重複した原稿の管理に注意。

## ファイル台帳

| ファイル名 | 指定 | 状態 |
|---|---|---|
| icon-wood.png | 512×512 透過 | 仮素材登録済み・改良版ZIP |
| icon-stone.png | 512×512 透過 | 仮素材登録済み |
| icon-iron.png | 512×512 透過 | 仮素材登録済み |
| icon-food.png | 512×512 透過 | 仮素材登録済み |
| icon-energy.png | 512×512 透過 | 仮素材登録済み |
| icon-aurum.png | 512×512 透過 | 仮素材登録済み |
| icon-trophy.png | 512×512 透過 | 仮素材登録済み |
| icon-power.png | 512×512 透過 | 仮素材登録済み |
| icon-shield.png | 512×512 透過 | 仮素材登録済み |
| nav-build.png | 512×512 透過 | 仮素材登録済み |
| nav-train.png | 512×512 透過 | 仮素材登録済み |
| nav-sortie.png | 512×512 透過 | 仮素材登録済み |
| nav-codex.png | 512×512 透過 | 仮素材登録済み |
| nav-shop.png | 512×512 透過 | 仮素材登録済み |
| char-minerva.png | 縦1536px 透過 | ZIP制作済み・検収前 |
| char-jupiter.png | 縦1536px 透過 | 未完成 |
| char-neptune.png | 縦1536px 透過 | 未完成 |
| char-accipiter.png | 縦1536px 透過 | 未完成 |
| char-legionarius.png | 縦1536px 透過 | 未完成 |
| char-sagittarius.png | 縦1536px 透過 | 未完成 |
| char-pedes.png | 縦1536px 透過 | 未完成 |
| card-minerva.png | 1024×1024 透過 | ZIP制作済み・検収前 |
| card-jupiter.png | 1024×1024 透過 | 未完成 |
| card-neptune.png | 1024×1024 透過 | 未完成 |
| card-accipiter.png | 1024×1024 透過 | 未完成 |
| card-legionarius.png | 1024×1024 透過 | 未完成 |
| card-sagittarius.png | 1024×1024 透過 | 未完成 |
| card-pedes.png | 1024×1024 透過 | 未完成 |
| logo.png | 横1600px 透過 | 未完成 |
| title-bg.jpg | 1290×2796 | 未完成 |
| app-icon.png | 1024×1024 不透明 | 未完成 |
| app-icon-maskable.png | 1024×1024 不透明 | 未完成 |
| og.png | 1200×630 | 未完成 |
| bld-hut.png | 512×512 透過 | 未完成 |
| bld-house.png | 512×512 透過 | 未完成 |
| bld-lumber.png | 512×512 透過 | 未完成 |
| bld-quarry.png | 512×512 透過 | 未完成 |
| bld-farm.png | 512×512 透過 | 未完成 |
| bld-fisher.png | 512×512 透過 | 未完成 |
| bld-store.png | 512×512 透過 | 未完成 |
| bld-well.png | 512×512 透過 | 未完成 |
| bld-tower.png | 512×512 透過 | 未完成 |
| bld-hideout.png | 512×512 透過 | 未完成 |
| bld-mine.png | 512×512 透過 | 未完成 |
| bld-barracks.png | 512×512 透過 | 未完成 |
| bld-wall.png | 512×512 透過 | 未完成 |
| bld-fulmen.png | 512×512 透過 | 未完成 |
| bld-onsen.png | 512×512 透過 | 未完成 |
| story.md | 3話・各3〜5行 | C8原稿あり・design-inbox未登録 |

## 優先順位（制作提案）
1. title-bg、logo、app-icon、app-icon-maskable、og。第一印象を統一。
2. 7人の全身・カード。既存ミネルヴァを基準として採用するか、現行キャラクター設定に照らして確認。同一人物は服・髪・装備・色を固定。隊長と兵はrules.jsの実際の設定に一致させる。
3. 建物15種。単一タイル、統一した斜め上からの角度・光源・縮尺・素材。背景なし。
4. UIアイコン14種。512正方形、シルエットで見分けられる、既存仮素材を正式版へ差替え。
5. 全件検収し、main/design-inboxへ納品。30MB以下のZIPが必要なら個別PNGを可逆最適化し、必要に応じ複数ZIPに分ける。容量のため解像度を勝手に落とさない。

## 各素材の合格条件
- 指定ファイル名・寸法、RGB/sRGB。透過対象に実際のアルファが存在し、背景に市松模様・単色・光の幕を焼き込まない。タイトル背景・アプリアイコンは不透明。
- 1ファイル1素材。題字以外に文字・名前・UIボタンを描かない。輪郭が切れず適切な余白がある。題字は正確に「INSULA LEGIONIS ―ローマの島開拓戦記―」。
- タイトル背景は1290×2796、重要要素は上6割、下にボタン余白。アプリアイコンは角丸なし、maskableは重要要素中央8割。
- キャラ全身は頭から足まで、カードは同一人物の胸上。隊長3人・兵3種・ミネルヴァの区別が容易。
- 建物は15種が同じ角度、1タイル前提。図鑑・建設メニューで縮小しても識別可能。
- アプリアイコン・共有画像に他社ゲームのロゴ・既存キャラを使用しない。
- PNGが破損していないかデコード検査、サイズとアルファを機械検査、最後にスマホ縮小表示を目視検査する。
- 絵はClaudeの検収で採用または修正。仮素材や合成ボードを正式素材として数えない。
