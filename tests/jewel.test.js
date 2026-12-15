// ジュエル（有償通貨 st.j）：支払い方法・購入の台帳・返金・移行
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../rules.js';
import { newState, migrate, JEWEL_COST, GACHA_COST, JEWEL_MAX, PRODUCTS } from '../rules.js';
import { validReward } from '../supabase/functions/island/promo.js';

const clone = o => JSON.parse(JSON.stringify(o));
const seq = (...v) => { let i = 0; return () => { if (i >= v.length) throw new Error('乱数が足りない'); return v[i++]; }; };
const counter = () => { const f = () => { f.n++; return .5; }; f.n = 0; return f; };
const ready = (o = {}) => { const st = newState(1, 'x'); G.firstGacha(st, () => 0); st.c = 1000; st.j = 100; Object.assign(st, o); return st; };
const CAP = .05, TRP = .2, MAT = .5, ENG = .9;
const buy = (txId, productId = 'jewel_300') => ({ txId, productId, jewels: PRODUCTS[productId] });

// ---- 定数と初期値 ----
test('定数：JEWEL_COST は30、JEWEL_MAX は9999999、アウルムの費用は100のまま', () => {
  assert.equal(JEWEL_COST, 30); assert.equal(JEWEL_MAX, 9999999); assert.equal(GACHA_COST, 100);
});
test('商品表：3つあり、値はジュエル数の数だけ。価格は持たない', () => {
  assert.deepEqual(PRODUCTS, { jewel_60: 60, jewel_300: 300, jewel_980: 980 });
});
test('新しい島：j は0、負債は0', () => {
  const st = newState(1, 'x'); assert.equal(st.j, 0); assert.equal(st.jDebt, 0);
});
test('migrate：j・jDebt・処理済み記録を補い、何度かけても同じ。既にある j は壊さない', () => {
  const st = newState(1, 'x'); delete st.j; delete st.jDebt; delete st.tx; delete st.rf;
  migrate(st); assert.equal(st.j, 0); assert.equal(st.jDebt, 0); assert.deepEqual(st.tx, []); assert.deepEqual(st.rf, []);
  const a = clone(st); migrate(st); migrate(st); assert.deepEqual(st, a);
  st.j = 77; st.jDebt = 5; migrate(st); assert.equal(st.j, 77); assert.equal(st.jDebt, 5);
});

