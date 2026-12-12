// 固定の島（全員同じ形・島の絵の 13×13 に合わせる）と、開放範囲・古い島の建物の移し替え（migrateBlds）の決まり
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../rules.js';
import * as F from '../fixed.js';

const { N, HOME } = G;
const H = HOME % N; // HOME の X（=Z）
const T = G.genIsland(1);
const cnt = ty => T.filter(t => t === ty).length;
const gx = k => k % N - H + (G.ISLE.cols >> 1), gz = k => (k / N | 0) - H + (G.ISLE.rows >> 1); // 絵の格子の列・行

test('固定の島：種が違っても形は同じ', () => {
  for (const s of [0, 42, 20261204, 987654321]) assert.deepEqual(G.genIsland(s), T);
  assert.equal(T.length, N * N);
});

test('固定の島：陸は絵の 13×13 の中だけ。外はすべて海', () => {
  for (let k = 0; k < N * N; k++) {
    const c = gx(k), r = gz(k), inside = c >= 0 && r >= 0 && c < 13 && r < 13;
    if (!inside) assert.equal(T[k], 'sea', 'k=' + k);
  }
});

test('固定の島：草地は絵のマスク（#）と一致し、建てられるマスと同じ', () => {
  for (let k = 0; k < N * N; k++) assert.equal(T[k] === 'grass', F.buildable(k), 'k=' + k);
  assert.equal(T[HOME], 'grass');
});

test('固定の島：資源マスの数（草78・木35・岩9・金の鉱石1・池10・崖と海側36）', () => {
  assert.deepEqual([cnt('grass'), cnt('forest'), cnt('rock'), cnt('ore'), cnt('water')], [78, 35, 9, 1, 10]);
  assert.equal(N * N - cnt('grass') - cnt('forest') - cnt('rock') - cnt('ore') - cnt('water'), cnt('sea'));
  assert.equal(cnt('sea') - (N * N - 169), 36); // 格子の中の崖・海側
});

test('固定の島：絵に見える物の場所（真ん中の池・右上の金の鉱石・左上の岩）', () => {
  const at = (c, r) => T[(H + r - 6) * N + H + c - 6];
  assert.equal(at(4, 4), 'water');
  assert.equal(at(6, 0), 'ore');
  assert.equal(at(1, 2), 'rock');
  assert.equal(at(0, 6), 'forest');
  assert.equal(at(12, 12), 'sea');
});

test('固定の島：genIsland は毎回新しい配列を返す（書き換えても次に影響しない）', () => {
  const a = G.genIsland(3); a[HOME] = 'sea';
  assert.equal(G.genIsland(3)[HOME], 'grass');
});

test('開放範囲：絵の中心（HOME）からの距離で、レベルが上がるほど広がる', () => {
  const rs = G.LV.map(l => l.r);
  assert.deepEqual(rs, [3, 4.5, 6.1, 8]);
  assert.equal(G.dist(HOME), 0);
  const open = lv => T.filter((ty, k) => ty === 'grass' && G.isOpen({ lv }, k)).length;
  assert.deepEqual([0, 1, 2, 3].map(open), [20, 49, 69, 78]); // 最初から真ん中の草地20マス、最後は草地すべて
  assert.equal(G.isOpen({ lv: 2 }, T.indexOf('ore')), true); // 金の鉱石は Lv3（lv2）で開く
  assert.equal(G.isOpen({ lv: 1 }, T.indexOf('ore')), false);
});

// ---- migrateBlds ----
const st0 = blds => ({ lv: 3, blds });
const grass = k => T[k] === 'grass';

test('migrateBlds：建てられるマスの建物は動かさない', () => {
  const st = st0([{ t: 'hut', k: HOME }, { t: 'house', k: HOME + 1 }]);
  assert.deepEqual(G.migrateBlds(st).blds, st.blds);
});

