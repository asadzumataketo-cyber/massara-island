# 戦闘の土台（段階1）作業計画書

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 相手の島の3D画面で、兵を置いて送り込み、隊長に指示して建物を壊させる直接戦闘を作る。島を作った直後の御三家の初回ガチャも入れる。勝ち負けはサーバーが同じプログラムで再現して決める。

**Architecture:** 戦闘のルールと進行を、決まった刻みで進む純粋な関数として新しい共有ファイル `battle.js` に書く。画面（ブラウザ）とサーバー（Supabase Edge Function / Deno）の両方が、このファイルをそのまま読み込む。画面は描画と指示の記録を担当し、サーバーは `battle_start` で状態を写し取って種を渡し、`battle_end` で指示記録から再現して結果を保存する。

**Tech Stack:** ビルドなしの ES Modules、three.js r128（CDN）、Supabase Edge Function（Deno）＋ Postgres、テストは Node 22 の `node:test`、画面確認は Playwright（環境に導入済みの Chromium）。

**Spec:** `docs/superpowers/specs/2026-12-04-battle-chaos-design.md`（承認済み）。次の設計のメモ：`docs/superpowers/specs/2026-12-04-next-social-and-story-notes.md`（この計画の範囲外）。

## Global Constraints

- 返答・画面の文言・コメント・コミットの文はすべて日本語。
- ビルドなし。画面のファイルは `index.html` から直接読み込める ES Modules のまま。npm の依存は追加しない（テストも Node 標準の `node:test` と `node:assert` だけ）。
- `rules.js` と `battle.js` は画面とサーバーで共有する。変更したら `supabase/functions/island/` にも同じ内容でコピーする（Task 1 のテストで一致を確認）。
- `battle.js` の中では次を使わない：`Math.random`、`Date`、`performance`、`Math.sin/cos/tan/atan2/hypot/pow/exp/log`、浮動小数の割り算の結果をそのまま状態に残すこと。座標・体力・攻撃力・時間はすべて整数。距離は2乗の整数で比べ、長さが要るときは Task 1 の `isqrt` を使う。
- 1秒は10コマ（`TICK_HZ = 10`）。制限時間は90秒（`BATTLE_TICKS = 900`）。
- サーバーの再現は最悪の規模（攻める側の兵40体、守る側の設備40個、900コマ）でも、Node での計測で 300ms 未満にする。Supabase Edge Function の上限は CPU 時間2秒（出典：https://supabase.com/docs/guides/functions/limits ）。
- Supabase はリーグ（efootball-friends-league、ref `ybotqkapbsfkkrlibkyh`）と同居。触ってよいのは `isl_` で始まるテーブルと Edge Function `island` だけ。
- 特定の既存ゲームの兵の顔ぶれ・見た目をそのまま並べない。実在の兵器の正式名は使わない（例：「ハヤブサもどき」）。
- 今遊んでいる島の保存データ（`isl_players.st`）を壊さない。古い形の `st` は読み込み時に `migrate()` で新しい形にする。
- 古い `raid` はサーバーに残す（古い画面が開いたままの人のため）。消すのは別の作業（Task 10 の最後に「やること」として残すだけ）。
- 動作確認で作ったテスト用の島は、最後に必ず消す。

## Review Focus

1. **画面とサーバーで結果がずれる**：同じ写し・種・指示記録なら、何度・どこで再現しても結果のJSONが完全に一致すること（Task 3 のテスト `決定性`）。
2. **改ざんされた指示記録**：存在しない兵を置く、手持ちより多く置く、置けない場所に置く、範囲外のコマ番号、900件を超える指示。サーバーは例外で落ちず、その指示だけを無視して再現すること（Task 3 のテスト `不正な指示は無視される`）。
3. **戦闘中に守る側が島を触った**：写しの後に建物が減った・素材が減った状態へ結果を当てても、存在しない建物を消そうとせず、素材がマイナスにならないこと（Task 4 のテスト `最新の状態に合わせて当てる`）。
4. **`battle_end` が来ない・2回来る**：同じ戦闘番号の2回目は結果を変えないこと。期限切れの戦闘は、届いた指示がなくても締められ、守る側の「攻撃を受けている」印が残り続けないこと（Task 5 の確認手順）。
5. **古い保存データ**：`army: 7`、兵舎あり、`captain` なしの古い `st` が、マルス兵7人・兵舎は「マルス兵を育てる」・初回ガチャ未実施、に変わること。`migrate()` を2回かけても結果が同じこと（Task 2 のテスト）。

---

## ファイル構成

