# クラッシュ・オブ・クラン マルチプレイ攻撃の基本ルール調査

調査日: 2026-12-04 / 担当: リサーチ部
目的: 島づくり＋攻め合いスマホゲームの設計の参考

## 結論

1. 現行のCoC(2025年9月以降)は、マルチプレイが「バトル(トロフィーなし・攻撃無制限)」と「ランク戦(トロフィーあり・攻撃回数に上限あり)」に分かれている。昔の「1つの対戦にトロフィー・シールド・略奪がすべて乗る」仕組みとは別物。参考にする時は、どの時代の仕様かを決める必要がある。
2. 基本の骨格は昔から変わらない。戦闘3分、偵察30秒(古い記事)、星は「50%・タウンホール・100%」、トロフィーは星の数に比例、略奪は倉庫の一部と採取施設の半分、タウンホールの差で補正、攻められるとシールド、というもの。
3. 最重要の注意点。Fandom Wikiは今回の環境から取得できなかった(HTTP 402)。そのため、細かい数値(略奪%、シールドの破壊率別の時間、検索費用)は、公式で確認できたものと、古い・非公式の記事によるものを分けて書いた。公式で現行値まで確認できたのは一部だけ。

## 根拠(調べ方)

- 調査先リスト.md を確認したが、今回の目的(CoCのルール)に合う「登録」サイトはなかった。archive.org は登録済みだが、この環境では取得できなかった(取得拒否)。
- 公式(Supercell公式ブログ・リリースノート)を最優先にし、取れない部分は非公式ファンサイトと古い解説記事で補った。
- 出典の種類は各項目に「公式」「非公式」「古い(日付)」と書いた。

## 詳細

### 1. 攻撃の制限時間と偵察時間

- 戦闘時間は3分。「割り当てられた3分間」と書かれている。古い記事(2015-05-31)。
  出典: https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/
- 偵察は30秒で、攻めるか次へ進むかを決める。同じ古い記事(2015-05-31)のみ。
  出典: https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/
- 現行値は公式で確認できなかった(未確認)。3分と30秒が今も同じかどうかは、ゲーム内で確認が必要。
- 参考(現行の公式): 戦闘から切断した直後に対戦相手を再検索すると、その戦闘が終わるまで再検索できない(連続攻撃の防止。2025-03-24)。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update

### 2. 攻撃にかかる費用

- 対戦相手を探す費用: スキップ(次へ)のたびに「少量のゴールド」がかかる。金額は書かれていない(古い記事、2015-05-31)。現行の金額・有無は未確認。
  出典: https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/
  補足: 検索結果の要約では、Supercellの2020年春アップデート予告に「検索/次へのコスト引き下げ」があったとされた。ただし公式ページ本文では確認できなかったので、参考程度。
- 出した兵が戻るか・出さなかった兵: 公式で明記したページは見つからなかった(未確認)。一般に「出した兵は戦闘後に失われ、出さなかった兵は軍に残る」と理解されているが、これは推測として扱う。
- 兵の訓練費用: 訓練のゴールド・エリクサー費用は「数年前に廃止」、訓練時間も2025年のアップデートで廃止された(兵・呪文・攻城兵器は即座に使える)。公式。
  出典: https://supercell.com/en/games/clashofclans/blog/news/troop-training-the-wait-is-over (2025-03-11)
- 補足: 仲間への寄付だけは、兵・呪文の種類に応じてエリクサー(またはダークエリクサー)を消費する。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update

### 3. 星の条件と勝ち負け

- 星の条件は次のとおり。古い記事(2015-05-31)。
  - 建物の50%破壊: 1つ星。
  - タウンホール破壊: 1つ星。
  - 両方: 2つ星。
  - 100%破壊: 3つ星(完全勝利)。
  - 50%未満かつタウンホール無傷: 敗北(0つ星)。
  出典: https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/
- 公式サポートの「Clan War Results」は、星は通常のマルチプレイ攻撃と同じ方法で与えられ、表は50%・タウンホール・100%の3条件と説明している(検索結果の要約による。ページ本文は取得できず未確認)。同点は破壊率の合計で決める(クランウォーの話)。
  出典: https://support.supercell.com/clash-of-clans/en/articles/clan-war-results.html
- 非公式Wikiの記述(取得できず検索要約のみ): 破壊率は切り上げ計算で、49%台でも50%扱いになることがある。壁・罠・防衛側のヒーローや援軍は破壊率に数えない。
  出典: https://clashofclans.fandom.com/wiki/Multiplayer_Battles (本文は取得不可、検索要約のみ)
