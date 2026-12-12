// ボット島の生成器：試しに遊ぶ版で攻め込む相手を30島ぶん作り、supabase/seed_bots.sql と unseed_bots.sql を書き出す。
// 使い方：node tools/bots.mjs [種]   （種を省くと 20261204。同じ種なら同じ結果）
// 島は newState から始め、開拓（expand）・建設（build）・兵の育成を rules.js と同じ決まりで積み重ねる。
// 素材は「遊んでいるあいだに集めた」ものとして、必要な分だけ足してから払う（上限 cap を超える費用は払えない）。
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as G from '../rules.js';
import { DEF_MAX } from '../battle.js';

export const SEED = 20261204;
const BASE_MS = Date.UTC(2026, 11, 4); // st.last の既定値（SQL では流した時刻に差し替える）
const ID_PREFIX = 'b07b07b0-0000-4000-8000-'; // 固定 id（2回流しても二重にならない）

// 日本のスマホゲームのプレイヤーが付けそうな名前（実在の人物・商標・下品な言葉は避ける。12字以内）
export const BOT_NAMES = [
  'ねこ島', 'たけの島', 'Daichi', '北の砦', 'ローマ好き', 'ゆうやけ島', 'まめしば', 'うみねこ荘', 'SORA★', 'もりのくま',
  'ひなた島', 'コロッケ島', '鉄壁の城', 'ミナト', 'yuki_isl', 'だいふく', '空中庭園', 'Ren', 'のんびり村', 'ツバメの巣',
  'せんし団', 'ハルカゼ☆', 'みかん畑', 'Nanami', 'ミケ要塞', 'ごろ寝島', 'Taku島', 'あかね島', 'ぽんた', 'ほしぞら♪'
];

// 強さの帯：[名前, 島の数, sの範囲]。s=0 は始めたて、s=1 は数週間遊んだ島
const BANDS = [['新米', 4, .0, .1], ['序盤', 6, .1, .3], ['中堅', 11, .3, .58], ['上位', 6, .58, .8], ['最強', 3, .8, 1]];
// 守りの基準（強さ s の関数）。どの癖でも強い島ほど守りが固い。癖は兵・スペクラ・ムールスの配分を変えるだけ。
// 守備兵は DEF_MAX（30）までしか出ないので、強い島は兵の数よりスペクラ（撃つ）とムールス（進路をふさぐ）で固める。
const DEF = {
  troops: s => 3 + 62 * s ** 2.6,                    // 兵（兵舎のある島だけ。30を超えた分は見かけの総合力にだけ効く）
  tower: s => 10 * clamp((s - .35) / .5, 0, 1),     // スペクラ：s=.35 から増え始め、s=.85 で10
  wall: s => 22 * clamp((s - .2) / .7, 0, 1)        // ムールス：s=.2 から増え始め、s=.9 で22
};
// 癖ごとの設定。w は余った枠に建てる建物の重み。army・tower・wall は守りの基準に掛ける倍率、wall0 は弱い島にもある城壁の数
const STYLES = {
  mur: { w: { tower: 4, store: 1.5, well: 1, lumber: 1, quarry: 2, house: 1, farm: .5, hideout: .5, barracks: 1, mine: .5, fulmen: .3 }, army: .9, tower: 1.25, wall: 1.35, wall0: 2 },
  eco: { w: { lumber: 4, quarry: 3, farm: 3, fisher: 2, store: 3, mine: 2, house: 2, well: 1, tower: .5, barracks: .5 }, army: .75, tower: .85, wall: .75, wall0: 0 },
  army: { w: { barracks: 5, mine: 2, fulmen: 2, farm: 2.5, store: 1.5, lumber: 1.5, quarry: 1.5, tower: 1, house: 1.5 }, army: 1.3, tower: .9, wall: .75, wall0: 0 },
  mix: { w: { house: 1, lumber: 1, quarry: 1, farm: 1, fisher: 1, store: 1, well: 1, tower: 1, hideout: 1, mine: 1, barracks: 1, fulmen: 1 }, army: 1, tower: 1, wall: 1, wall0: 1 }
};
const STYLE_POOL = [...Array(8).fill('mur'), ...Array(7).fill('eco'), ...Array(8).fill('army'), ...Array(7).fill('mix')];
const CAP_POOL = [...Array(8).fill('jupiter'), ...Array(8).fill('neptune'), ...Array(7).fill('hayabusa'), ...Array(7).fill(null)];