| ファイル | 役割 | 新規/変更 |
|---|---|---|
| `package.json` | `"type": "module"` とテストの実行コマンドだけ（公開には含めない） | 新規 |
| `rules.js` | 兵・隊長の表、`migrate()`、兵舎の兵の育て分け、初回ガチャ、城壁 | 変更 |
| `battle.js` | 戦闘の表、写し、進行、指示、結果の計算と反映。整数だけの純粋な関数 | 新規 |
| `models.js` | 兵・隊長・城壁などの3D模型（three.js の箱・円柱・球の組み合わせ） | 新規 |
| `battle-view.js` | 戦闘画面（相手の島の描画、兵の配置、隊長への指示、残り時間、撤退、結果） | 新規 |
| `game.js` | 初回ガチャの画面、兵舎の育て分け、対戦の一覧から戦闘画面へ、城壁を建てる | 変更 |
| `index.html` | 戦闘画面のボタン・表示の枠、読み込みの版番号 | 変更 |
| `supabase/functions/island/index.ts` | `gacha0` / `train` / `battle_start` / `battle_end` | 変更 |
| `supabase/functions/island/rules.js`, `battle.js` | 共有ファイルのコピー | 変更/新規 |
| `tests/*.test.js` | Node のテスト | 新規 |
| `tools/publish.sh` | 版番号を付けて `gh-pages` へ出す | 新規 |
| `docs/chatgpt-order.md` | ChatGPT への注文書 | 新規 |

---

### Task 1: テストの土台と整数の道具

**Files:**
- Create: `package.json`, `battle.js`（この時点では道具だけ）, `tests/sync.test.js`, `tests/intmath.test.js`

**Interfaces:**
- Produces: `battle.js` の `export function isqrt(n: number): number`（0以上の整数の平方根の切り捨て）、`export const TICK_HZ = 10`、`export const BATTLE_TICKS = 900`

- [ ] **Step 1: `package.json` を作る**：`{"name":"massara-island","private":true,"type":"module","scripts":{"test":"node --test tests/"}}`。`.vercelignore` に `package.json` と `tests` と `docs` を足す。
- [ ] **Step 2: 失敗するテストを書く**
  - `tests/intmath.test.js`：
    - `isqrt(0)===0`、`isqrt(1)===1`、`isqrt(15)===3`、`isqrt(16)===4`、`isqrt(2**31-1)===46340`
    - 0〜100000 のすべての n で `isqrt(n)**2 <= n < (isqrt(n)+1)**2`
  - `tests/sync.test.js`：`rules.js` と `supabase/functions/island/rules.js` のバイト列が同じこと。`battle.js` も同じく比べる。
- [ ] **Step 3: 失敗を確認**：`npm test` → isqrt が無い、battle.js のコピーが無いことで FAIL。
- [ ] **Step 4: `isqrt` を実装**（ニュートン法を整数で。`Math.sqrt` は使わない）。`battle.js` をサーバー側にコピー。
- [ ] **Step 5: 通ることを確認**：`npm test` → PASS。
- [ ] **Step 6: コミット**：`テストの土台と整数の平方根`

### Task 2: 兵・隊長の表、古い保存データの変換、兵舎の育て分け、初回ガチャ

**Files:**
- Modify: `rules.js`（`BD`、`newState`、`settle`、`defense`、`power`、`GOALS` の兵の目標）
- Test: `tests/rules.test.js`

**Interfaces:**
- Produces（`rules.js`）:
  - `TROOPS`：`{ mars, diana, inf }` 各 `{ n: 表示名, cost: {f?,i?,w?,s?}, mins: 育つ分数 }`。初期値：マルス兵 `{f:8,i:1}` 1分、ディアナ弓兵 `{f:6,w:4,i:1}` 1分、歩兵 `{f:5}` 0.5分。
  - `CAPTAINS`：`{ jupiter: {n:'雷の隊長ユピテル', who:'げんさん', kind:'land'}, neptune: {n:'海の隊長ネプトゥヌス', who:'ぼんじり', kind:'sea'}, hayabusa: {n:'空の隊長 ハヤブサもどき', who:'とめ', kind:'air'} }`
  - `STARTER_TROOPS = { mars: 3 }`
  - `migrate(st): st`（その場で書き換えて返す。何度かけても同じ）
  - `firstGacha(st, rnd): { captain: string }`（`st.cap` が空のときだけ。3人から等確率で1人、`st.troops` に `STARTER_TROOPS` を足し、`st.g0 = 1`）
  - `st` の新しい項目：`troops: {mars,diana,inf}`（整数）、`cap: string|null`（持っている隊長の鍵）、`capRest: number`（隊長が休んでいて出せなくなる終わりの時刻、ms）、`g0: 0|1`（初回ガチャ済み）、兵舎の建物 `{t:'barracks', k, train:'mars'|'diana'|'inf'}`
  - `BD.wall = { n:'ユノの城壁', d:'兵の進路をふさぐ', cost:{s:6}, wall:1 }`（開拓レベル0から建てられる）
  - `army(st): number`（`troops` の合計。今の `st.army` を使っている箇所はすべてこれに置き換える）
- Consumes: なし