- ランク戦の週ごとの順位の同点は、平均破壊率、防御時の平均破壊率、平均攻撃時間の順で決まる(非公式、2026-10-01更新)。
  出典: https://clash-of-clans.1337wiki.com/leagues/

### 4. トロフィーの増減

- 現行(ランク戦のみ。非公式、2026-10-05時点): 1回の攻撃または防御で最大40。3つ星で40、2つ星は50%で16・98%で32、1つ星と0つ星は破壊率に応じて少量。防御側は攻撃側が取れなかった分を保つ。
  出典: https://clashinsight.com/guides/ranked-leagues および https://clash-of-clans.1337wiki.com/leagues/
- トロフィーが動くのはランク戦だけ。通常のバトルではトロフィーを失わない。シーズン(リーグのトーナメント)ごとにリセットされる(公式、2025-09-02)。
  出典: https://supercell.com/en/games/clashofclans/blog/news/battle-and-ranked-modes-are-coming-to-clash-
- 食い違い: 公式の2025-03-24リリースノートは「獲得・喪失の最大は44」と書き、2026年の非公式サイトは「最大40」と書く。ランク戦導入(2025-10)で仕様が変わった可能性があるが、変更の公式記録は未確認。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update
- 昔の仕組み(古い記事): 1つ星で満点の約3分の1、2つ星で約3分の2、3つ星で満点。相手とのトロフィー差で満点の値が変わる。
  出典: https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/

### 5. 略奪できる量

古い(2017-03-20)・非公式の記事に基づく。現行値は未確認。
出典: https://clashguideswithdusk.net/2017/03/how-the-loot-system-works/

- 倉庫(ゴールド・エリクサー): 相手のタウンホールが低いほど割合が高い。TH5-6で20%(上限は倉庫の100万)、TH7で18%、TH8で16%、TH9で14%、TH10で12%、TH11-12で10%(それぞれ最大損失の上限あり)。ダークエリクサーはTH7-8で6%、TH9で5%、TH10以降で4%。
- 採取施設(コレクター): 50%が略奪され、上限なし。
- クランの財宝: 3%。
- タウンホールの差による補正:
  - 同じか上: 補正なし。
  - 1つ下: 80%(20%減)。2つ下: 50%減。3つ下: 75%減(同記事)。
  - 別の非公式計算サイトは、1つ下80%、2つ下50%、3つ下25%、4つ以上下5%としている(「残る割合」と「減る割合」の書き方が違うので注意。2つ下は両方「50%」、3つ下は「減75%=残25%」で一致)。出典: https://west-games.com/clash-of-clans-loot-calculator/ (検索要約のみ、未確認)
  - 公式(2025-10-06): 低いタウンホールを攻める時の補正は継続。高いタウンホールを攻める時のボーナスが新設された(数値は非公開)。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/get-ready-for-ranked-update/
- 勝利ボーナス:
  - リーグボーナスは、勝利した攻撃で破壊率に応じて0〜100%段階的に増え、70%破壊で満額(2015年のTouchArcade記事。古い)。
    出典: https://toucharcade.com/2015/11/25/another-clash-of-clans-town-hall-11-update-preview-loot-league-bonuses-and-trophy-offers-changing/
  - スターボーナスは、報酬の基準がリーグからタウンホールレベルに変わった。リーグボーナスは従来どおりリーグに紐づく。具体的な数値はページに載っていない(公式)。
    出典: https://supercell.com/en/games/clashofclans/blog/news/stars-snacks-and-showing-off
  - 今は通常バトルとランク戦の両方にリーグボーナスとスターボーナスが付く(公式、2025-09-02)。

### 6. シールド(攻められた側)

