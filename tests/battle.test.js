// 戦闘の進行（battle.js）の検証：決まった刻み・整数だけで、毎回同じ結果になるか
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { genIsland, N, HOME, isLand, nb } from '../rules.js';
import { oldIsland } from './old-island.js';
import { UNIT, DEFS, snapshot, createBattle, canDeploy, command, step, isOver, run, summary, canExt, BATTLE_TICKS, SCOUT_TICKS, EXT_TICKS } from '../battle.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const T = oldIsland(42); // 手作りの配置の座標は昔の島（種42）の形に合わせてある。固定の島での戦闘は最後のテスト
const K = (x, z) => z * N + x;

// 小さな手作りの島：小屋・見張り台1・城壁2・家1
const HOUSE = K(6, 5);
function smallDef(troops = { mars: 2, diana: 0, inf: 0 }) {
  return {
    blds: [
      { t: 'hut', k: HOME },
      { t: 'tower', k: K(16, 13) },
      { t: 'wall', k: K(13, 11) },
      { t: 'wall', k: K(14, 11) },
      { t: 'house', k: HOUSE }
    ],
    troops
  };
}
const ARMY = { troops: { mars: 10, diana: 6, inf: 6 }, cap: 'jupiter' };
const army = () => JSON.parse(JSON.stringify(ARMY));

// 目標タイルに近い順に、その兵を置ける場所を n 個
function spots(b, u, near, n) {
  const nx = near % N, nz = near / N | 0, r = [];
  for (let k = 0; k < N * N; k++) if (canDeploy(b, u, k)) r.push(k);
  r.sort((a, c) => ((a % N - nx) ** 2 + ((a / N | 0) - nz) ** 2) - ((c % N - nx) ** 2 + ((c / N | 0) - nz) ** 2) || a - c);
  return r.slice(0, n);
}
const state = b => JSON.stringify({ tick: b.tick, units: b.units, blds: b.blds, left: b.left });
const bld = (b, k) => b.blds.find(o => o.k === k);

function standardCmds(snap, seed) {
  const b = createBattle(snap, seed, army());
  const cmds = [];
  spots(b, 'mars', HOUSE, 10).forEach((k, i) => cmds.push({ c: i, a: 'put', u: 'mars', k }));
  spots(b, 'diana', HOME, 6).forEach((k, i) => cmds.push({ c: 20 + i, a: 'put', u: 'diana', k }));
  spots(b, 'inf', HOME, 6).forEach((k, i) => cmds.push({ c: 30 + i, a: 'put', u: 'inf', k }));
  cmds.push({ c: 40, a: 'put', u: 'jupiter', k: spots(b, 'jupiter', HOME, 1)[0] });
  return cmds;
}

test('決定性：同じ入力なら同じ結果、種を変えると癖の出方が変わる', () => {
  const snap = snapshot(smallDef(), T);
  const cmds = standardCmds(snap, 7);
  const a = run(snap, 7, army(), cmds), b = run(snap, 7, army(), cmds);
  assert.equal(state(a), state(b));
  const base = state(a);
  let differs = 0;
  for (let s = 100; s < 110; s++) if (state(run(snap, s, army(), cmds)) !== base) differs++;
  assert.ok(differs >= 1, '種を変えても結果がまったく変わらない');
});

test('指示なしなら何も壊れない', () => {
  const b = run(snapshot(smallDef(), T), 1, army(), []);
  // Task 11：誰も置かなければ偵察30秒が丸ごと過ぎてから90秒の時計が回る
  assert.equal(b.tick, SCOUT_TICKS + BATTLE_TICKS);
  for (const o of b.blds) assert.equal(o.hp, o.max, o.t + ' が減っている');
});

test('マルス兵10人で家を壊せる', () => {
  const snap = snapshot(smallDef({ mars: 0, diana: 0, inf: 0 }), T);
  const b0 = createBattle(snap, 3, { troops: { mars: 10, diana: 0, inf: 0 }, cap: null });
  const cmds = spots(b0, 'mars', HOUSE, 10).map((k, i) => ({ c: i, a: 'put', u: 'mars', k }));
  assert.equal(cmds.length, 10);
  const b = run(snap, 3, { troops: { mars: 10, diana: 0, inf: 0 }, cap: null }, cmds);
  assert.equal(bld(b, HOUSE).hp, 0);
});