- [ ] **Step 1: 失敗するテストを書く**（`tests/rules.test.js`）
  - `migrate 古い兵はマルス兵になる`：`{...newState旧形, army:7, blds:[...,{t:'barracks',k:5}]}` → `troops.mars===7`、`'army' in st === false`、兵舎の `train==='mars'`、`cap===null`、`g0===0`
  - `migrate は2回かけても同じ`：`JSON.stringify(migrate(clone(a)))===JSON.stringify(migrate(migrate(clone(a))))`
  - `兵舎の育て分け`：兵舎2軒（`train:'diana'` と `'inf'`）、村人2人、素材十分で `settle` を2分 → `troops.diana===2`、`troops.inf===4`、素材が表の費用どおり減る
  - `素材が足りなければ育たない`：食料0で `settle` → 兵は増えない
  - `初回ガチャ`：`rng(1)` で引くと `cap` が3人のどれか、`troops.mars===3`、`g0===1`。もう一度呼ぶと例外 `'初回ガチャは引き済みです'`
  - `初回ガチャの偏りがない`：種1〜3000で引いて、3人それぞれ 900〜1100 回
- [ ] **Step 2: 失敗を確認**：`npm test` → FAIL
- [ ] **Step 3: 実装**：上の Interfaces どおり。`newState` は新しい形で作る（`troops:{mars:0,diana:0,inf:0}, cap:null, capRest:0, g0:0`）。`defense` と `power` は `army(st)` を使う。`GOALS` の「兵舎を建てて兵を育てよう」は `army(st) >= 3`、「どこかの島を略奪しよう」はそのまま `wins`。
- [ ] **Step 4: 通ることを確認**：`npm test` → PASS。サーバー側へコピーして sync テストも PASS。
- [ ] **Step 5: コミット**：`兵の種類・隊長・初回ガチャ・古いデータの変換`

### Task 3: 戦闘の進行（`battle.js`）

**Files:**
- Modify: `battle.js`
- Test: `tests/battle.test.js`

**Interfaces:**
- Consumes: Task 1 の `isqrt`、`TICK_HZ`、`BATTLE_TICKS`。Task 2 の `TROOPS`、`CAPTAINS`、`BD`、`genIsland` で作った地形配列、`rng`（`rules.js` から import）
- Produces（`battle.js`）:
  - `UNIT`：兵と隊長の戦闘の数値。鍵は `mars|diana|inf|jupiter|neptune|hayabusa`。各 `{ hp, dmg, range(1/100タイル), speed(1/100タイル/コマ), cd(コマ), move:'land'|'sea'|'air', prefer?:'def'|'any' }`。初期値は作る人が決める。役割は設計書 4.3 と御三家の表に合わせる：
    - マルス兵：近接。壊れかけの建物を優先する。
    - ディアナ弓兵：遠距離。鳥の癖で、種から決まるコマにだけ狙いが外れる。
    - 歩兵：安く弱い。
    - ユピテル：周りの味方の攻撃 +30%、空の敵への攻撃可。雷が自分に落ちる癖。
    - ネプトゥヌス：海の上を進め、海から上陸できる。陸では速さ半分。
    - ハヤブサもどき：空を飛び城壁を無視。燃料（=決まったコマ数）が切れたら戦場から消える。
  - `DEFS`：守りの数値。`tower`（見張り台：地上を撃つ。空へは半分の威力＝段階1の暫定措置）、`wall`（城壁：攻撃しない、陸の兵の通り道をふさぐ）、その他の建物は攻撃しない的。各 `{ hp, dmg?, range?, cd?, air?: 0|0.5|1 }`。
  - `snapshot(defSt, T): Snap`：守る側の状態から戦闘に要るものだけを写す。`{ T: 地形配列, blds: [{i, t, k, hp}], troops: 守備兵の数 }`。地形も含める（設計書 7.6）。
  - `createBattle(snap, seed, army: {troops:{mars,diana,inf}, cap: string|null}): Battle`
  - `canDeploy(b, unit, k): boolean`：置ける場所＝陸の兵は「海に面した陸」で建物のないタイル、ネプトゥヌスは「陸に面した海」、ハヤブサは島のどこでも。
  - `command(b, cmd)`：`cmd = {c: コマ番号, a:'put', u: 兵の鍵, k: タイル番号} | {c, a:'go', k: タイル番号}`（`go` は隊長への指示）`| {c, a:'quit'}`。現在のコマと違う・手持ちがない・置けない場所の指示は黙って無視する。
  - `step(b): void`：1コマ進める。
  - `isOver(b): boolean`：900コマ到達、撤退、全建物破壊、攻める側の兵が全滅して手持ちも0、のどれか。
  - `run(snap, seed, army, cmds): Battle`：記録された指示をコマ順に当てながら最後まで進める（サーバー用）。指示は最大900件まで読み、残りは捨てる。
  - `Battle` の公開してよい中身（画面の描画用）：`b.tick`、`b.units: [{id, u, side:'atk'|'def', x, z, hp, fly}]`、`b.blds: [{i, t, k, hp, max}]`、`b.left: {mars,diana,inf,cap}`（まだ置いていない手持ち）、`b.fx: [{t:'hit'|'bolt'|'boom', x, z}]`（そのコマに起きた見せ場。描画用で結果には影響しない）