- 現行(公式、2025-10-06): 通常のバトルで村が攻撃されると「8時間のマジックシールド」が付く。自分から攻撃しても持続時間は変わらない。ショップでも買える。破壊率ごとの長さの差は書かれていない。ランク戦のシールドは記載なし(未確認)。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/get-ready-for-ranked-update/
- 公式(2025-03-24): シールドがあると、自分の村の複製(クローン)が対戦相手プールに入る。クローンを倒した攻撃側は資源とトロフィーを得るが、本物の防衛側は何も失わない。本物の村が優先され、複製は対戦相手が少ない時だけ出る。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update
- 昔の仕組み(古い):
  - 2014-05-26: 40%破壊で12時間、90%破壊で16時間。シールド中に他人を攻撃するとシールドは解除。
    出典: https://www.pocketgamer.com/clash-of-clans/the-clash-of-clans-community-ultimate-guide-to-shields
  - 2015年のタウンホール11アップデート後(検索要約のみ): 30%で12時間、60%で14時間、90%で16時間。攻撃側が軍の50%以上を出さないと付かない。
    出典: https://www.pocketgamer.com/articles/068596/r/ (本文は未確認)
  - 破壊率の基準が40%と30%で食い違うのは、時代の違いと見られる(推測)。
- ガード(ヴィレッジガード): 2015年の導入時の情報(検索要約のみ)では、30%未満の攻撃の後などに短時間(15分または30分)のガードが付くとされ、数値も資料ごとに違う。現行での有無は未確認。
  出典: https://gamezone.com/news/clash-of-clans-update-sneak-peek-2-shield-village-guard-and-personal-break-3430206 (ページ取得不可、検索要約のみ)

### 7. ランキング(リーダーボード)とリーグ

- ランク戦のみトロフィーが増減し、トロフィーで順位が付く。リーグは成績で昇格・降格する(公式)。
  出典: https://supercell.com/en/games/clashofclans/blog/release-notes/get-ready-for-ranked-update/
- 非公式(2026-10-01更新、2026-10-05時点)による仕組み:
  - タウンホール7から解放。毎週、同じリーグの最大100人のグループに入り、週末のグループ内順位(獲得トロフィー数)で昇格・維持・降格が決まる。
  - リーグの並び(下から)は、Skeleton、Barbarian、Archer、Wizard、Valkyrie、Witch、Golem、P.E.K.K.A、Titan、Dragon、Electro、Legend III、II、I。
  - Legend Iは4週間のトーナメントで、5,000トロフィーから始まり、週末に10,000位より下ならLegend IIに降格。
  - 4週間参加しないと1リーグ降格(各タウンホールに下限あり)。
  出典: https://clash-of-clans.1337wiki.com/leagues/ , https://clashinsight.com/guides/ranked-leagues
- 公式(2025-09-02): ランク戦のマッチングは「リーグでの進行度」で行い、通常バトルは「タウンホールレベル」で行う。
  出典: https://supercell.com/en/games/clashofclans/blog/news/battle-and-ranked-modes-are-coming-to-clash-
- 公式(2026年): Legend未満はトーナメント終了時にトロフィーがランク戦メダルに変換される。Legendは日曜終了時の順位で毎週メダルを得る。
  出典: https://supercell.com/en/games/clashofclans/blog/news/stars-snacks-and-showing-off

### 8. 援軍(クランの城)

- 仲間からもらう仕組み: 要請ボタンで仲間に頼み、仲間が寄付すると城に兵が入る。
  - 要請の待ち時間は全員10分(公式、2025-03-24)。ゴールドパスの特典で、30%・60%・80%短縮。
    出典: https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update
  - 寄付には、種類に応じたエリクサーまたはダークエリクサーが必要(同上)。
  - 城のレベルで受け取れる兵のレベルに上限がある(公式、2021-04-05)。
    出典: https://supercell.com/en/games/clashofclans/blog/news/clan-castle-troop-donation-changes-2
- 防衛時: 敵が城から半径12タイルに入ると、中の援軍が出てくる。古い記事(2014-04-25)。
- 攻撃時: 襲撃(攻撃)でもこの援軍を配備でき、攻撃の戦力が増える(同記事)。
  出典: https://www.pocketgamer.com/clash-of-clans/clan-castle-clash-of-clans-building-breakdown
- 補足: 次の3回のバトルに、無料の援軍を自動で足す「Clan Castle Slice」というアイテムがある(公式、2026年)。
  出典: https://supercell.com/en/games/clashofclans/blog/news/stars-snacks-and-showing-off
- 防衛で失われた援軍は、次の要請で補充する(検索要約。非公式で、日付不明)。未確認。

### 9. 攻撃回数の上限

- 通常のバトル: 無制限(公式、2025-09-02)。レジェンドも無制限と書かれている。
  出典: https://supercell.com/en/games/clashofclans/blog/news/battle-and-ranked-modes-are-coming-to-clash-
