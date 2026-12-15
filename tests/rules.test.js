// 兵・隊長・初回ガチャ・古い保存データの変換の検証
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAT, rates, newState, migrate, firstGacha, settle, rng, army, TROOPS, CAPTAINS, STARTER_TROOPS, BD, defense, power } from '../rules.js';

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
  st.troops.diana = 2; st.captain = 'jupiter'; st.owned = ['jupiter']; st.g0 = 1;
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
  settle(st, [], 24 * 60000, () => 0.99); // 段階1で育成時間が 12分/12分/8分 になったので、2分でなく24分で確かめる
  assert.equal(st.troops.diana, 2);
  assert.equal(st.troops.inf, 3);
  assert.equal(st.troops.mars, 0);
  // 素材が表の費用どおり減る（食料は村人の食事分も減るので、鉄と木で確かめる）
  assert.equal(st.r.i, 40 - 2 * TROOPS.diana.cost.i);
  assert.equal(st.r.w, 20 - 2 * TROOPS.diana.cost.w);
  const eaten = 2 * EAT * 24;
  assert.ok(Math.abs(st.r.f - (50 - 2 * TROOPS.diana.cost.f - 3 * TROOPS.inf.cost.f - eaten)) < 1e-6);
});

test('素材が足りなければ育たない', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'mars' });
  st.r = { w: 0, s: 0, f: 0, i: 100 };
  st.last = 0;
  settle(st, [], 24 * 60000, () => 0.99); // 育成時間が延びたので24分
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

// 旧目標「兵を育てよう」（兵3人以上）は段階1で「兵舎を建てよう」（所有）に置き換えた。新しい条件は stage1.test.js で確かめる

test('rates の兵の増える速さは兵の種類ごとの毎分の人数', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'barracks', k: 1, train: 'inf' }, { t: 'barracks', k: 2, train: 'mars' });
  st.v = ['a', 'b'];
  assert.equal(rates(st).army, 1 / TROOPS.inf.mins + 1 / TROOPS.mars.mins); // 段階1で 1/8 + 1/12
});

// ---- Task 11：エネルギー・フルメン・保護の段階・総合力 ----
import { ecap, total, shieldMin, ENERGY, defense as def2, RES, count } from '../rules.js';

test('migrate 古い島はエネルギー30から', () => {
  const st = oldState();
  delete st.r.e;
  assert.equal(migrate(st).r.e, 30); // 段階1：初期エネルギー20→30
  st.r.e = 7;
  assert.equal(migrate(st).r.e, 7, '持っている分を上書きしない');
});

test('新しい島もエネルギー30から、表示名は「エネルギー」', () => {
  assert.equal(newState(1, 'x').r.e, 30);
  assert.equal(RES.e, 'エネルギー');
});

test('フルメンの定義：費用と説明', () => {
  assert.equal(BD.fulmen.n, 'フルメン');
  assert.equal(BD.fulmen.d, '戦いに使うエネルギーを作る');
  assert.deepEqual(BD.fulmen.cost, { w: 20, s: 20, i: 5 });
  assert.equal(BD.fulmen.hide, undefined);
});

test('フルメン1棟あたり毎分エネルギー0.1（rates と settle）', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'fulmen', k: 1 }, { t: 'fulmen', k: 2 });
  assert.ok(Math.abs(rates(st).e - 0.2) < 1e-9); // 段階1：1→0.1/分
  assert.equal(rates(newState(1, 'y')).e, 0);
  st.r.f = 50; st.r.e = 0; st.last = 0;
  settle(st, [], 100 * 60000, () => 0.99);
  assert.ok(Math.abs(st.r.e - 20) < 1e-6, String(st.r.e));
});

test('エネルギーの上限は 60＋フルメン1棟ごとに40', () => {
  const st = newState(1, 'x');
  assert.equal(ecap(st), 60);
  st.blds.push({ t: 'fulmen', k: 1 });
  assert.equal(ecap(st), 100);
  st.r.e = 99; st.r.f = 500; st.last = 0; // 段階1でフルメンが遅くなったので 99 から
  settle(st, [], 30 * 60000, () => 0.99);
  assert.equal(st.r.e, 100);
  // 素材の上限（cap=50）では切られない
  assert.ok(st.r.e > 50);
});

test('費用の数：戦闘10・延長10（段階1で延長15→10）', () => {
  assert.deepEqual(ENERGY, { battle: 10, ext: 10 });
});

test('攻められた側の保護：30未満なし・30〜49は2時間・50以上は6時間（段階1で1時間→2時間・3時間→6時間）', () => {
  assert.equal(shieldMin(0), 0);
  assert.equal(shieldMin(29), 0);
  assert.equal(shieldMin(30), 120);
  assert.equal(shieldMin(49), 120);
  assert.equal(shieldMin(50), 360);
  assert.equal(shieldMin(100), 360);
});

test('総合力：建物ごとにレベル×10、島民5、兵2、防衛値、隊長30', () => {
  const st = newState(1, 'x');
  st.blds.push({ t: 'house', k: 1 }, { t: 'tower', k: 2 });
  st.v = ['a', 'b', 'c'];
  st.troops = { mars: 2, diana: 1, inf: 1 };
  const d = def2(st);
  assert.equal(total(st), 3 * 10 + 3 * 5 + 4 * 2 + d);
  st.captain = 'jupiter';
  assert.equal(total(st), 3 * 10 + 3 * 5 + 4 * 2 + d + 30);
  st.blds[1].lv = 3;
  assert.equal(total(st), 5 * 10 + 3 * 5 + 4 * 2 + d + 30);
  assert.equal(count(st, 'tower'), 1);
});

test('城壁は総合力に数えない（Ruling 15）', () => {
  const st = newState(1, 'x');
  const before = total(st);
  for (let i = 0; i < 10; i++) st.blds.push({ t: 'wall', k: 100 + i });
  assert.equal(total(st), before);
});