- [ ] **Step 1: 失敗するテストを書く**（`tests/battle.test.js`。小さな手作りの島を使う：地形は genIsland(42)、守りは小屋・見張り台1・城壁2・家1）
  - `決定性`：同じ `snap, seed, army, cmds` で `run` を2回 → `JSON.stringify(summary(b))` が一致。種を変えると癖の出方が変わり、少なくとも10種の種のうち1つで結果が変わる
  - `指示なしなら何も壊れない`：`run(…, [])` → 全建物の hp が満タン、`b.tick===900`
  - `マルス兵10人で家を壊せる`：海に面した陸に10人置く → 家の hp が0になる
  - `城壁は陸の兵をふさぐ`：城壁で囲った建物に、陸の兵だけで攻めると、城壁を先に壊すまで中の建物の hp が減らない
  - `ハヤブサは城壁を越える`：同じ配置で、ハヤブサもどきは城壁を壊さずに中の建物を攻撃できる
  - `ネプトゥヌスは海に置ける、マルス兵は海に置けない`：`canDeploy` の真偽
  - `隊長への指示`：ユピテルを置いて `go` で遠い建物を指すと、その建物に近づいていく（指示前より距離が縮む）
  - `不正な指示は無視される`：手持ちにない兵、海に置くマルス兵、`c` が -1 / 5000 / 文字列、`u:'__proto__'`、1000件の指示 → 例外を出さず、正しい指示だけの結果と一致する
  - `禁止された関数を使っていない`：`battle.js` の本文に `Math.random|Date|performance|Math\.(sin|cos|tan|atan2|hypot|pow|exp|log)` が無い
  - `最悪の規模でも速い`：兵40体・設備40個・900コマの `run` を、Node で 300ms 未満
- [ ] **Step 2: 失敗を確認**：`npm test` → FAIL
- [ ] **Step 3: 実装**
  - 座標は 1/100 タイル単位の整数。タイル `k` の中心は `x = (k % N) * 100 + 50`, `z = (k / N | 0) * 100 + 50`。
  - 陸の兵の通り道は、26×26 のタイルで幅優先探索。城壁と建物と海・水は通れない。目標の建物の「となりのタイル」まで進む。経路が無いときは、いちばん近い城壁を目標にする。探索は「目標が変わったとき」だけ行う。
  - 動きは「次のタイルの中心へ `speed` ずつ近づく」。斜めの長さは `isqrt`。
  - 目標の選び方は鍵の `prefer` に従い、同点はタイル番号の小さいほう（順序を種と配列の順だけで決める）。
  - 癖の乱数は `rng(seed ^ (unitId * 2654435761))` のように兵ごとに分ける。ある兵の癖の判定が、他の兵の数で変わらないようにするため。
  - 守備兵（`snap.troops`）は小屋のまわりに出てきて、近くの攻める兵を攻撃する。
- [ ] **Step 4: 通ることを確認**：`npm test` → PASS。サーバー側へコピー。
- [ ] **Step 5: コミット**：`戦闘の進行（決まった刻み・整数だけ）`

### Task 4: 結果の計算と、最新の状態への反映

**Files:**
- Modify: `battle.js`
- Test: `tests/result.test.js`

**Interfaces:**
- Consumes: Task 3 の `Battle`
- Produces:
  - `summary(b): { pct: 0〜100の整数(壊した割合、建物の最大hpの合計に対する壊した分), lost: {mars,diana,inf}, capDown: boolean, used: {mars,diana,inf,cap} }`
  - `applyResult(attSt, defSt, sum, rnd): { loot: {w,s,f,i}, burnt: string|null, trophies: {att: number, def: number} }`。`attSt` と `defSt` はどちらも**最新の**状態（写しではない）。その場で書き換える：
    - 奪う量：資源ごとに `floor(defSt.r[r] * 30 * pct / 10000)`。今の守る側の量と、攻める側の倉庫の空きを超えない。
    - 本当に失われる建物：`pct >= 50` のときだけ1軒。小屋と温泉以外の、今も建っている建物から `rnd` で選ぶ（設計書 7.2）。
    - 兵：攻める側の `troops` から `lost` を引く（0未満にしない）。守る側の守備兵は、戦闘で倒れた分を引く。
    - 隊長：`capDown` なら `attSt.capRest = 今 + 10分`（隊長は消えない。休むだけ。受付の判断）。
    - トロフィー：`pct >= 50` で攻める側 +10、守る側 -8（0未満にしない）。`pct < 50` で守る側 +5。
    - `pct >= 50` なら `attSt.wins += 1`。
    - 守る側に `addLog` で「〇〇に攻め込まれた。建物の〇%を壊され、木〇・石〇…を奪われた」の知らせ。

- [ ] **Step 1: 失敗するテストを書く**
  - `割合どおりに奪う`：`pct=50`、守る側 `w=100` → 攻める側 +15、守る側 85
  - `倉庫の空きを超えない`：攻める側の倉庫の空き3 → 奪うのは3
  - `最新の状態に合わせて当てる`：写しの後に守る側が素材を全部使って0、建物も小屋だけになった状態へ `pct=100` を当てる → 奪う量0、`burnt===null`、素材が負にならない
  - `50%未満なら建物は失われない`
  - `兵と隊長`：`lost.mars=2`（手持ち3）→ 残り1。`capDown` → `capRest` が10分後