// 城壁で四方を囲った家だけの島
const INNER = K(12, 16);
const RING = nb(INNER);
function walledSnap() {
  assert.equal(RING.length, 4);
  for (const k of [INNER, ...RING]) assert.ok(isLand(T[k]));
  return snapshot({ blds: [{ t: 'house', k: INNER }, ...RING.map(k => ({ t: 'wall', k }))], troops: { mars: 0, diana: 0, inf: 0 } }, T);
}

test('城壁は陸の兵をふさぐ：城壁を壊すまで中の家は減らない', () => {
  const snap = walledSnap(), A = { troops: { mars: 8, diana: 4, inf: 4 }, cap: 'jupiter' };
  const b = createBattle(snap, 5, JSON.parse(JSON.stringify(A)));
  const cmds = [];
  spots(b, 'mars', INNER, 16).forEach((k, i) => cmds.push({ c: 0, a: 'put', u: i < 8 ? 'mars' : i < 12 ? 'diana' : 'inf', k }));
  cmds.push({ c: 0, a: 'put', u: 'jupiter', k: cmds[0].k });
  const byTick = {};
  for (const c of cmds) (byTick[c.c] ||= []).push(c);
  let wallBroken = false, houseHit = false;
  while (!isOver(b)) {
    for (const c of byTick[b.tick] || []) command(b, c);
    step(b);
    const walls = b.blds.filter(o => o.t === 'wall');
    if (walls.some(o => o.hp <= 0)) wallBroken = true;
    if (bld(b, INNER).hp < bld(b, INNER).max) {
      houseHit = true;
      assert.ok(wallBroken, '城壁が全部残っているのに家が削られた（コマ ' + b.tick + '）');
    }
  }
  assert.ok(wallBroken, '城壁が1つも壊れなかった');
  assert.ok(houseHit, '城壁を壊した後も家に届かなかった');
});

test('ハヤブサもどきは城壁を越える：城壁を壊さずに中の家を攻撃できる', () => {
  const snap = walledSnap(), A = { troops: { mars: 0, diana: 0, inf: 0 }, cap: 'hayabusa' };
  const b = createBattle(snap, 5, A);
  const k = K(12, 18); // 南の城壁 (12,17) のほうが家より近い場所から飛ぶ
  assert.ok(canDeploy(b, 'hayabusa', k));
  command(b, { c: 0, a: 'put', u: 'hayabusa', k });
  let houseHit = false;
  while (!isOver(b) && b.tick < 300) {
    step(b);
    for (const o of b.blds) if (o.t === 'wall') assert.equal(o.hp, o.max, 'ハヤブサが城壁を壊した');
    if (bld(b, INNER).hp < bld(b, INNER).max) houseHit = true;
  }
  assert.ok(houseHit);
  assert.equal(b.units.find(u => u.u === 'hayabusa').fly, 1);
});

test('ネプトゥヌスは海に置ける、マルス兵は海に置けない', () => {
  const b = createBattle(snapshot(smallDef(), T), 1, { troops: { mars: 3, diana: 0, inf: 0 }, cap: 'neptune' });
  const seaByLand = K(5, 5), coast = K(6, 4), deep = K(0, 0), inland = K(12, 13);
  assert.equal(T[seaByLand], 'sea');
  assert.equal(canDeploy(b, 'neptune', seaByLand), true);
  assert.equal(canDeploy(b, 'mars', seaByLand), false);
  assert.equal(canDeploy(b, 'mars', coast), true);
  assert.equal(canDeploy(b, 'neptune', deep), false, '陸に面していない海');
  assert.equal(canDeploy(b, 'mars', inland), false, '海に面していない陸');
  assert.equal(canDeploy(b, 'mars', HOUSE), false, '建物のあるタイル');
  assert.equal(canDeploy(b, 'hayabusa', inland), true);
  assert.equal(canDeploy(b, 'hayabusa', deep), false, '島の外');
});

