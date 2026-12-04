// 戦闘画面の進め方（battle-flow.js）の検証：画面で記録した指示を、サーバーの run が同じ結果に再現できるか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genIsland, N, HOME, ENERGY } from '../rules.js';
import { snapshot, canDeploy, run, summary, SCOUT_TICKS, BATTLE_TICKS, MAX_CMDS } from '../battle.js';
import { createFlow, put, go, quit, advance, ext, decline, clockLabel, deployTiles, QUIPS } from '../battle-flow.js';

const T = genIsland(42);
const K = (x, z) => z * N + x;
const HOUSE = K(6, 5);
// 壊しきれないように建物を硬くした島（時計0まで続けるため）
function hardSnap() {
  const s = snapshot({ blds: [{ t: 'hut', k: HOME }, { t: 'house', k: HOUSE }, { t: 'tower', k: K(16, 13) }], troops: { mars: 0, diana: 0, inf: 0 } }, T);
  for (const o of s.blds) o.hp = 100000;
  return s;
}
const softSnap = () => snapshot({ blds: [{ t: 'hut', k: HOME }, { t: 'house', k: HOUSE }], troops: { mars: 1, diana: 0, inf: 0 } }, T);
const A = () => ({ troops: { mars: 3, diana: 1, inf: 0 }, cap: 'jupiter' });
const first = (b, u) => { for (let k = 0; k < N * N; k++) if (canDeploy(b, u, k)) return k; return -1; };
const same = (f, snap, seed, army) => {
  const r = run(snap, seed, army, f.cmds);
  assert.equal(r.tick, f.b.tick, 'コマがずれた');
  assert.equal(JSON.stringify(r.units), JSON.stringify(f.b.units), '兵がずれた');
  assert.equal(JSON.stringify(r.blds), JSON.stringify(f.b.blds), '建物がずれた');
  assert.deepEqual(summary(r), summary(f.b));
};

test('時計の表示：偵察中は「偵察 残りN秒」、置いたら「残りN秒」', () => {
  const f = createFlow(hardSnap(), 3, A());
  assert.equal(clockLabel(f.b), '偵察 残り30秒');
  advance(f, 15);
  assert.equal(clockLabel(f.b), '偵察 残り29秒'); // 28.5秒は切り上げ
  assert.equal(put(f, 'mars', first(f.b, 'mars')), 'ok');
  assert.equal(clockLabel(f.b), '残り90秒');
});

test('置く：置けた時だけ今のコマで記録する。置けない場所・手持ちなしは記録しない', () => {
  const f = createFlow(hardSnap(), 3, A());
  advance(f, 7);
  const k = first(f.b, 'mars');
  assert.equal(put(f, 'mars', HOME), 'bad');       // 小屋の上
  assert.equal(put(f, 'inf', k), 'none');           // 歩兵は0人
  assert.equal(put(f, 'neptune', k), 'none');       // 隊長が違う
  assert.equal(f.cmds.length, 0);
  assert.equal(put(f, 'mars', k), 'ok');
  assert.deepEqual(f.cmds, [{ c: 7, a: 'put', u: 'mars', k }]);
  assert.equal(f.b.left.mars, 2);
});

test('隊長への指示：隊長が戦場にいる時だけ go を記録する', () => {
  const f = createFlow(hardSnap(), 3, A());
  assert.equal(go(f, HOUSE), 'none');
  put(f, 'jupiter', first(f.b, 'jupiter'));
  advance(f, 3);
  assert.equal(go(f, HOUSE), 'ok');
  assert.deepEqual(f.cmds.at(-1), { c: 3, a: 'go', k: HOUSE });
});

test('時計0：canExt でエネルギー15以上なら延長を待つ。15未満なら終わる', () => {
  for (const [e, want] of [[ENERGY.ext, 'ext'], [ENERGY.ext - 1, 'over']]) {
    const f = createFlow(hardSnap(), 3, A());
    f.energy = e;
    put(f, 'mars', first(f.b, 'mars'));
    advance(f, 5000);
    assert.equal(f.phase, want, 'エネルギー' + e);
    assert.equal(f.b.tick, BATTLE_TICKS);
  }
});