// ---- ジュエルでの召喚 ----
test('ジュエル召喚：ジュエルだけ30減り、アウルムは減らない', () => {
  const st = ready(); G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j' });
  assert.equal(st.j, 100 - JEWEL_COST); assert.equal(st.c, 1000);
});
test('アウルム召喚：pay を省いても pay:c でも、アウルムだけ減る（ジュエルは減らない）', () => {
  const a = ready(); G.gachaPull(a, seq(MAT, 0), 1);
  const b = ready(); G.gachaPull(b, seq(MAT, 0), 1, { pay: 'c' });
  assert.equal(a.c, 900); assert.equal(a.j, 100); assert.equal(b.c, 900); assert.equal(b.j, 100);
});
test('アウルムが十分あっても、ジュエル指定ならジュエルが足りなければ失敗（アウルムで代用しない）', () => {
  const st = ready({ j: 29, c: 99999 }); const before = clone(st);
  assert.throws(() => G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j' }), /ジュエルが足りません/);
  assert.deepEqual(st, before);
});
test('残高不足：乱数も天井も触らない（ジュエル・アウルム両方）', () => {
  for (const [pay, o] of [['j', { j: 0 }], ['c', { c: 99 }]]) {
    const st = ready({ ...o, pity: 4 }), r = counter(); const before = clone(st);
    assert.throws(() => G.gachaPull(st, r, 1, { pay }));
    assert.equal(r.n, 0); assert.equal(st.pity, 4); assert.deepEqual(st, before);
  }
});
test('支払い方法が c/j 以外なら失敗し、何も変えない', () => {
  const st = ready(), r = counter(), before = clone(st);
  assert.throws(() => G.gachaPull(st, r, 1, { pay: 'x' }), /支払い方法/);
  assert.equal(r.n, 0); assert.deepEqual(st, before);
});
test('確率はジュエルもアウルムも同じ：境目の乱数で同じ結果になる', () => {
  const rolls = [[.0999, 0, 'captain'], [.1, 0, 'troop'], [.3999, 0, 'troop'], [.4, 0, 'res'], [.7999, 0, 'res'], [.8, 0, 'energy'], [.9999, 0, 'energy']];
  for (const [roll, sub, type] of rolls) {
    const a = ready(), b = ready();
    const ra = G.gachaPull(a, seq(roll, sub), 1, { pay: 'c' }), rb = G.gachaPull(b, seq(roll, sub), 1, { pay: 'j' });
    assert.equal(ra.type, type); assert.equal(rb.type, type); assert.equal(rb.key, ra.key);
  }
});
test('天井はアウルムとジュエルで共通：ジュエル8回＋アウルム1回で9回外れ、次は確定', () => {
  const st = ready({ j: 1000 }); st.owned = ['jupiter'];
  for (let i = 0; i < 9; i++) G.gachaPull(st, seq(MAT, 0), 1, { pay: i % 2 ? 'c' : 'j' });
  assert.equal(st.pity, 9); assert.equal(G.pullsToPity(st), 1);
  const r = G.gachaPull(st, seq(.99, 0), 1, { pay: 'j' });
  assert.equal(r.type, 'captain'); assert.equal(st.pity, 0);
});
test('上限置換もジュエル召喚で同じ：素材が入りきらなければペデス1人、ジュエルは減る', () => {
  const st = ready(); st.r.w = G.cap(st);
  const r = G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j' });
  assert.equal(r.replaced, true); assert.equal(st.j, 70);
});
test('二重消費防止：同じ rid の再送でジュエルは1回分しか減らない', () => {
  const st = ready(); const r1 = G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j', rid: 'a' });
  const r2 = G.gachaPull(st, () => { throw new Error('使われない'); }, 2, { pay: 'j', rid: 'a' });
  assert.equal(st.j, 70); assert.equal(r2.dup, true); assert.equal(r2.type, r1.type);
});
test('ログに支払い方法が出る', () => {
  const a = ready(), b = ready();
  G.gachaPull(a, seq(MAT, 0), 1, { pay: 'j' }); G.gachaPull(b, seq(MAT, 0), 1, { pay: 'c' });
  assert.match(a.log.at(-1).m, /ジュエル30/); assert.match(b.log.at(-1).m, /アウルム100/);
  assert.match(a.log.at(-1).m, /召喚/);
});
test('結果に pay と cost が入る', () => {
  const st = ready(); const r = G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j' });
  assert.equal(r.pay, 'j'); assert.equal(r.cost, 30);
});

// ---- 無料の経路でジュエルは増えない ----
test('日次ボーナス・目標・召喚の排出では j が増えない', () => {
  const st = ready({ j: 5 });
  G.claimDaily(st, 'v', Date.UTC(2026, 0, 1)); G.claimDaily(st, 'b', Date.UTC(2026, 0, 1));
  for (let i = 0; i < 10; i++) G.gachaPull(st, seq([CAP, TRP, MAT, ENG][i % 4], 0), 1, { pay: 'c' });
  st.blds.push(...['lumber', 'farm', 'house', 'quarry', 'mine', 'barracks', 'fulmen', 'store'].map((t, i) => ({ t, k: 100 + i })));
  st.lv = 2; st.c = 0; G.checkGoals(st);
  assert.ok(st.g >= 10); assert.equal(st.j, 5);
});
test('プロモコードの報酬に j は指定できない', () => {
  assert.equal(validReward({ j: 10 }), false); assert.equal(validReward({ c: 10, j: 1 }), false);
});

// ---- 購入の台帳 ----
test('creditPurchase：購入ぶんのジュエルが入り、ログに出る', () => {
  const st = ready({ j: 0 }); const r = G.creditPurchase(st, buy('t1'));
  assert.equal(st.j, 300); assert.equal(r.credited, 300); assert.equal(r.dup, false); assert.match(st.log.at(-1).m, /300/);
});
test('creditPurchase：同じ txId は二度付与しない', () => {
  const st = ready({ j: 0 }); G.creditPurchase(st, buy('t1'));
  const r = G.creditPurchase(st, buy('t1')); assert.equal(st.j, 300); assert.equal(r.dup, true); assert.equal(r.credited, 0);
});
test('creditPurchase：商品表にない商品・ジュエル数の食い違い・txId なしは失敗して何も変えない', () => {
  const st = ready({ j: 0 }), before = clone(st);
  assert.throws(() => G.creditPurchase(st, { txId: 't', productId: 'nope', jewels: 5 }));
  assert.throws(() => G.creditPurchase(st, { txId: 't', productId: 'jewel_60', jewels: 999 }));
  assert.throws(() => G.creditPurchase(st, { txId: '', productId: 'jewel_60', jewels: 60 }));
  assert.deepEqual(st, before);
});
test('creditPurchase：処理済み txId は直近50件だけ持つ（古いものは DB の一意制約に任せる）', () => {
  const st = ready({ j: 0 }); for (let i = 0; i < 60; i++) G.creditPurchase(st, buy('t' + i, 'jewel_60'));
  assert.equal(st.tx.length, 50); assert.equal(st.tx[0], 't10'); assert.equal(st.tx.at(-1), 't59');
});
test('creditPurchase：上限 JEWEL_MAX で止まる', () => {
  const st = ready({ j: JEWEL_MAX - 10 }); G.creditPurchase(st, buy('t1')); assert.equal(st.j, JEWEL_MAX);
});

// ---- 返金 ----
test('refundPurchase：残高が足りれば付与ぶんを取り戻す', () => {
  const st = ready({ j: 0 }); G.creditPurchase(st, buy('t1'));
  const r = G.refundPurchase(st, buy('t1')); assert.equal(st.j, 0); assert.equal(st.jDebt, 0); assert.equal(r.shortfall, 0);
});
test('refundPurchase：使った後で足りなければ0にして、不足分を jDebt に記録', () => {
  const st = ready({ j: 0 }); G.creditPurchase(st, buy('t1', 'jewel_60'));
  G.gachaPull(st, seq(MAT, 0), 1, { pay: 'j' }); // 60→30
  const r = G.refundPurchase(st, buy('t1', 'jewel_60'));
  assert.equal(st.j, 0); assert.equal(st.jDebt, 30); assert.equal(r.shortfall, 30);
});
test('次の付与で不足分が相殺される（負債が残る間は残高に出ない）', () => {
  const st = ready({ j: 0, jDebt: 30 });
  const r = G.creditPurchase(st, buy('t2', 'jewel_60'));
  assert.equal(st.jDebt, 0); assert.equal(st.j, 30); assert.equal(r.credited, 30);
  const st2 = ready({ j: 0, jDebt: 100 }); G.creditPurchase(st2, buy('t3', 'jewel_60'));
  assert.equal(st2.j, 0); assert.equal(st2.jDebt, 40);
});
test('refundPurchase：同じ txId の返金通知が二度来ても二重に取り戻さない', () => {
  const st = ready({ j: 500 }); const a = G.refundPurchase(st, buy('t1', 'jewel_60'));
  const b = G.refundPurchase(st, buy('t1', 'jewel_60'));
  assert.equal(st.j, 440); assert.equal(a.dup, false); assert.equal(b.dup, true);
});
test('返金後でも同じ txId は再付与されない（返金済み＝処理済み）', () => {
  const st = ready({ j: 0 }); G.creditPurchase(st, buy('t1')); G.refundPurchase(st, buy('t1'));
  G.creditPurchase(st, buy('t1')); assert.equal(st.j, 0);
});

// ---- 画面の判定（screens.js） ----
import * as S from '../screens.js';
const V = st => ({ st });
test('summonPanel：ジュエル残高と費用。j が0の間は押せず「準備中」', () => {
  const p = S.summonPanel(V(ready({ j: 0 })));
  assert.deepEqual([p.jewels, p.jCost, p.canPullJ], [0, 30, false]);
  assert.match(p.jLabel, /準備中/);
});
test('summonPanel：j が足りなければ押せない。足りれば押せる（購入ボタンは無い）', () => {
  assert.equal(S.summonPanel(V(ready({ j: 29 }))).canPullJ, false);
  assert.match(S.summonPanel(V(ready({ j: 29 }))).jLabel, /足りない/);
  assert.equal(S.summonPanel(V(ready({ j: 30 }))).canPullJ, true);
});
test('確率表：隊長10・兵30（各10）・素材40（各10）・エネルギー20。合計100で、実際の抽選の枠と一致', () => {
  const r = S.summonPanel(V(ready())).rates;
  assert.equal(r.reduce((a, x) => a + x.pct, 0), 100);
  const by = g => r.filter(x => x.group === g);
  assert.deepEqual(by('cap').map(x => x.pct), [10]);
  assert.deepEqual(by('troop').map(x => x.pct), [10, 10, 10]);
  assert.deepEqual(by('mat').map(x => x.pct), [10, 10, 10, 10]);
  assert.deepEqual(by('mat').map(x => x.n), ['木', '石', '食料', '鉄']);
  assert.deepEqual(by('energy').map(x => x.pct), [20]);
  // 実際の抽選：枠の境目
  for (const [roll, ty] of [[.05, 'captain'], [.2, 'troop'], [.5, 'res'], [.9, 'energy']]) assert.equal(G.gachaPull(ready(), seq(roll, 0), 1, { pay: 'j' }).type, ty);
});
test('確率の注記：アウルムでもジュエルでも同じ・天井の説明が出る', () => {
  const p = S.summonPanel(V(ready()));
  assert.match(p.rateNote, /アウルムでもジュエルでも/);
  assert.match(p.pityNote, /9回/);
});
test('ui.js の召喚画面：確率表・ジュエルで引く・pay:j を使い、購入ボタンは作らない', async () => {
  const { readFileSync } = await import('node:fs');
  const ui = readFileSync(new URL('../ui.js', import.meta.url), 'utf8');
  assert.match(ui, /p\.rates/); assert.match(ui, /ジュエルで引く/); assert.match(ui, /pay: 'j'/);
  assert.ok(!/購入|storekit|purchase/i.test(ui.replace(/\/\/[^\n]*/g, '')), '購入に関わる記述がある');
});