test('隊長への指示：go で指した遠い建物・空き地に近づいていく', () => {
  const snap = snapshot(smallDef({ mars: 0, diana: 0, inf: 0 }), T);
  const TOWER = K(16, 13), FIELD = K(18, 16);
  assert.ok(isLand(T[FIELD]));
  for (const [goal, label] of [[TOWER, '建物'], [FIELD, '空き地']]) {
    const b = createBattle(snap, 2, { troops: { mars: 0, diana: 0, inf: 0 }, cap: 'jupiter' });
    // 家のそばに置く（指示がなければ目の前の家を殴り続けて動かない）
    command(b, { c: 0, a: 'put', u: 'jupiter', k: spots(b, 'jupiter', HOUSE, 1)[0] });
    step(b);
    command(b, { c: 1, a: 'go', k: goal });
    const j = () => b.units.find(u => u.u === 'jupiter');
    const d = () => (j().x - ((goal % N) * 100 + 50)) ** 2 + (j().z - ((goal / N | 0) * 100 + 50)) ** 2;
    const before = d();
    for (let i = 0; i < 60; i++) step(b);
    assert.ok(d() < before, label + 'に近づいていない');
  }
});

test('癖：弓兵は鳥で外す・ユピテルは雷を浴びる・ハヤブサは燃料切れで消える（種で決まる）', () => {
  const snap = snapshot(smallDef({ mars: 0, diana: 0, inf: 0 }), T);
  const A = { troops: { mars: 0, diana: 6, inf: 0 }, cap: 'jupiter' };
  const kinds = seed => {
    const b = createBattle(snap, seed, JSON.parse(JSON.stringify(A))), seen = [];
    spots(b, 'diana', HOME, 6).forEach(k => command(b, { c: 0, a: 'put', u: 'diana', k }));
    command(b, { c: 0, a: 'put', u: 'jupiter', k: spots(b, 'jupiter', HOME, 1)[0] });
    while (!isOver(b)) { step(b); for (const f of b.fx) seen.push(b.tick + f.t); }
    return seen;
  };
  const s1 = kinds(1), s2 = kinds(2);
  assert.ok(s1.some(x => x.endsWith('bird')), '鳥で外さない');
  assert.notEqual(s1.filter(x => x.endsWith('bird')).join(), s2.filter(x => x.endsWith('bird')).join(), '鳥のコマが種で変わらない');
  let bolts = 0;
  for (let s = 1; s <= 10; s++) if (kinds(s).some(x => x.endsWith('bolt_self'))) bolts++;
  assert.ok(bolts >= 1 && bolts <= 10, '雷が一度も落ちない');
  const h = createBattle(snap, 1, { troops: { mars: 0, diana: 0, inf: 0 }, cap: 'hayabusa' });
  command(h, { c: 0, a: 'put', u: 'hayabusa', k: K(3, 13) });
  let out = -1;
  while (!isOver(h) && out < 0) { step(h); if (h.fx.some(f => f.t === 'fuel_out')) out = h.tick; }
  assert.equal(out, UNIT.hayabusa.fuel);
  assert.equal(h.units.length, 0);
  assert.deepEqual(h.fallen.map(f => f.why), ['fuel']);
});