test('延長：押したコマで ext を記録し、延長中に置いた兵も含めて run と一致する', () => {
  const snap = hardSnap(), f = createFlow(snap, 4, A());
  f.energy = 30;
  advance(f, 50);
  put(f, 'mars', first(f.b, 'mars'));                 // 偵察中に置く
  advance(f, 5000);
  assert.equal(f.phase, 'ext');
  assert.equal(put(f, 'mars', first(f.b, 'mars')), 'over'); // 待っている間は置けない
  const t = f.b.tick;
  ext(f);
  assert.equal(f.phase, 'run');
  assert.deepEqual(f.cmds.at(-1), { c: t, a: 'ext' });
  assert.equal(clockLabel(f.b), '残り30秒');
  advance(f, 1);
  assert.equal(put(f, 'mars', first(f.b, 'mars')), 'ok');
  advance(f, 5000);
  assert.equal(f.phase, 'over');
  assert.equal(summary(f.b).ext, 1);
  same(f, snap, 4, A());
});

test('延長しない：やめると終わり、記録に ext は入らない', () => {
  const f = createFlow(hardSnap(), 4, A());
  f.energy = 99;
  put(f, 'mars', first(f.b, 'mars'));
  advance(f, 5000);
  decline(f);
  assert.equal(f.phase, 'over');
  assert.ok(!f.cmds.some(c => c.a === 'ext'));
  assert.equal(advance(f, 10), 0);
});

test('撤退：quit を記録して終わり、run も同じコマで終わる', () => {
  const snap = softSnap(), f = createFlow(snap, 9, A());
  put(f, 'mars', first(f.b, 'mars'));
  advance(f, 40);
  quit(f);
  assert.equal(f.phase, 'over');
  assert.deepEqual(f.cmds.at(-1), { c: 40, a: 'quit' });
  same(f, snap, 9, A());
});

test('ふつうの戦闘：何度かに分けて進めても run と一致する', () => {
  const snap = softSnap(), f = createFlow(snap, 11, A());
  advance(f, 3); put(f, 'mars', first(f.b, 'mars'));
  advance(f, 2); put(f, 'diana', first(f.b, 'diana'));
  advance(f, 4); put(f, 'jupiter', first(f.b, 'jupiter'));
  for (let i = 0; i < 400 && f.phase === 'run'; i++) { advance(f, 3); if (i === 20) go(f, HOUSE); }
  assert.equal(f.phase, 'over');
  same(f, snap, 11, A());
});

test('置ける場所の一覧は canDeploy と同じ', () => {
  const f = createFlow(softSnap(), 1, A());
  for (const u of ['mars', 'neptune', 'hayabusa']) {
    const want = [];
    for (let k = 0; k < N * N; k++) if (canDeploy(f.b, u, k)) want.push(k);
    assert.deepEqual(deployTiles(f.b, u), want);
  }
});

test('癖の一言', () => {
  assert.equal(QUIPS.bird, '鳥だ！');
  assert.equal(QUIPS.fuel_out, '燃料切れ…');
  assert.ok(QUIPS.bolt_self.startsWith('ギャー'));
  assert.equal(SCOUT_TICKS, 300);
});

test('記録の上限：サーバーが読む MAX_CMDS 件まで。超える指示は受け付けず、撤退の1件分だけ残す', () => {
  const snap = hardSnap(), f = createFlow(snap, 5, A());
  advance(f, 3); put(f, 'mars', first(f.b, 'mars'));
  while (f.cmds.length < MAX_CMDS - 1) f.cmds.push({ c: f.b.tick, a: 'go', k: HOUSE }); // 連打した後を作る
  const tick = f.b.tick, n = f.cmds.length, units = f.b.units.length;
  assert.equal(go(f, HOUSE), 'over', '上限では go を受け付けない');
  assert.equal(put(f, 'mars', first(f.b, 'mars')), 'over', '上限では put を受け付けない');
  assert.equal(f.cmds.length, n);
  assert.equal(f.b.units.length, units, '受け付けない指示は戦闘の状態も変えない');
  quit(f);
  assert.equal(f.cmds.length, MAX_CMDS, '撤退は最後の1件として受け付ける');
  assert.equal(f.cmds[MAX_CMDS - 1].a, 'quit');
  assert.equal(f.phase, 'over');
  assert.equal(run(snap, 5, A(), f.cmds).tick, tick, '先頭 MAX_CMDS 件に撤退が入るので run も同じコマで終わる');
});

test('記録の上限：時計0の延長も上限なら受け付けず、終わりにする', () => {
  const f = createFlow(hardSnap(), 6, A()); f.energy = ENERGY.ext;
  advance(f, 1e6); assert.equal(f.phase, 'ext');
  while (f.cmds.length < MAX_CMDS - 1) f.cmds.push({ c: 0, a: 'go', k: HOUSE });
  assert.equal(ext(f), false);
  assert.equal(f.phase, 'over');
  assert.ok(!f.cmds.some(c => c.a === 'ext'));
});