test('migrateBlds：絵の外・草地でないマスの建物を、いちばん近い空いた草地へ動かす', () => {
  const pond = (H - 2) * N + H - 2; // 池（絵の 4,4）
  const st = st0([{ t: 'hut', k: HOME }, { t: 'wall', k: 0 }, { t: 'farm', k: pond }]);
  const out = G.migrateBlds(st).blds;
  assert.equal(out.length, 3);
  assert.equal(out[0].k, HOME);
  for (const b of out) assert.ok(grass(b.k), b.t + ' k=' + b.k);
  assert.equal(new Set(out.map(b => b.k)).size, 3);
  // 池の建物は、池にいちばん近い空いた草地へ
  const d2 = (a, b) => (a % N - b % N) ** 2 + ((a / N | 0) - (b / N | 0)) ** 2;
  const best = Math.min(...T.map((ty, k) => ty === 'grass' && k !== HOME && k !== out[1].k ? d2(k, pond) : 1e9));
  assert.equal(d2(out[2].k, pond), best);
  assert.equal(out[2].t, 'farm');
});

test('migrateBlds：重ね置きは後の建物を動かす。ほかの値（兵舎の train など）は残す', () => {
  const st = st0([{ t: 'hut', k: HOME }, { t: 'barracks', k: HOME + 1, train: 'diana', p: .5 }, { t: 'house', k: HOME + 1 }]);
  const out = G.migrateBlds(st).blds;
  assert.equal(out[1].k, HOME + 1);
  assert.deepEqual({ ...out[1] }, { t: 'barracks', k: HOME + 1, train: 'diana', p: .5 });
  assert.notEqual(out[2].k, HOME + 1); assert.ok(grass(out[2].k));
});

test('migrateBlds：純粋（元の st を変えない）・決定的・2回かけても同じ', () => {
  const st = st0([{ t: 'hut', k: HOME }, { t: 'wall', k: 5 }, { t: 'tower', k: N * N - 1 }, { t: 'house', k: 3 * N + 20 }]);
  const keep = JSON.stringify(st);
  const a = G.migrateBlds(st), b = G.migrateBlds(JSON.parse(keep));
  assert.equal(JSON.stringify(st), keep);
  assert.deepEqual(a, b);
  assert.deepEqual(G.migrateBlds(a), a);
});

test('migrateBlds：草地が足りない時は、動かせない建物をそのまま残す（消さない）', () => {
  const g = T.map((ty, k) => ty === 'grass' ? k : -1).filter(k => k >= 0);
  const blds = g.map(k => ({ t: 'house', k })).concat([{ t: 'wall', k: 0 }]);
  const out = G.migrateBlds(st0(blds)).blds;
  assert.equal(out.length, blds.length);
  assert.equal(out[out.length - 1].k, 0);
});

test('migrateBlds：試験用の大きな島（26×26 のあちこちに24棟）も、全部が絵の草地に収まる', () => {
  const blds = [{ t: 'hut', k: HOME }];
  for (let i = 0; blds.length < 24; i++) blds.push({ t: 'house', k: (i * 97 + 31) % (N * N) });
  const out = G.migrateBlds(st0(blds)).blds;
  assert.equal(out.filter(b => F.buildable(b.k)).length, 24);
  assert.equal(new Set(out.map(b => b.k)).size, 24);
  assert.deepEqual(F.split(out), { shown: out, off: 0 }); // 「島の外の建物」の案内は出ない
});