test('不正な指示は無視される（例外を出さず、正しい指示だけの結果と一致する）', () => {
  const snap = snapshot(smallDef(), T);
  const good = standardCmds(snap, 9);
  const junk = [
    null, 5, 'put', [], {},
    { c: 0, a: 'put', u: 'mars', k: K(5, 5) },             // 海に置くマルス兵
    { c: -1, a: 'put', u: 'mars', k: good[0].k },
    { c: 5000, a: 'put', u: 'mars', k: good[0].k },
    { c: '3', a: 'put', u: 'mars', k: good[0].k },
    { c: 2, a: 'put', u: '__proto__', k: good[0].k },
    { c: 2, a: 'put', u: 'constructor', k: good[0].k },
    { c: 2, a: 'put', u: 'neptune', k: K(5, 5) },          // 持っていない隊長
    { c: 2, a: 'put', u: 'mars', k: -3 },
    { c: 2, a: 'put', u: 'mars', k: 1.5 },
    { c: 2, a: 'put', u: 'mars', k: N * N },
    { c: 2, a: 'go', k: 'x' },
    { c: 2, a: 'nuke', k: 3 }
  ];
  // 手持ちを超える分：diana は6人しかいないのに、置き終えた後でさらに置こうとする
  const over = [];
  for (let i = 0; i < 5; i++) over.push({ c: 60 + i, a: 'put', u: 'diana', k: good[10 + (i % 6)].k });
  const mixed = [...junk.slice(0, 5), ...good, ...junk.slice(5), ...over];
  while (mixed.length < 1000) mixed.push({ c: 899, a: 'put', u: 'mars', k: -1 });
  assert.ok(mixed.indexOf(good[good.length - 1]) < 900);
  const a = run(snap, 9, army(), good);
  let b;
  assert.doesNotThrow(() => { b = run(snap, 9, army(), mixed); });
  assert.equal(state(b), state(a));
  // command を直接呼んでも、今のコマと違う指示は効かない
  const d = createBattle(snap, 9, army());
  for (const c of [5, -1, '0', 0.5, undefined]) command(d, { c, a: 'put', u: 'mars', k: good[0].k });
  assert.equal(d.units.filter(u => u.side === 'atk').length, 0);
  command(d, { c: 0, a: 'put', u: 'mars', k: good[0].k });
  assert.equal(d.units.filter(u => u.side === 'atk').length, 1);
  assert.doesNotThrow(() => run(snap, 9, army(), 'not an array'));
  assert.doesNotThrow(() => run(snap, 9, { troops: { mars: '__proto__', diana: -4, inf: 1e9 }, cap: '__proto__' }, good));
});

test('禁止された関数を使っていない', () => {
  const src = readFileSync(join(root, 'battle.js'), 'utf8');
  const m = src.match(/Math\.random|Date|performance|Math\.(sin|cos|tan|atan2|hypot|pow|exp|log|sqrt)/);
  assert.equal(m, null, '禁止された関数: ' + (m && m[0]));
});

test('UNIT と DEFS の数値はすべて整数（air の 0.5 を除く）', () => {
  for (const k of ['mars', 'diana', 'inf', 'jupiter', 'neptune', 'hayabusa']) {
    const u = UNIT[k];
    for (const f of ['hp', 'dmg', 'range', 'speed', 'cd']) assert.ok(Number.isInteger(u[f]) && u[f] > 0, k + '.' + f);
    assert.ok(['land', 'sea', 'air'].includes(u.move));
  }
  assert.ok(DEFS.tower.dmg > 0 && DEFS.tower.air === 0.5);
  assert.ok(!DEFS.wall.dmg);
});

test('最悪の規模でも速い：兵40体・設備40個・900コマで 300ms 未満', () => {
  const land = [];
  for (let k = 0; k < N * N; k++) if (isLand(T[k]) && !nb(k).some(j => T[j] === 'sea')) land.push(k);
  const kinds = ['tower', 'wall', 'house', 'wall', 'tower', 'hut', 'farm', 'wall'];
  const blds = [];
  for (let i = 0; i < 40; i++) blds.push({ t: kinds[i % kinds.length], k: land[(i * 7) % land.length] });
  const uniq = [...new Map(blds.map(o => [o.k, o])).values()];
  assert.equal(uniq.length, 40);
  const snap = snapshot({ blds: uniq, troops: { mars: 4, diana: 4, inf: 4 } }, T);
  const A = { troops: { mars: 15, diana: 12, inf: 12 }, cap: 'jupiter' };
  const b0 = createBattle(snap, 11, JSON.parse(JSON.stringify(A)));
  const cmds = [];
  const sp = spots(b0, 'mars', HOME, 200);
  ['mars', 'diana', 'inf'].forEach(u => { for (let i = 0; i < A.troops[u]; i++) cmds.push({ c: cmds.length % 20, a: 'put', u, k: sp[(cmds.length * 5) % sp.length] }); });
  cmds.push({ c: 0, a: 'put', u: 'jupiter', k: sp[0] });
  assert.equal(cmds.length, 40);
  const t0 = process.hrtime.bigint();
  const b = run(snap, 11, JSON.parse(JSON.stringify(A)), cmds);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('最悪規模の run:', ms.toFixed(1), 'ms, コマ', b.tick);
  assert.ok(ms < 300, ms + 'ms');
});

