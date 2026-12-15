// 段階1（序盤7日間の数値・目標）：初期値・数値表・目標と報酬・既存プレイヤーの移行
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../rules.js';
import { newState, checkGoals, migrate, GOALS, BD, TROOPS, ENERGY, COIN_MAX, cap, count, rates, settle } from '../rules.js';

const clone = o => JSON.parse(JSON.stringify(o));
const SUM = o => Object.values(o).reduce((a, b) => a + b, 0);

test('初期値：木10・石0・食料20・エネルギー30・アウルム0', () => {
  const st = newState(1, 'x');
  assert.deepEqual(st.r, { w: 10, s: 0, f: 20, i: 0, e: 30 });
  assert.equal(st.c, 0);
  assert.equal(G.E0, 30);
});

test('数値表：費用と毎分の量', () => {
  assert.deepEqual(BD.lumber.cost, { w: 10 });
  assert.deepEqual(BD.quarry.cost, { w: 10 });
  assert.deepEqual([BD.lumber.rate, BD.quarry.rate, BD.farm.rate, BD.fisher.rate, BD.mine.rate], [2, 1.5, 4, 5, 0.5]);
  assert.equal(G.EAT, 0.2);
  assert.equal(BD.fulmen.energy, 0.1);
  assert.deepEqual(ENERGY, { battle: 10, ext: 10 });
});

test('据え置き：開拓費・素材上限・留守時間・他の建物費', () => {
  assert.deepEqual(G.LV.map(l => l.c), [undefined, { w: 30, s: 20, f: 10 }, { w: 80, s: 60, f: 40 }, { w: 150, s: 120, f: 80, i: 15 }]);
  assert.equal(cap(newState(1, 'x')), 50);
  assert.equal(G.OFFLINE_MAX, 480);
  assert.deepEqual(BD.house.cost, { w: 10, s: 4 });
  assert.deepEqual(BD.farm.cost, { w: 6 });
  assert.deepEqual(BD.mine.cost, { w: 20, s: 15 });
  assert.deepEqual(BD.barracks.cost, { w: 25, s: 20, i: 5 });
});

test('鉱山・兵舎は内部 lv:1（画面のLv2）から', () => {
  assert.equal(BD.mine.lv, 1); assert.equal(BD.barracks.lv, 1);
});

test('保護時間：新規480分・壊された30%以上120分・50%以上360分', () => {
  assert.equal(G.NEW_SHIELD_MIN, 480);
  assert.deepEqual([0, 29, 30, 49, 50, 100].map(G.shieldMin), [0, 0, 120, 120, 360, 360]);
});

test('兵の育成時間：レギオナリウス12・サギッタリウス12・ペデス8分', () => {
  assert.deepEqual([TROOPS.mars.mins, TROOPS.diana.mins, TROOPS.inf.mins], [12, 12, 8]);
});

test('兵舎1棟は12分で1人育つ（レギオナリウス）', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'mars' });
  st.r = { w: 0, s: 0, f: 50, i: 10, e: 0 }; st.last = 0;
  settle(st, [], 11 * 60000, () => 0.99); assert.equal(st.troops.mars, 0);
  st.last = 0; settle(st, [], 12 * 60000, () => 0.99); assert.equal(st.troops.mars, 1);
});

test('目標は10個で、報酬は目標ごとに違い、アウルムは5・8・10だけ', () => {
  assert.equal(GOALS.length, 10);
  const coin = GOALS.map((g, i) => g[2].c ? i + 1 : 0).filter(Boolean);
  assert.deepEqual(coin, [5, 8, 10]);
  for (const g of GOALS) assert.equal(typeof g[0], 'string');
  assert.equal(new Set(GOALS.map(g => JSON.stringify(g[2]))).size, 10);
  assert.deepEqual(GOALS.map(g => g[2]), [
    { w: 10, s: 4 }, { w: 6, f: 10 }, { w: 10 }, { w: 10, s: 5, f: 10 }, { w: 20, s: 15, c: 100 },
    { w: 25, s: 20, i: 5 }, { w: 20, s: 20, i: 5 }, { w: 10, s: 4, c: 100 }, { w: 20, s: 10, f: 10 }, { c: 100, f: 20 }
  ]);
});