// ---- 本番の移行SQL（supabase/migrate_fixed_island.sql。tools/fixed-island-sql.mjs が作る。本番に流すのは人がやる） ----
test('移行SQL：生成器の出力と同じで、草地の一覧が固定の島と一致し、ボット以外の行の st と ver だけを書き換える', async () => {
  const { readFileSync } = await import('node:fs');
  const { toMigrateSql } = await import('../tools/fixed-island-sql.mjs');
  const sql = toMigrateSql();
  assert.equal(readFileSync(new URL('../supabase/migrate_fixed_island.sql', import.meta.url), 'utf8'), sql, 'migrate_fixed_island.sql が生成器の出力と違う（node tools/fixed-island-sql.mjs で作り直す）');
  const g = sql.match(/array\[([0-9, ]+)\]::int\[\]/)[1].split(',').map(Number);
  assert.deepEqual(g, T.map((ty, k) => ty === 'grass' ? k : -1).filter(k => k >= 0));
  const upd = sql.split('\n').filter(l => /^update /i.test(l));
  assert.equal(upd.length, 1);
  assert.match(upd[0], /set st = pg_temp\.isl_fix_blds\(st\), ver = ver \+ 1/);
  assert.match(upd[0], /not \(st @> '\{"bot": true\}'::jsonb\)/);
  const body = sql.split('\n').filter(l => !l.startsWith('--')).join('\n');
  assert.ok(!/\binsert\b|\bdelete\b|\bdrop\b|\btruncate\b|shield_until|trophies|secret_hash/i.test(body));
  assert.match(sql, /^begin;$/m); assert.match(sql, /^commit;$/m);
  assert.match(sql, /isl_battles where done = false/); assert.match(sql, /> 78/); // 流す前の確かめ
  const full = JSON.parse(sql.match(/cap_of jsonb := '(\{.*?\})'::jsonb/)[1]); // 資源のマスの上限が rules.js の amt と同じ
  assert.deepEqual(full, Object.fromEntries(T.map((ty, k) => [k, G.amt({ t: {} }, T, k, 0)]).filter(([, n]) => n > 0).map(([k, n]) => [String(k), n])));
});

// ---- 差し戻し：切り終えたマスの建物と、昔の島の採取の記録（st.t） ----
const forestK = T.indexOf('forest'), rockK = T.indexOf('rock');
test('migrateBlds：切り終えた木・岩のマス（サーバーの build が [0,0] にする所）の建物は正しい置き場所として動かさない', () => {
  const st = { lv: 3, blds: [{ t: 'hut', k: HOME }, { t: 'house', k: forestK }, { t: 'wall', k: rockK }], t: { [forestK]: [0, 0], [rockK]: [0, 0] } };
  const out = G.migrateBlds(st);
  assert.deepEqual(out.blds.map(b => b.k), [HOME, forestK, rockK]);
  assert.deepEqual(G.migrateBlds(out), out);
});

test('migrateBlds：まだ木が残る・育ち直すマスの建物は、草地へ動かす', () => {
  const st = { lv: 3, blds: [{ t: 'hut', k: HOME }, { t: 'house', k: forestK }, { t: 'farm', k: rockK }], t: { [rockK]: [0, 1e15] } };
  const out = G.migrateBlds(st).blds;
  assert.equal(T[out[1].k], 'grass'); assert.equal(T[out[2].k], 'grass');
});

test('migrateBlds：昔の島の採取の記録は、資源でなくなったマスは捨て、資源のマスは新しい上限（木5・岩8・鉱石6）に丸める', () => {
  const grassK = T.indexOf('grass'), seaK = 0, oreK = T.indexOf('ore');
  const st = { lv: 3, blds: [{ t: 'hut', k: HOME }], t: { [grassK]: [2, 99], [seaK]: [0, 5], [forestK]: [7, 0], [rockK]: [3, 123], [oreK]: [9, 0] } };
  const keep = JSON.stringify(st);
  const out = G.migrateBlds(st);
  assert.deepEqual(out.t, { [forestK]: [5, 0], [rockK]: [3, 123], [oreK]: [6, 0] });
  assert.equal(JSON.stringify(st), keep, '元の st は変えない');
  assert.deepEqual(G.migrateBlds(out), out);
  assert.deepEqual(G.migrateBlds({ lv: 0, blds: [{ t: 'hut', k: HOME }] }).t, undefined, 't の無い島はそのまま');
});