- [ ] **Step 2: 失敗を確認** → **Step 3: 実装** → **Step 4: PASS を確認**（サーバー側へコピー）
- [ ] **Step 5: コミット**：`戦闘の結果と最新状態への反映`

### Task 5: サーバー（DB と4つの受け口）

**Files:**
- Modify: `supabase/functions/island/index.ts`
- DB: Supabase のマイグレーション `isl_battles_and_battle_until`（`apply_migration` で適用）

**Interfaces:**
- Consumes: Task 2 の `migrate`・`firstGacha`・`TROOPS`、Task 3 の `snapshot`・`run`、Task 4 の `summary`・`applyResult`
- Produces（API。すべて `POST {act, id, secret, ...}`）:
  - `gacha0` → `{ ...view, out: { captain } }`
  - `train {k, u}` → 兵舎 `k` の `train` を `u` にする（`u` は `TROOPS` の鍵のみ）
  - `battle_start {to}` → `{ bid, seed, snap, army, endsAt }`。`army` は自分の今の手持ち（隊長は `capRest` を過ぎていれば含める）
  - `battle_end {bid, cmds}` → `{ ...view, out: { pct, loot, burnt, lost, trophies } }`
  - `view` に `troops`、`cap`、`capRest`、`g0` を含める
- DB:
  - `create table isl_battles (id uuid primary key default gen_random_uuid(), attacker uuid not null, defender uuid not null, seed int not null, snap jsonb not null, army jsonb not null, created_at timestamptz default now(), ends_at timestamptz not null, done boolean default false, result jsonb)`。RLS を有効にし、ポリシーは作らない（Edge Function だけが読み書きする今の方針どおり）。
  - `alter table isl_players add column battle_until timestamptz`

- [ ] **Step 1: マイグレーションを適用**：`apply_migration`（project_id `ybotqkapbsfkkrlibkyh`）。`list_tables` で `isl_battles` と `isl_players.battle_until` があり、リーグのテーブルに変化がないことを確認。
- [ ] **Step 2: `index.ts` を実装**
  - `load()` の後に必ず `G.migrate(row.st)` をかける（`mine()` と `attack()` の両方）。
  - `battle_start`：
    - 確認すること：保護中・クールダウン・`battle_until > 今`（別の人が戦闘中）・自分の手持ちが0で隊長も出せない、のときは断る。
    - 守る側を `settle` して `snapshot`。種は `crypto.getRandomValues` で作る。
    - `isl_battles` に保存し、守る側の `battle_until = 今 + 120秒` にする。
    - 攻める側の保護は今と同じく消す。同じ相手への再攻撃の待ち時間は10分（今の `cd` の仕組み）。
  - `battle_end`：
    - `bid` の行を読む。攻める側が本人でない、または `done` 済みなら、保存済みの `result` をそのまま返す（2回目でも結果を変えない）。
    - `run(snap, seed, army, cmds)` → `summary` → 攻める側・守る側を最新で読み直して `settle` → `applyResult(…, Math.random)` → 両方を保存（今の `attack()` と同じ、相手→自分の順と再試行）。
    - `done=true, result` を保存し、守る側の `battle_until` を消して、`isl_raids` に `kind:'battle'` で記録する。
  - **期限切れの締め**：`battle_start` と `targets` の処理の最初で、`ends_at + 60秒 < 今` かつ `done=false` の自分が関わる戦闘を、指示なし（`cmds=[]`）で締める。
  - 古い `raid` / `spy` / `scout` はそのまま残す。ただし `raid` の中の `A.army` は `army(A)` と `troops.mars` の増減に置き換える（`migrate` 後でも動くように）。
- [ ] **Step 3: 共有ファイルのコピーを確認**：`npm test`（sync テスト）PASS
- [ ] **Step 4: デプロイ**：Supabase の `deploy_edge_function` で `island` を、`index.ts`・`rules.js`・`battle.js` の3ファイル、`verify_jwt: false` のまま出す。
- [ ] **Step 5: 本番で確認**（テスト用の島2つ A・B を `join` で作る。SQL で B の `shield_until` を過去にし、A に素材を足す）
  - A で `gacha0` → `captain` が返る。2回目はエラー。
  - A → B に `battle_start`。この間に C（3つ目）から B へ `battle_start` → 「戦闘中」で断られる。
  - A が `battle_end` に `cmds` を送る → `pct` と `loot` が返る。同じ `bid` で2回目 → 同じ結果。
  - `battle_start` 後に `battle_end` を送らず、SQL で `ends_at` を2分前にしてから `targets` を呼ぶ → その戦闘が `done=true` になり、B の `battle_until` が消える。
  - 古い `raid` が A→B で動く（古い画面のため）。
  - 終わったら A・B・C と関係する `isl_battles`・`isl_raids` を消す。