// 小屋のまわりで空けておく半径（タイル）。固定の島は小さいので、小屋の8近傍だけ空ける
const KEEP_R = 1.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- 島を1つ作る ----
function buildIsland({ R, name, seed, s, style, captain, wins }) {
  const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
  const T = G.genIsland(seed), st = G.newState(seed, name), cfg = STYLES[style];
  st.last = BASE_MS;
  // 小屋のまわり（半径 KEEP_R）は空けておく。battle.js の守備兵は建物を通れない探索で出てくるので、
  // ふさぐと一部（小屋の4方向が全部ふさがると全員）が出てこない
  const keep = new Set(); for (let k = 0; k < G.N * G.N; k++) if (Math.hypot(k % G.N - G.HOME % G.N, (k / G.N | 0) - (G.HOME / G.N | 0)) <= KEEP_R) keep.add(k);
  const free = k => T[k] === 'grass' && G.isOpen(st, k) && !keep.has(k) && !st.blds.some(b => b.k === k);
  const freeTiles = () => { const r = []; for (let k = 0; k < G.N * G.N; k++) if (free(k)) r.push(k); return r; };
  // k に建てても、小屋から歩いて行ける空いた陸が DEF_MAX マス残るか（battle.js の守備兵は小屋から建物を通らずに広がって出てくる）
  const reach = k => {
    const used = new Set(st.blds.map(b => b.k)); used.add(k);
    const seen = new Set([G.HOME]), q = [G.HOME];
    for (let h = 0; h < q.length && seen.size <= DEF_MAX; h++) for (const j of G.nb(q[h])) if (!seen.has(j) && G.isLand(T[j]) && !used.has(j)) { seen.add(j); q.push(j); }
    return seen.size > DEF_MAX;
  };
  const spread = style === 'mix' ? 4 : R() < .5 ? 1 : 3.5; // 小さいほど中心に固まる

  // 素材は遊んでいるうちに集めたものとして、足りない分だけ足して払う。上限を超える費用は払えない
  const afford = cost => {
    for (const [r, n] of Object.entries(cost)) { if (n > G.cap(st)) throw new Error(r + ' の費用 ' + n + ' が上限 ' + G.cap(st) + ' を超える'); if (st.r[r] < n) st.r[r] = n; }
    G.pay(st, cost);
  };
  const place = (t, k) => {
    const d = G.BD[t];
    if (d.hide || !free(k) || (d.lv && st.lv < d.lv) || (d.shore && !G.nb(k).some(j => !G.isLand(T[j])))) throw new Error('置けない: ' + t + ' ' + k);
    afford(d.cost); st.blds.push(t === 'barracks' ? { t, k, train: 'mars' } : { t, k });
  };
  const tileFor = t => { // 近いところに寄せつつ、癖の「ばらけ」で揺らす
    let c = freeTiles(); if (G.BD[t].shore) c = c.filter(k => G.nb(k).some(j => !G.isLand(T[j])));
    const sc = k => G.dist(k) + R() * spread;
    while (c.length) { const k = c.reduce((best, k) => (best < 0 || sc(k) < sc(best) ? k : best), -1); if (reach(k)) return k; c = c.filter(x => x !== k); }
    return -1;
  };
  const store = () => { const k = tileFor('store'); if (k >= 0) place('store', k); return k >= 0; };
  const expand = () => {
    const nx = G.LV[st.lv + 1]; if (!nx) return false;
    while (Math.max(...Object.values(nx.c)) > G.cap(st)) if (!store()) throw new Error('倉庫を置けず開拓できない');
    afford(nx.c); st.lv++; return true;
  };

  // 目標の大きさ
  const lvJ = s + (R() - .5) * .08, targetLv = lvJ < .1 ? 0 : lvJ < .28 ? 1 : lvJ < .55 ? 2 : 3;
  let B = Math.max(2, Math.round(2 + 30 * s + (R() * 4 - 2)));
  let vt = Math.round(2 + 22 * s ** .9 * (.8 + .4 * R()));
  let houses = Math.ceil((vt - 2) / 2);
  const farms = Math.max(1, Math.ceil(vt / 16));
  if (houses + farms + 1 > B) houses = Math.max(0, B - farms - 1);
  vt = Math.min(vt, 2 + houses * 2);

  // 建てる順（建物の並びは仕事の順にもなる）：家・食料・木こり → 余りを癖で埋める
  const plan = [];
  for (let i = 0; i < houses; i++) plan.push('house');
  for (let i = 0; i < farms; i++) plan.push(R() < .35 ? 'fisher' : 'farm');
  plan.push('lumber');
  const towers = Math.round(DEF.tower(s) * cfg.tower * (.8 + .4 * R()));
  for (let i = 0; i < towers && plan.length < B + towers; i++) plan.push('tower');
  const allowed = Object.entries(cfg.w).filter(([t]) => !(G.BD[t].lv > targetLv));
  const total = allowed.reduce((a, [, w]) => a + w, 0);
  const pickType = () => { let x = R() * total; for (const [t, w] of allowed) if ((x -= w) < 0) return t; return allowed[0][0]; };
  while (plan.length < B + towers) plan.push(pickType());
  // 兵舎：兵重視は多め、ほかも中盤からは1軒（資源重視は半分の島だけ）
  const wantB = targetLv < 1 ? 0 : style === 'army' ? 1 + Math.round(3 * s) : s > .2 ? 1 : 0;
  for (let i = plan.filter(t => t === 'barracks').length; i < wantB; i++) plan.splice(plan.length - 1 - ri(0, 2), 1, 'barracks');
  if (targetLv >= 2 && !plan.includes('store')) plan.splice(houses + farms + 1, 0, 'store');
  // 鉱山・兵舎・フルメンは開拓レベル1から。核（家・食料・木こり）のあとに回す
  const core = plan.slice(0, houses + farms + 1), rest = plan.slice(houses + farms + 1);
  for (let i = rest.length - 1; i > 0; i--) { const j = ri(0, i); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  const order = [...core, ...rest.filter(t => !G.BD[t].lv), ...rest.filter(t => G.BD[t].lv)];

  // 実行：建てる・足りなければ開拓
  const marks = [Math.min(3 + ri(0, 2), order.length), Math.round(order.length * .45), Math.round(order.length * .7)];
  order.forEach((t, i) => {
    while (st.lv < targetLv && i >= marks[st.lv]) expand();
    while (G.BD[t].lv > st.lv && st.lv < targetLv) expand();
    if (G.BD[t].lv > st.lv) return;
    let k = tileFor(t);
    if (k < 0 && st.lv < targetLv) { expand(); k = tileFor(t); }
    if (k >= 0) place(t, k);
  });
  while (st.lv < targetLv) expand();

  // 城壁：ところどころ連なるように、島の外寄りに置く
  const nWall = Math.round(cfg.wall0 * (s < .3 ? 1 : 0) + DEF.wall(s) * cfg.wall * (.8 + .4 * R()));
  let last = -1;
  for (let i = 0; i < nWall; i++) {
    const c = freeTiles().filter(k => G.dist(k) >= 3.5 && reach(k)); if (!c.length) break;
    const near = last >= 0 && R() < .75 ? c.filter(k => G.nb(last).includes(k)) : [];
    const pool = near.length ? near : c;
    const edge = pool.reduce((best, k) => (best < 0 || G.dist(k) + R() * 2 > G.dist(best) + R() * 2 ? k : best), -1);
    place('wall', edge); last = edge;
  }

  // 村人：家の数まで引っ越してくる。食料が毎分マイナスにならないようにする
  while (st.v.length < Math.min(vt, G.homes(st))) st.v.push(G.freeName(st));
  while (G.rates(st).f < 0 && st.v.length > 2) st.v.pop();

  // 隊長（初回ガチャ）と兵
  if (captain) G.firstGacha(st, () => (Object.keys(G.CAPTAINS).indexOf(captain) + .5) / 3);
  const barracks = st.blds.filter(b => b.t === 'barracks');
  if (barracks.length) {
    const n = clamp(Math.round(cfg.army * DEF.troops(s) * (.8 + .4 * R())), 1, 60); // 守備兵は30までしか出ないので、60を超える兵は見かけの総合力を上げるだけ
    const wt = ['mars', 'diana', 'inf'].map(() => .3 + R()), sum = wt[0] + wt[1] + wt[2];
    const split = { mars: Math.round(n * wt[0] / sum), diana: Math.round(n * wt[1] / sum) }; split.inf = Math.max(0, n - split.mars - split.diana);
    for (const u of Object.keys(split)) { for (let i = 0; i < split[u]; i++) { afford(G.TROOPS[u].cost); st.troops[u]++; } }
    const kinds = Object.keys(split).filter(u => split[u] > 0);
    barracks.forEach(b => { b.train = kinds[ri(0, kinds.length - 1)]; });
  }
  st.wins = wins;
  G.checkGoals(st); st.log = []; // 目標の達成（記録は時刻が実行ごとに変わるので消す）

  // 素材は上限の2〜8割、エネルギーは上限までのどこか
  const C = G.cap(st);
  for (const r of ['w', 's', 'f', 'i']) st.r[r] = Math.floor(C * (.2 + .6 * R()));
  st.r.e = Math.floor(G.ecap(st) * (.3 + .7 * R()));
  st.bot = true;
  return st;
}

// ---- 30島を作る ----
export function makeBots(seed = SEED) {
  const M = G.rng(seed), R = () => M();
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  // 強さ s：帯ごとに等間隔＋ゆらぎ
  const ss = [], bandOf = [];
  for (const [bn, n, lo, hi] of BANDS) for (let j = 0; j < n; j++) { ss.push(lo + (hi - lo) * (j + R()) / n); bandOf.push(bn); }
  const order = shuffle(ss.map((_, i) => i));
  const styles = shuffle(STYLE_POOL);
  // 隊長なし（7島）は弱いほうの半分から選ぶ
  const caps = shuffle(CAP_POOL.filter(Boolean)); const weakest = [...order].sort((a, b) => ss[a] - ss[b]).slice(0, 15);
  const noCap = new Set(shuffle(weakest).slice(0, 7));
  const out = order.map((si, idx) => {
    const s = ss[si], name = BOT_NAMES[idx], seedI = Math.floor(R() * 1e9), r = G.rng(Math.floor(R() * 2 ** 31));
    const style = styles[idx], captain = noCap.has(si) ? null : caps.pop();
    const wins = style === 'army' && s > .25 ? 1 + Math.floor(r() * (2 + 30 * s)) : r() < .3 * s ? 1 + Math.floor(r() * 5) : 0;
    const st = buildIsland({ R: r, name, seed: seedI, s, style, captain, wins });
    const trophies = clamp(Math.round(900 * s ** 1.2 + (r() + r() - 1) * 100), 0, 900);
    const lastSeenMin = 1 + Math.floor(10079 * r() ** 1.4);
    const createdMin = Math.max(lastSeenMin + 60, Math.round((.2 + 30 * s) * 1440 * (.8 + .4 * r())));
    const hex = Array.from({ length: 4 }, () => Math.floor(r() * 2 ** 32).toString(16).padStart(8, '0')).join('');
    return { id: ID_PREFIX + String(idx + 1).padStart(12, '0'), name, secret_hash: 'bot:' + hex, st, ver: 1, trophies, power: G.total(st), band: bandOf[si], style, s, lastSeenMin, createdMin, shieldMin: 0, _r: r };
  });
  // 保護中：始めたて・序盤から3島（始めたての120分保護の残り）、中堅から2島（攻められた後の保護の残り）
  const pickBy = (band, n, f) => shuffle(out.filter(b => band.includes(b.band) && !b.shieldMin)).slice(0, n).forEach(f);
  pickBy(['新米', '序盤'], 3, b => { b.lastSeenMin = 5 + Math.floor(b._r() * 55); b.shieldMin = 20 + Math.floor(b._r() * (110 - b.lastSeenMin)); b.createdMin = b.lastSeenMin + 30; });
  pickBy(['中堅'], 2, b => { b.lastSeenMin = 5 + Math.floor(b._r() * 175); b.shieldMin = 30 + Math.floor(b._r() * 150); });
  for (const b of out) delete b._r;
  return out;
}

// ---- SQL ----
const q = s => "'" + String(s).replace(/'/g, "''") + "'";
const ago = m => `now() - interval '${m} minutes'`;
export function toSeedSql(bots) {
  const rows = bots.map(b => {
    const shield = b.shieldMin > 0 ? `now() + interval '${b.shieldMin} minutes'` : ago(b.lastSeenMin + 60); // 保護なしは過去の時刻
    return `  (${q(b.id)}, ${q(b.secret_hash)}, ${q(b.name)}, jsonb_set($bot$${JSON.stringify(b.st)}$bot$::jsonb, '{last}', to_jsonb((extract(epoch from now()) * 1000)::bigint)), ${b.ver}, ${b.trophies}, ${b.power}, ${shield}, ${ago(b.lastSeenMin)}, ${ago(b.createdMin)})`;
  });
  return [
    '-- ボット島30個（試しに遊ぶ版で攻め込む相手）。tools/bots.mjs が作る。直接は編集しない。',
    '-- 固定の id と on conflict do nothing なので、何回流しても二重にならない（すでにあるボットは変えない）。',
    '-- すでに本番にいるボットを作り直した設計に更新するときは update_bots_fixed.sql を使う（これが今の更新用。昔の update_bots.sql は廃止）。',
    "-- secret_hash は 'bot:' で始まり、sha256 の16進（64字）にはなりえないので、誰もログインできない。",
    '-- st.bot = true がボットの印。消すときは unseed_bots.sql。',
    'begin;',
    'insert into isl_players (id, secret_hash, name, st, ver, trophies, power, shield_until, last_seen, created_at) values',
    rows.join(',\n'),
    'on conflict (id) do nothing;',
    'commit;',
    ''
  ].join('\n');
}
// 本番に入っているボットの島を、いまの設計に作り替える更新用。流す前提で作るが、このツールは流さない。
// 印（st に {"bot": true}）のある行だけを、st・power・ver だけ更新する。トロフィー・保護・最終ログイン・名前・パスワード代わりの値には触れない。
// ver を +1 するので、ちょうど戦闘中などで同じ行を書いている処理は楽観ロックで弾かれて、やり直しになる。
export function toUpdateSql(bots) {
  const rows = bots.map(b => `update isl_players set st = jsonb_set($bot$${JSON.stringify(b.st)}$bot$::jsonb, '{last}', to_jsonb((extract(epoch from now()) * 1000)::bigint)), power = ${b.power}, ver = ver + 1 where id = ${q(b.id)} and st @> '{"bot": true}'::jsonb;`);
  return [
    '-- ボット島30個の強さを作り直した版に更新する。tools/bots.mjs が作る。直接は編集しない。本番に流すのは人がやる。',
    '-- id が一致し、かつ st に {"bot": true} のある行だけを、st（島の中身）・power・ver だけ更新する（本物のプレイヤーには当たらない）。',
    '-- トロフィー・保護（shield_until）・last_seen・name・secret_hash・戦闘中の印（battle_until）は変えない。',
    '-- ボットは兵を育てないので、攻められて減った兵や素材・壊れた建物は、この更新で元に戻る。',
    '-- 本番に無い id は何も起きない（先に seed_bots.sql を流す）。何回流しても同じ結果になる（ver だけ増える）。',
    'begin;',
    ...rows,
    'commit;',
    ''
  ].join('\n');
}
// 固定の島（rules.js の ISLE）に移す時の更新用。中身は toUpdateSql と同じ（ボットの建物を固定の島の草地に置き直した版）。本番に流すのは人がやる
export function toFixedSql(bots) {
  return [
    '-- ボット島30個を、固定の島（島の絵の 13×13。rules.js の ISLE）に合わせて置き直した版に更新する。tools/bots.mjs が作る。直接は編集しない。',
    '-- 新しい rules.js（固定の島）の関数をデプロイしてから流す。古い関数のままだと、ボットの建物が昔の島の形の上に出てしまう。',
    '-- 今のボット更新用はこのファイルだけ（昔の update_bots.sql は廃止。新しく島を入れるのは seed_bots.sql、消すのは unseed_bots.sql）。',
    '-- 流す前の確かめ（本番の SQL エディタで、この順に）：',
    '--   1. 戦闘中の行が無いこと：select count(*) from isl_battles where done = false;  が 0 件のときだけ流す（戦闘中の島の建物を動かすと、戦闘の結果が古い配置に書き戻される）。',
    '--   2. 建物が草地78マスより多い島が無いこと：select id, jsonb_array_length(st->\'blds\') from isl_players where jsonb_array_length(st->\'blds\') > 78;  が 0 件か確かめる（多い島は、入りきらない建物が絵の外に残る）。',
    toUpdateSql(bots)
  ].join('\n');
}
export function toUnseedSql() {
  const bots = "(select id from isl_players where st @> '{\"bot\": true}'::jsonb)";
  return [
    '-- ボット島を消す。st に {"bot": true} のある行と、その行が攻め手・守り手の isl_battles と isl_raids の行だけを消す。',
    '-- 本物のプレイヤーの行は消さない（ボットとの戦いの履歴は消える）。',
    'begin;',
    `delete from isl_battles where attacker in ${bots} or defender in ${bots};`,
    `delete from isl_raids where attacker in ${bots} or defender in ${bots};`,
    "delete from isl_players where st @> '{\"bot\": true}'::jsonb;",
    'commit;',
    ''
  ].join('\n');
}

// ---- 実行 ----
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const seed = process.argv[2] ? Number(process.argv[2]) : SEED, dir = join(dirname(fileURLToPath(import.meta.url)), '../supabase');
  const bots = makeBots(seed);
  writeFileSync(join(dir, 'seed_bots.sql'), toSeedSql(bots));
  writeFileSync(join(dir, 'unseed_bots.sql'), toUnseedSql());
  writeFileSync(join(dir, 'update_bots_fixed.sql'), toFixedSql(bots));
  console.log('書き出しました：supabase/seed_bots.sql, unseed_bots.sql, update_bots_fixed.sql（種 ' + seed + '）');
  for (const b of [...bots].sort((a, c) => a.power - c.power)) console.log([b.name.padEnd(10), b.style.padEnd(4), 'lv' + b.st.lv, '総合力' + String(b.power).padStart(4), 'T' + String(b.trophies).padStart(4), '兵' + String(G.army(b.st)).padStart(3), b.st.captain || '-'].join(' '));
}