// ---- Task 11：偵察・時計・延長 ----
test('値：偵察300コマ・戦闘900コマ・延長300コマ', () => {
  assert.equal(SCOUT_TICKS, 300);
  assert.equal(BATTLE_TICKS, 900);
  assert.equal(EXT_TICKS, 300);
});

test('偵察中は誰も動かず、時計は止まっている', () => {
  const snap = snapshot(smallDef({ mars: 3, diana: 0, inf: 0 }), T);
  const b = createBattle(snap, 1, army());
  assert.equal(b.clock, BATTLE_TICKS);
  assert.equal(b.scout, SCOUT_TICKS);
  const before = JSON.stringify({ units: b.units, blds: b.blds });
  for (let i = 0; i < 100; i++) step(b);
  assert.equal(JSON.stringify({ units: b.units, blds: b.blds }), before);
  assert.equal(b.clock, BATTLE_TICKS);
  assert.equal(b.scout, SCOUT_TICKS - 100);
});

test('最初の put で時計が始まる', () => {
  const snap = snapshot(smallDef(), T);
  const b = createBattle(snap, 1, army());
  for (let i = 0; i < 50; i++) step(b);
  const k = spots(b, 'mars', HOUSE, 1)[0];
  command(b, { c: 50, a: 'put', u: 'mars', k });
  assert.equal(b.start, 50);
  assert.equal(b.scout, 0);
  step(b);
  assert.equal(b.clock, BATTLE_TICKS - 1);
  while (!isOver(b)) step(b);
  assert.ok(b.tick <= 50 + BATTLE_TICKS);
});

test('誰も置かなければ300コマ目から時計が始まり、守りも動き出す', () => {
  const snap = snapshot(smallDef(), T);
  const b = createBattle(snap, 1, army());
  for (let i = 0; i < SCOUT_TICKS; i++) step(b);
  assert.equal(b.start, SCOUT_TICKS);
  assert.equal(b.clock, BATTLE_TICKS);
  assert.equal(b.scout, 0);
  step(b);
  assert.equal(b.clock, BATTLE_TICKS - 1);
});

// 手持ちを1人残して時計切れまで戦う島（城壁で囲った家は壊しきれない）
function extSetup() {
  const snap = walledSnap();
  for (const o of snap.blds) o.hp = 100000;
  const A = { troops: { mars: 2, diana: 0, inf: 0 }, cap: null };
  const b0 = createBattle(snap, 4, JSON.parse(JSON.stringify(A)));
  const k = spots(b0, 'mars', INNER, 1)[0];
  return { snap, A, k, cmds: [{ c: 0, a: 'put', u: 'mars', k }] };
}

test('延長：時計0のコマの ext で300コマ延びる・summary に ext:1', () => {
  const { snap, A, k, cmds } = extSetup();
  const base = run(snap, 4, JSON.parse(JSON.stringify(A)), cmds);
  assert.equal(base.tick, BATTLE_TICKS);
  assert.equal(summary(base).ext, 0);
  // 画面側：時計0のコマで canExt
  const b = createBattle(snap, 4, JSON.parse(JSON.stringify(A)));
  command(b, cmds[0]);
  while (!isOver(b)) step(b);
  assert.equal(canExt(b), true);
  const ext = [...cmds, { c: BATTLE_TICKS, a: 'ext' }, { c: BATTLE_TICKS + 1, a: 'put', u: 'mars', k }];
  const r = run(snap, 4, JSON.parse(JSON.stringify(A)), ext);
  assert.equal(summary(r).ext, 1);
  assert.equal(r.left.mars, 0, '延長中に置けない');
  assert.ok(r.tick > BATTLE_TICKS && r.tick <= BATTLE_TICKS + EXT_TICKS);
  // 決定的
  assert.equal(state(run(snap, 4, JSON.parse(JSON.stringify(A)), ext)), state(r));
});