- [ ] **Step 6: コミット**：`サーバー: 初回ガチャ・兵舎の育て分け・直接戦闘の開始と終了`

### Task 6: 3Dの模型（`models.js`）

**Files:**
- Create: `models.js`
- Modify: `game.js`（`box`・`cone`・`cyl`・`L` を `models.js` に移して import する）

**Interfaces:**
- Produces: `export function unitModel(u: string): THREE.Group`（鍵は `UNIT` と同じ6種）、`export function wallModel(): THREE.Group`、`export const box, cone, cyl, L`
- 決まりごと：1体の部品は12個まで。足元が原点、高さ1タイルに収まる大きさ。空の兵は `userData.fly = 1`。色とシルエットで遠くからでも見分けられるようにする（マルス兵＝赤い羽根飾りの兜、ディアナ弓兵＝緑の外套と弓、歩兵＝灰色の作業着、ユピテル＝白いひげと金の冠、ネプトゥヌス＝青い体と三叉の槍、ハヤブサもどき＝灰色の小さな架空の戦闘機）。

- [ ] **Step 1: 確認用のページを作る**：`tools/models-preview.html`（公開しない）。全模型を横一列に並べて回転させる。
- [ ] **Step 2: Playwright で撮って見る**：`node` スクリプトで `deviceScaleFactor:1` のスクリーンショットを撮り、6種が見分けられること、部品数が12以下であること（`group.children.length` を数えて表示）を確認。
- [ ] **Step 3: コミット**：`兵・隊長・城壁の3D模型`

### Task 7: 戦闘画面（`battle-view.js`）

**Files:**
- Create: `battle-view.js`
- Modify: `index.html`（戦闘中の上部表示・下部の兵の手持ち・撤退ボタンの枠）

**Interfaces:**
- Consumes: Task 3 の `createBattle`・`canDeploy`・`command`・`step`・`isOver`、Task 6 の `unitModel`・`wallModel`、`game.js` の `scene` と地形の描き方（`paintTiles` を地形配列を引数に取れるよう変える）
- Produces: `export async function openBattle({ call, scene, cam, ctr, to, name }): Promise<result | null>`（`battle_start` を呼び、戦闘を進め、`battle_end` の結果を返す。通信に失敗したら `null`）

- [ ] **Step 1: 実装**
  - 相手の島の描画：写しの地形と建物を描き、自分の島の表示はいったん隠す（戦闘が終わったら戻す）。
  - 進行：`requestAnimationFrame` で経過時間を測り、`1/TICK_HZ` 秒ごとに `step`。描画は前のコマと今のコマの位置の間をなめらかにつなぐ（見た目だけ。状態には触らない）。
  - 指示の記録：
    - 下の手持ちから兵を選んで、地面をタップすると `{c: b.tick, a:'put', u, k}` を記録し、`command`。
    - 置けないタイルをタップしたときは「ここには置けません」と出す。置ける場所はうっすら色を付けて見せる。
    - 隊長を置いた後に建物か地面をタップすると `go`。
  - 上部：残り時間・壊した割合。撤退ボタン：`quit` を記録して終了。
  - 終了したら `battle_end {bid, cmds}`。結果の画面（壊した割合・奪った素材・失った兵・失われた建物）を出し、「島に戻る」で自分の島へ戻る。
  - 見せ場（`b.fx`）：雷・爆発・命中を小さく描く。癖が出たときは、兵の頭上に一言出す（例：「鳥だ！」「燃料切れ…」「ギャー（雷）」）。
- [ ] **Step 2: 手元で確認**：`python3 -m http.server` と Playwright で、テスト用の島（Task 5 と同じ手順で作る）に攻め込む。マルス兵を置く → 建物の体力が減る → 撤退 → 結果の画面が出る。画面のエラー0件。スクリーンショットを見る。終わったらテスト用の島を消す。
- [ ] **Step 3: コミット**：`戦闘画面`

### Task 8: 画面のつなぎ込み（`game.js`）

**Files:**
- Modify: `game.js`, `index.html`

**Interfaces:**
- Consumes: Task 5 の API、Task 7 の `openBattle`

- [ ] **Step 1: 実装**
  - **初回ガチャ**：
    - `join` の直後、または状態を受け取ったときに `g0===0` なら、ガチャの演出の画面を出し、`gacha0` を呼ぶ。
    - 当たった隊長の模型を大きく回して見せ、名前・中の人（げんさん等）・得意なこと・癖を表示する。「マルス兵3人がついてきた」も出す。
    - 文言は設計書の御三家の表に合わせる。
  - **兵舎**：兵舎をタップしたときの説明カードに「育てる兵：マルス兵／ディアナ弓兵／歩兵」の切り替えボタンを出す（`train`）。
  - **上部の表示**：「兵」の欄は `army(st)` の合計にする。タップすると内訳と隊長の状態（出せる／休み中 残り〇分）を出す。
  - **対戦の一覧**：略奪ボタンを「攻め込む」に替え、`openBattle` を呼ぶ。手持ちが0で隊長も出せないときは押せない（「兵がいない」）。偵察・スパイはそのまま。
  - **城壁**：建てるの一覧に `wall` が出る（Task 2 の `BD.wall`）。模型は `wallModel`。
  - **目標**：「どこかの島を略奪しよう」の文を「どこかの島に攻め込もう」に替える。