test('目標の条件は所有で判定（初期の小屋は家に数えない・兵の在庫は条件にしない）', () => {
  const st = newState(1, 'x');
  const ok = i => GOALS[i - 1][1](st);
  assert.equal(ok(2), false); st.blds.push({ t: 'house', k: 1 }); assert.equal(ok(2), true);
  assert.equal(ok(1), false); st.blds.push({ t: 'farm', k: 2 }); assert.equal(ok(1), true);
  assert.equal(ok(3), false); st.blds.push({ t: 'lumber', k: 3 }); assert.equal(ok(3), true);
  assert.equal(ok(4), false); st.blds.push({ t: 'quarry', k: 4 }); assert.equal(ok(4), true);
  assert.equal(ok(5), false); st.lv = 1; assert.equal(ok(5), true);
  assert.equal(ok(6), false); st.blds.push({ t: 'mine', k: 5 }); assert.equal(ok(6), true);
  assert.equal(ok(7), false); st.blds.push({ t: 'barracks', k: 6 }); assert.equal(ok(7), true); assert.equal(G.army(st), 0);
  assert.equal(ok(8), false); st.blds.push({ t: 'fulmen', k: 7 }); assert.equal(ok(8), true);
  assert.equal(ok(9), false); st.blds.push({ t: 'store', k: 8 }); assert.equal(ok(9), true);
  assert.equal(ok(10), false); st.lv = 2; assert.equal(ok(10), true);
});

test('目標3は木こり小屋と（畑か漁師小屋）の両方が要る', () => {
  const st = newState(1, 'x'), ok = () => GOALS[2][1](st);
  st.blds.push({ t: 'lumber', k: 1 }); assert.equal(ok(), false);
  st.blds.push({ t: 'fisher', k: 2 }); assert.equal(ok(), true);
});

test('報酬：素材は上限まで、アウルムは st.c に COIN_MAX まで', () => {
  const st = newState(1, 'x'); st.g = 4; st.lv = 1; st.r.w = 45; st.r.s = 40; st.c = COIN_MAX - 30;
  assert.equal(checkGoals(st), 1);
  assert.equal(st.g, 5);
  assert.equal(st.r.w, 50); assert.equal(st.r.s, 50);
  assert.equal(st.c, COIN_MAX);
});

// 木・石の入手は採取なしの報酬だけ（村人の時間経過もなし）で、目標1〜4まで進めるか
function play(order) {
  const st = newState(1, 'x');
  for (const t of order) {
    const d = BD[t];
    assert.ok(G.can(st, d.cost), t + ' の費用が足りない w=' + st.r.w + ' s=' + st.r.s);
    G.pay(st, d.cost); st.blds.push({ t, k: st.blds.length + 10 }); checkGoals(st);
  }
  return st;
}
test('採取なしで目標1〜4：木こり小屋から（通常順）', () => {
  assert.equal(play(['lumber', 'house', 'farm', 'quarry']).g, 4);
});
test('採取なしで目標1〜4：畑から（畑先行）', () => {
  assert.equal(play(['farm', 'house', 'lumber', 'quarry']).g, 4);
});
test('1回の checkGoals で条件が揃っていれば続けて達成し、順に報酬が入る', () => {
  const st = newState(1, 'x'); st.r = { w: 0, s: 0, f: 0, i: 0, e: 30 };
  st.blds.push({ t: 'house', k: 1 }, { t: 'farm', k: 2 });
  assert.equal(checkGoals(st), 2);
  assert.deepEqual([st.r.w, st.r.s, st.r.f], [10 + 6, 4, 10]);
});

// ---- 既存プレイヤーの移行 ----
const old = g => { const st = newState(1, 'old'); delete st.mig; st.g = g; return st; };
test('移行：新規の島は印つきで作られ、移行しても変わらない', () => {
  const st = newState(1, 'x'); assert.equal(st.mig, 1);
  const before = JSON.stringify(st); assert.equal(JSON.stringify(migrate(st)), before);
});
test('移行：st.g は維持し、5・8・10を通過済みならアウルム100ずつ補填（素材は配らない）', () => {
  for (const [g, coin] of [[0, 0], [4, 0], [5, 100], [7, 100], [8, 200], [9, 200], [10, 300]]) {
    const st = old(g), r = clone(st.r); migrate(st);
    assert.equal(st.g, g, 'g=' + g); assert.equal(st.c, coin, 'g=' + g); assert.deepEqual(st.r, r);
    assert.equal(st.mig, 1);
  }
});
test('移行：2回目以降は付与しない（二重付与なし）', () => {
  const st = old(10); migrate(st); migrate(st); migrate(clone(st));
  assert.equal(st.c, 300);
  assert.equal(JSON.stringify(migrate(clone(st))), JSON.stringify(st));
});
test('移行：持っているアウルムに足し、COIN_MAX を超えない', () => {
  const st = old(10); st.c = 50; migrate(st); assert.equal(st.c, 350);
  const b = old(10); b.c = COIN_MAX - 10; migrate(b); assert.equal(b.c, COIN_MAX);
});
test('移行：移行後に目標5へ進んでも補填と二重にならない（g が5未満だった人は通常報酬のみ）', () => {
  const st = old(4); migrate(st); st.lv = 1; checkGoals(st);
  assert.equal(st.g, 5); assert.equal(st.c, 100);
  migrate(st); assert.equal(st.c, 100);
});