test('延長：違うコマ・2回目・手持ちなし・撤退後は効かない', () => {
  const { snap, A, k, cmds } = extSetup();
  for (const c of [BATTLE_TICKS - 1, BATTLE_TICKS + 1, 0]) {
    const r = run(snap, 4, JSON.parse(JSON.stringify(A)), [...cmds, { c, a: 'ext' }]);
    assert.equal(summary(r).ext, 0, 'c=' + c);
    assert.equal(r.tick, BATTLE_TICKS);
  }
  const twice = run(snap, 4, JSON.parse(JSON.stringify(A)), [...cmds, { c: BATTLE_TICKS, a: 'ext' }, { c: BATTLE_TICKS + EXT_TICKS, a: 'ext' }]);
  assert.equal(twice.tick, BATTLE_TICKS + EXT_TICKS, '2回目で延びた');
  // 手持ちが0（2人とも置いた）
  const both = [...cmds, { c: 1, a: 'put', u: 'mars', k }, { c: BATTLE_TICKS, a: 'ext' }];
  const r2 = run(snap, 4, JSON.parse(JSON.stringify(A)), both);
  assert.equal(summary(r2).ext, 0);
  // 撤退した後
  const q = run(snap, 4, JSON.parse(JSON.stringify(A)), [...cmds, { c: 10, a: 'quit' }, { c: 10, a: 'ext' }]);
  assert.equal(summary(q).ext, 0);
});

test('延長：偵察から始めた時は「時計0のコマ」が後ろにずれる', () => {
  const { snap, A, k } = extSetup();
  const cmds = [{ c: 120, a: 'put', u: 'mars', k }, { c: 120 + BATTLE_TICKS, a: 'ext' }];
  const r = run(snap, 4, JSON.parse(JSON.stringify(A)), cmds);
  assert.equal(summary(r).ext, 1);
  assert.equal(r.tick, 120 + BATTLE_TICKS + EXT_TICKS);
});

test('延長：全部壊した後は延長できない', () => {
  const snap = snapshot(smallDef({ mars: 0, diana: 0, inf: 0 }), T);
  const b = createBattle(snap, 1, army());
  for (const o of b.blds) if (o.t !== 'wall') { o.hp = 0; b.at[o.k] = -1; }
  b.start = 0; b.tick = BATTLE_TICKS;
  assert.equal(canExt(b), false);
});

test('最長の再現でも速い：兵40体・設備40個・偵察＋戦闘＋延長で 300ms 未満', () => {
  const land = [];
  for (let k = 0; k < N * N; k++) if (isLand(T[k]) && !nb(k).some(j => T[j] === 'sea')) land.push(k);
  const kinds = ['tower', 'wall', 'house', 'wall', 'tower', 'hut', 'farm', 'wall'];
  const blds = [];
  for (let i = 0; i < 40; i++) blds.push({ t: kinds[i % kinds.length], k: land[(i * 7) % land.length] });
  const uniq = [...new Map(blds.map(o => [o.k, o])).values()];
  assert.equal(uniq.length, 40);
  // 建物の hp を大きくして、時計切れ＋延長まで戦いが続くようにする（いちばん長くかかる形）
  const snap = snapshot({ blds: uniq, troops: { mars: 4, diana: 4, inf: 4 } }, T);
  for (const o of snap.blds) o.hp = 100000;
  const A = { troops: { mars: 15, diana: 12, inf: 13 }, cap: 'jupiter' };
  const b0 = createBattle(snap, 11, JSON.parse(JSON.stringify(A)));
  const sp = spots(b0, 'mars', HOME, 200);
  const cmds = [];
  // 偵察を目いっぱい使ってから（299コマ目）置き始め、1人を残して時計0で延長、残りを置く
  ['mars', 'diana', 'inf'].forEach(u => { for (let i = 0; i < A.troops[u] - (u === 'inf' ? 1 : 0); i++) cmds.push({ c: 299 + (cmds.length % 20), a: 'put', u, k: sp[(cmds.length * 5) % sp.length] }); });
  cmds.push({ c: 299, a: 'put', u: 'jupiter', k: sp[0] });
  cmds.push({ c: 299 + BATTLE_TICKS, a: 'ext' }, { c: 300 + BATTLE_TICKS, a: 'put', u: 'inf', k: sp[1] });
  const t0 = process.hrtime.bigint();
  const b = run(snap, 11, JSON.parse(JSON.stringify(A)), cmds);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  console.log('最長の再現の run:', ms.toFixed(1), 'ms, コマ', b.tick, 'ext', summary(b).ext, '兵の最大', 40);
  assert.equal(summary(b).ext, 1);
  assert.equal(b.tick, SCOUT_TICKS - 1 + BATTLE_TICKS + EXT_TICKS); // 1499 コマ＝最長
  assert.ok(ms < 300, ms + 'ms');
});