- [ ] **Step 2: 手元で確認**（Playwright、スマホ幅 390×844）
  - 新しい島を作る → 初回ガチャの画面 → 隊長が出る → 上部の兵が3になる。
  - 古い形の島（SQL で `st` を古い形に戻したテスト用の島）を開く → 初回ガチャが出る → 兵が `army` の数＋3になる。
  - 兵舎の育て分けが切り替わる。
  - 対戦の一覧から攻め込み、戻ってくる。
  - 画面のエラー0件。終わったらテスト用の島を消す。
- [ ] **Step 3: コミット**：`初回ガチャ・兵舎の育て分け・攻め込むボタン`

### Task 9: ChatGPT への注文書

**Files:**
- Create: `docs/chatgpt-order.md`

- [ ] **Step 1: 書く**（設計書 4.6 の項目すべて）
  - 全キャラ共通の絵柄の決まり：色数は1体5色まで、2〜3頭身、輪郭はくっきり。
  - 1体ごとに：正面・横・上から見た3枚の設定画、主な色の色番号、大きな部品の組み合わせで描くこと。
  - 対象は Task 6 の6種と城壁、見張り台。
  - 実在系は「〜風の架空の機体。実在の機体名・マーク・国籍標識を描かない」と明記。
  - 特定の既存ゲームのキャラに似せないこと。
  - そのまま貼って使える注文文を、キャラごとに1つずつ用意する。
- [ ] **Step 2: コミット**：`ChatGPT への注文書`

### Task 10: 版番号を付けて公開し、本番で確認

**Files:**
- Create: `tools/publish.sh`
- Modify: `index.html`, `game.js`, `battle-view.js`（import に版番号）

**Interfaces:**
- `tools/publish.sh`：
  - 引数なし。`git rev-parse --short HEAD` を版番号にする。
  - 公開用の作業フォルダに `gh-pages` を取り出し、`index.html game.js rules.js battle.js models.js battle-view.js` をコピーする。
  - すべての `./xxx.js` の読み込みに `?v=版番号` を付け、`.nojekyll` を置いてコミット・push する。
  - `supabase/`・`docs/`・`tests/`・`tools/`・`package.json` は公開しない。

- [ ] **Step 1: スクリプトを書き、手元で版番号の付き方を確認**（push しない空実行モード `--dry` で、書き換え後の `index.html` と `game.js` の import 行を表示）
- [ ] **Step 2: 公開**：`bash tools/publish.sh` → `https://asadzumataketo-cyber.github.io/massara-island/` が 200 になるまで待つ（最大5分）。`supabase/` が 404 のままであることも確認。
- [ ] **Step 3: 本番で一通り確認**（Playwright、スマホ幅）
  - 島を作る → 初回ガチャ → 採取 → 建築（城壁）→ もう1つのテスト用の島に攻め込む → 結果 → 島に戻る → 再読み込みで状態が残る。
  - 画面のエラー0件、API はすべて 200。
  - テスト用の島と関係する記録を消す。
- [ ] **Step 4: 台帳と報告**：
  - 総合商社リポジトリの `案件台帳.md` に1行足す。
  - 残る「やること」を報告に書く：古い `raid` を消す（全員の画面が新しくなったのを見届けてから）、段階2の空と陸の相性。
- [ ] **Step 5: コミット**：`公開の手順と版番号`

### Task 11: エネルギー・偵察・増援の延長・総合力ランキング（2026-12-04 お客様の追加注文）

お客様の言葉：「戦争の際に必要なエネルギーを作る。締め切り後の造園も追加コスト」「待ちの総合力で順位付け」「クラッシュオブクランのルールを参考にそこら辺は組み立てていこう」。受付の解釈（推測。お客様が違うと言えば直す）：「造園」＝「増援」、「待ち」＝「街」。参考の調査：`docs/research/2026-12-04-coc-attack-rules.md`（攻撃3分＋偵察30秒、攻められた側の保護、援軍の要請10分など。出典付き）。攻撃の回数と制限時間はお客様に2択を聞いており、制限時間はお客様の返事で「90秒」に決定。回数は返事が来るまで受付のおすすめ（エネルギーで回数を制限）で進める（Ruling 12・13）。

**Files:**
- Modify: `rules.js`・`battle.js`（＋サーバーへコピー）、`supabase/functions/island/index.ts`
- Test: `tests/rules.test.js`、`tests/battle.test.js`、`tests/server-shape.test.js`

