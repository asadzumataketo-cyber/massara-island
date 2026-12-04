// 兵・隊長・初回ガチャ・古い保存データの変換の検証
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rates, newState, migrate, firstGacha, settle, rng, army, TROOPS, CAPTAINS, STARTER_TROOPS, BD, defense, power, GOALS } from '../rules.js';

const clone = o => JSON.parse(JSON.stringify(o));
// 古い形（army 数値、兵舎に train なし）の保存データ
const oldState = () => {
  const st = newState(1, 'old');
  delete st.troops; delete st.captain; delete st.capRest; delete st.g0;
  st.army = 7;
  st.blds.push({ t: 'barracks', k: 5 });
  return st;
};

test('migrate 古い兵はマルス兵になる', () => {
  const st = migrate(oldState());
  assert.equal(st.troops.mars, 7);
  assert.equal(st.troops.diana, 0);
  assert.equal(st.troops.inf, 0);
  assert.equal('army' in st, false);
  assert.equal(st.blds.find(b => b.t === 'barracks').train, 'mars');
  assert.equal(st.captain, null);
  assert.equal(st.capRest, 0);
  assert.equal(st.g0, 0);
});

test('migrate は2回かけても同じ', () => {
  const a = oldState();
  assert.equal(JSON.stringify(migrate(clone(a))), JSON.stringify(migrate(migrate(clone(a)))));
});

test('migrate は新しい形のデータを壊さない', () => {
  const st = newState(1, 'new');
  st.troops.diana = 2; st.captain = 'jupiter'; st.g0 = 1;
  const before = JSON.stringify(st);
  assert.equal(JSON.stringify(migrate(st)), before);
});

test('newState は新しい形で作られる', () => {
  const st = newState(1, 'x');
  assert.deepEqual(st.troops, { mars: 0, diana: 0, inf: 0 });
  assert.equal(st.captain, null);
  assert.equal(st.capRest, 0);
  assert.equal(st.g0, 0);
  assert.equal('army' in st, false);
  assert.equal(army(st), 0);
});

test('兵舎の育て分け', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'diana' }, { t: 'barracks', k: 2, train: 'inf' });
  st.v = ['a', 'b']; // 村人2人＝兵舎2軒がちょうど働く
  st.r = { w: 20, s: 0, f: 50, i: 40 }; // 上限50以内
  st.last = 0;
  settle(st, [], 2 * 60000, () => 0.99);
  assert.equal(st.troops.diana, 2);
  assert.equal(st.troops.inf, 4);
  assert.equal(st.troops.mars, 0);
  // 素材が表の費用どおり減る（食料は村人の食事分も減るので、鉄と木で確かめる）
  assert.equal(st.r.i, 40 - 2 * TROOPS.diana.cost.i);
  assert.equal(st.r.w, 20 - 2 * TROOPS.diana.cost.w);
  const eaten = 2 * 0.4 * 2;
  assert.ok(Math.abs(st.r.f - (50 - 2 * TROOPS.diana.cost.f - 4 * TROOPS.inf.cost.f - eaten)) < 1e-6);
});

test('素材が足りなければ育たない', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'mars' });
  st.r = { w: 0, s: 0, f: 0, i: 100 };
  st.last = 0;
  settle(st, [], 2 * 60000, () => 0.99);
  assert.equal(army(st), 0);
});

test('初回ガチャ', () => {
  const st = newState(1, 'x');
  const { captain } = firstGacha(st, rng(1));
  assert.ok(Object.keys(CAPTAINS).includes(captain));
  assert.equal(st.captain, captain);
  assert.equal(st.troops.mars, STARTER_TROOPS.mars);
  assert.equal(st.g0, 1);
  assert.throws(() => firstGacha(st, rng(2)), { message: '初回ガチャは引き済みです' });
});

test('初回ガチャの偏りがない', () => {
  const n = {};
  for (let s = 1; s <= 3000; s++) { const st = newState(1, 'x'); const { captain } = firstGacha(st, rng(s)); n[captain] = (n[captain] || 0) + 1; }
  assert.equal(Object.keys(n).length, 3);
  for (const k of Object.keys(CAPTAINS)) assert.ok(n[k] >= 900 && n[k] <= 1100, k + '=' + n[k]);
});

test('army は兵の合計、defense と power がそれを使う', () => {
  const st = newState(1, 'x');
  st.troops = { mars: 2, diana: 3, inf: 5 };
  assert.equal(army(st), 10);
  assert.equal(defense(st), Math.floor(10 * 1.5) + Math.floor(st.v.length * .3));
  assert.equal(power(st), 10 * 2 + st.v.length + st.blds.length);
});

test('ユノの城壁は開拓レベル0から建てられる', () => {
  assert.deepEqual(BD.wall.cost, { s: 6 });
  assert.equal(BD.wall.wall, 1);
  assert.equal(BD.wall.lv, undefined);
});

test('目標「兵を育てよう」は兵の合計3以上でクリア', () => {
  const g = GOALS.find(x => x[0].includes('兵を育てよう'))[1];
  const st = newState(1, 'x');
  assert.equal(g(st), false);
  st.troops.diana = 3;
  assert.equal(g(st), true);
});

test('rates の兵の増える速さは兵の種類ごとの毎分の人数', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'inf' }, { t: 'barracks', k: 2, train: 'mars' });
  st.v = ['a', 'b'];
  assert.equal(rates(st).army, 2 + 1);
});