test('画面式の進め方（コマごとに command→時計0で canExt→ext→step）と run の再現が一致する', () => {
  const { snap, A, k } = extSetup();
  const plan = { 50: { a: 'put', u: 'mars', k } }; // 偵察中の put
  const sent = [];
  const b = createBattle(snap, 4, JSON.parse(JSON.stringify(A)));
  let extTick = -1;
  for (;;) {
    const p = plan[b.tick];
    if (p) { const c = { c: b.tick, ...p }; sent.push(c); command(b, c); }
    if (b.tick === extTick + 1 && extTick >= 0) { const c = { c: b.tick, a: 'put', u: 'mars', k }; sent.push(c); command(b, c); } // 延長中の put
    if (isOver(b)) {
      if (!canExt(b)) break;
      const c = { c: b.tick, a: 'ext' }; sent.push(c); command(b, c); extTick = b.tick;
      continue;
    }
    step(b);
  }
  assert.equal(summary(b).ext, 1);
  assert.ok(sent.some(c => c.a === 'put' && c.c < SCOUT_TICKS), '偵察中の put がない');
  assert.ok(sent.some(c => c.a === 'put' && c.c > extTick), '延長中の put がない');
  assert.equal(b.left.mars, 0);
  const r = run(snap, 4, JSON.parse(JSON.stringify(A)), sent);
  assert.equal(r.tick, b.tick);
  assert.equal(JSON.stringify(r.units), JSON.stringify(b.units));
  assert.equal(JSON.stringify(r.blds), JSON.stringify(b.blds));
  assert.deepEqual(summary(r), summary(b));
});

// ---- 固定の島（全員同じ形）での戦闘 ----
test('固定の島：岸に兵を置け、守備兵が出て、普通の攻めが最後まで走って建物が壊れる', () => {
  const F = genIsland(1), at = (c, r) => (HOME / N - 6 + r | 0) * N + HOME % N - 6 + c; // 絵の格子の列・行 → k
  const def = { blds: [{ t: 'hut', k: HOME }, { t: 'house', k: at(7, 7) }, { t: 'tower', k: at(9, 6) }, { t: 'wall', k: at(4, 8) }, { t: 'farm', k: at(8, 11) }], troops: { mars: 6, diana: 2, inf: 2 } };
  for (const o of def.blds) assert.equal(F[o.k], 'grass', o.t);
  const snap = snapshot(def, F), b0 = createBattle(snap, 3, army());
  const where = u => { let n = 0; for (let k = 0; k < N * N; k++) if (canDeploy(b0, u, k)) n++; return n; };
  assert.ok(where('mars') >= 20, '陸の兵を置ける岸 ' + where('mars'));
  assert.ok(where('neptune') >= 20, '海の隊長を置ける海 ' + where('neptune'));
  assert.equal(where('hayabusa'), F.filter(isLand).length, '空の隊長は陸ならどこでも');
  assert.equal(b0.units.filter(u => u.side === 'def').length, 10, '守備兵が全員出る');
  const cmds = [];
  spots(b0, 'mars', HOME, 10).forEach((k, i) => cmds.push({ c: i, a: 'put', u: 'mars', k }));
  spots(b0, 'diana', HOME, 6).forEach((k, i) => cmds.push({ c: 20 + i, a: 'put', u: 'diana', k }));
  spots(b0, 'inf', HOME, 6).forEach((k, i) => cmds.push({ c: 30 + i, a: 'put', u: 'inf', k }));
  cmds.push({ c: 40, a: 'put', u: 'jupiter', k: spots(b0, 'jupiter', HOME, 1)[0] });
  assert.equal(cmds.length, 23);
  const b = run(snap, 3, army(), cmds), s = summary(b);
  assert.ok(isOver(b));
  assert.ok(s.pct > 0, '何も壊れない ' + s.pct);
  assert.equal(JSON.stringify(summary(run(snap, 3, army(), cmds))), JSON.stringify(s), '毎回同じ');
});