**決めたこと（値はこのとおり）:**
- 時間（クラクラを参考）：`SCOUT_TICKS = 300`（偵察30秒）、`BATTLE_TICKS = 900`（90秒のまま。お客様の指定）。戦闘の時計は「最初の put」か「300コマ目」の早いほうから数え始める。偵察中は誰も動かない。`b.clock`（残りコマ）を出す。サーバーの `ends_at` は 開始＋30秒＋90秒（＋延長30秒の余地）。締めの余裕60秒は今のまま。
- 資源 `e`（表示名「エネルギー」）。`migrate()` で古い島は `r.e = 20`。新しい島も最初に 20。
- 建物 `fulmen`（表示名「フルメン」、ラテン語で「雷」。説明「戦いに使うエネルギーを作る」）。費用 `{w:20, s:20, i:5}`。1棟あたり 1分に エネルギー1（`rates()`）。エネルギーの上限は 60＋1棟ごとに 40。
- 直接戦闘の開始（`battle_start`）でエネルギー10を使う。足りなければ「エネルギーが足りません（フルメンで作れます）」で断る。古い `raid` はエネルギー不要のまま（古い画面のため）。
- 締め切り後の増援：戦闘の時計が0になった時点で、まだ100%でなく手持ちの兵か隊長が残っていれば、指示 `{c:<時計が0になったコマ>, a:'ext'}` で30秒（300コマ）延長できる。1回だけ。費用はエネルギー15。それ以外のコマの `ext` と2回目は無視。`summary()` に `ext:0|1`。サーバーは再現で `ext` が効いていたら攻める側のエネルギーを15減らし、足りなければ `ext` を除いて再現し直す。
- 攻められた側の保護（クラクラは攻められると保護が付く。島が少ないうちは短めに）：pct 30〜49 → 1時間、pct 50以上 → 3時間、30未満 → なし。今の `pct>=50 → RAID_SHIELD_MIN` を置き換える。
- 総合力 `export const total = st => ...`（rules.js）：建物ごとに（レベル×10）、島民1人5、兵1人2、防衛値そのまま、隊長がいれば30、の合計。`saveRow` と `join` で `power` 列に `total(st)`（列名はそのまま。DB 変更なし）。`ranking` は `power` の降順→`trophies` の降順（クラクラはトロフィー順だが、お客様の指示で総合力順）。`targets` の近さの比較も `total`。
- 最悪の再現（300＋900＋300コマ、兵40・設備40）でも Node で 300ms 未満。
- 画面側（Task 7・8 で行う）：HUD にエネルギー、戦闘画面に偵察の残り秒・戦闘の残り秒・「増援（エネルギー15で30秒延長）」ボタン、ランキングは「総合力 N」。
- 援軍（仲間から兵をもらう仕組み）はここでは作らない。②駆け引きの「助っ人」の設計で扱う。

- [ ] テストを先に書く（エネルギーの migrate、fulmen の生産と上限、battle_start の断り、偵察中は動かない・最初の put で時計が始まる、ext の条件と1回だけ・決定的、保護の段階、total の値、ranking の並び）
- [ ] 実装し、rules.js・battle.js をサーバーへコピー、`npm test` 全部成功
- [ ] コミット：`エネルギー・偵察・増援の延長・総合力ランキング`

### Task 12: スマホゲームとしての土台（2026-12-04 お客様「スマホゲームとしてしっかりと確立させたい」）

受付の判断（Ruling 14）：ベータはストアに出さず、ブラウザから「ホーム画面に追加」で遊べるアプリ（PWA）にする。ストア（App Store・Google Play）への公開はアカウント作成と費用が要るので、お客様の許可を得てから別の作業で行う。

**全タスク共通（Task 7・8 の画面にも適用）:**
- 縦持ちが基本。幅360〜430px で全部の操作ができる。押せる所は44px以上。親指が届く画面の下半分に主な操作を置く。
- `env(safe-area-inset-*)` でノッチや角丸を避ける。2本指でのズーム、長押しのメニュー、文字の選択、引っぱって再読み込みを、ゲーム画面では止める。
- 3Dの重さ：`setPixelRatio(Math.min(devicePixelRatio, 2))`。影の解像度は1024まで。描画回数は300未満。スマホの省電力のため、画面が見えていない時（visibilitychange）は描画を止める。

**Files:**
- Create: `manifest.webmanifest`（名前「まっさら島」、display "standalone"、orientation "portrait"、テーマ色、アイコン 192・512・maskable）、`icons/`（アイコンは3Dの模型から撮って作る。文字なし）、`sw.js`（画面のファイルだけをキャッシュ。サーバーへの通信はキャッシュしない。版が変わったら古いキャッシュを消す）
- Modify: `index.html`（manifest と apple-touch-icon、viewport に viewport-fit=cover、theme-color）、`game.js`（sw の登録、visibilitychange で描画停止）
- Test: Playwright で iPhone と Android の端末を名前でまねて開き、縦持ちで島作成→初回ガチャ→攻め込む→戦闘→結果まで指で操作できること、横にはみ出さないこと、コンソールエラー0件、manifest が読めること（`tools/mobile-check.mjs`）

- [ ] 実装、確認、コミット：`スマホゲームとしての土台（ホーム画面に追加・縦持ち・省電力）`