- ランク戦: 回数が限られる(公式)。数値は非公式で、週あたり、Skeleton・Barbarian 6、Archer 8、Valkyrie・Witch 10、Golem 12、P.E.K.K.A・Titan 12、Dragon 14、Electro 18、Legend III 24、Legend II 30、Legend I は1日8回(2026-10-01更新)。
  出典: https://clash-of-clans.1337wiki.com/leagues/
- 食い違い: 検索要約では、2026年4月にTitanが14から12、Dragonが18から14、Electroが24から18に下がったとされる(Sportskeeda。ページは取得できず)。上の数値は下げた後のものと整合する(推測)。
- エネルギー的な仕組み: 訓練時間の廃止で、軍の準備待ちによる実質的な制限がなくなった(公式、2025-03-11)。ランク戦の「回数上限」が代わりの制限にあたる(推測)。
  出典: https://supercell.com/en/games/clashofclans/blog/news/troop-training-the-wait-is-over

## 設計の参考になる点(推測を含む)

- 「無制限で気軽に攻める通常戦」と「回数に上限があるランク戦」を分ける形は、公式が採った解決策。トロフィー減少の不満と、訓練待ちの不満を別々に解いている。
- 星は「半分・司令部・全部」の3段階でシンプル。トロフィーは星に比例させるだけで足りる。
- シールドは、2025年に「8時間・攻撃しても減らない」へ単純化された。複雑な破壊率別の段階は、旧版の名残で、参考にするなら単純版のほうが良い(推測)。

## 出典一覧

公式
- https://supercell.com/en/games/clashofclans/blog/release-notes/welcome-to-clash-anytime-update (2025-03-24)
- https://supercell.com/en/games/clashofclans/blog/news/troop-training-the-wait-is-over (2025-03-11)
- https://supercell.com/en/games/clashofclans/blog/news/battle-and-ranked-modes-are-coming-to-clash- (2025-09-02)
- https://supercell.com/en/games/clashofclans/blog/release-notes/get-ready-for-ranked-update/ (2025-10-06)
- https://supercell.com/en/games/clashofclans/blog/news/stars-snacks-and-showing-off (2026年)
- https://supercell.com/en/games/clashofclans/blog/news/clan-castle-troop-donation-changes-2 (2021-04-05)
- https://support.supercell.com/clash-of-clans/en/articles/clan-war-results.html (本文取得不可)

非公式・古い記事
- https://lowendmac.com/2015/introduction-to-clash-of-clans-part-6-doing-battle/ (2015-05-31)
- https://clashguideswithdusk.net/2017/03/how-the-loot-system-works/ (2017-03-20)
- https://www.pocketgamer.com/clash-of-clans/the-clash-of-clans-community-ultimate-guide-to-shields (2014-05-26)
- https://www.pocketgamer.com/clash-of-clans/clan-castle-clash-of-clans-building-breakdown (2014-04-25)
- https://toucharcade.com/2015/11/25/another-clash-of-clans-town-hall-11-update-preview-loot-league-bonuses-and-trophy-offers-changing/ (2015-11-25)
- https://clash-of-clans.1337wiki.com/leagues/ (2026-10-01更新)
- https://clashinsight.com/guides/ranked-leagues (2026-10-05時点)

取得できなかった出典(検索要約のみ。本文は未確認)
- Fandom の Clash of Clans Wiki(Multiplayer_Battles、Loot、Shield、Trophies、Clan_Castle など)。HTTP 402 で取得不可。
- Wayback Machine(archive.org)。取得拒否。
- Sportskeeda、clasher.us / cocmap.com、gamezone、west-games.com。

## 未確認の点

1. 現行の戦闘時間(3分)と偵察時間(30秒)。古い記事のみ。
2. 現行の「次へ」の検索費用の有無と金額。
3. 出した兵が戻らないこと、出さなかった兵が残ることの公式な明記。
4. 現行の略奪%・タウンホール差の補正の正確な表(公式の表は見つからず)。高いタウンホールを攻める時のボーナスの数値。
5. シールドが付く破壊率の条件(現行)、ランク戦でのシールドの扱い、ガードの現行仕様。
6. トロフィーの最大値が44(公式2025-03)か40(非公式2026)か。相手とのトロフィー差による現行の増減の計算式。
7. 攻撃時に、援軍が1回の攻撃で使い切りかどうか、現行の援軍の容量。
8. Fandom Wikiの本文。取得できる環境で、上の1〜7を再確認することを勧める。
