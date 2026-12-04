// 戦闘の結果の計算（summary）と、最新の状態への反映（applyResult）の検証
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genIsland, rng, cap, HOME } from '../rules.js';
import { snapshot, run, summary, applyResult } from '../battle.js';

const NOW = 1_700_000_000_000;
const mkSt = (r, blds, troops = { mars: 3, diana: 0, inf: 0 }) => ({
  r: { w: 0, s: 0, f: 0, i: 0, ...r },
  blds: blds || [{ t: 'hut', k: HOME }],
  troops, captain: 'jupiter', capRest: 0, wins: 0, log: []
});
const sum = (o = {}) => ({ pct: 50, lost: { mars: 0, diana: 0, inf: 0 }, capDown: false, used: { mars: 0, diana: 0, inf: 0, cap: null }, defLost: { mars: 0, diana: 0, inf: 0 }, ...o });
const house = k => ({ t: 'house', k });

test('summary：壊した割合は城壁を除く建物の最大hpに対する減った分', () => {
  const b = {
    blds: [
      { t: 'hut', hp: 0, max: 300 },     // 全壊 300
      { t: 'house', hp: 100, max: 200 }, // 100 減った
      { t: 'wall', hp: 0, max: 250 },    // 城壁は数えない
      { t: 'tower', hp: 300, max: 300 }  // 無傷
    ],
    units: [{ side: 'atk', u: 'mars' }],
    fallen: [
      { u: 'mars', side: 'atk', why: 'down' }, { u: 'inf', side: 'atk', why: 'down' },
      { u: 'inf', side: 'atk', why: 'down' }, { u: 'jupiter', side: 'atk', why: 'bolt' },
      { u: 'diana', side: 'def', why: 'down' }, { u: 'mars', side: 'def', why: 'down' }
    ]
  };
  const s = summary(b);
  assert.equal(s.pct, Math.floor(400 * 100 / 800));
  assert.deepEqual(s.lost, { mars: 1, diana: 0, inf: 2 });
  assert.equal(s.capDown, true);
  assert.deepEqual(s.used, { mars: 2, diana: 0, inf: 2, cap: 'jupiter' });
  assert.deepEqual(s.defLost, { mars: 1, diana: 1, inf: 0 });
});

test('summary：建物が無傷なら0、全部壊れたら100、整数', () => {
  const mk = full => ({ blds: [{ t: 'hut', hp: full ? 300 : 0, max: 300 }, { t: 'house', hp: full ? 200 : 0, max: 200 }], units: [], fallen: [] });
  assert.equal(summary(mk(true)).pct, 0);
  assert.equal(summary(mk(false)).pct, 100);
  assert.equal(summary({ blds: [{ t: 'hut', hp: 299, max: 300 }, { t: 'house', hp: 200, max: 200 }], units: [], fallen: [] }).pct, 0);
});

test('summary：本物の戦闘の結果でも 0〜100 の整数', () => {
  const T = genIsland(42);
  const snap = snapshot({ blds: [{ t: 'hut', k: HOME }], troops: { mars: 1, diana: 0, inf: 0 } }, T);
  const s = summary(run(snap, 5, { troops: { mars: 3, diana: 0, inf: 0 }, cap: null }, []));
  assert.ok(Number.isInteger(s.pct) && s.pct >= 0 && s.pct <= 100);
});

test('割合どおりに奪う', () => {
  const att = mkSt({ w: 0 }), def = mkSt({ w: 100 });
  const res = applyResult(att, def, sum({ pct: 50 }), rng(1), NOW);
  assert.equal(res.loot.w, 15);
  assert.equal(att.r.w, 15);
  assert.equal(def.r.w, 85);
});

test('倉庫の空きを超えない', () => {
  const att = mkSt({ w: cap({ blds: [{ t: 'hut', k: HOME }] }) - 3 }), def = mkSt({ w: 100 });
  const res = applyResult(att, def, sum({ pct: 50 }), rng(1), NOW);
  assert.equal(res.loot.w, 3);
  assert.equal(def.r.w, 97);
});

test('最新の状態に合わせて当てる：守る側が使い切った後でも負にならない', () => {
  const att = mkSt({}), def = mkSt({ w: 0, s: 0, f: 0, i: 0 });
  const res = applyResult(att, def, sum({ pct: 100 }), rng(1), NOW);
  assert.deepEqual(res.loot, { w: 0, s: 0, f: 0, i: 0 });
  assert.equal(res.burnt, null);
  for (const k of ['w', 's', 'f', 'i']) assert.ok(def.r[k] >= 0 && att.r[k] >= 0);
});

test('50%未満なら建物は失われない', () => {
  const att = mkSt({}), def = mkSt({ w: 100 }, [{ t: 'hut', k: HOME }, house(10), house(11)]);
  const res = applyResult(att, def, sum({ pct: 49 }), rng(1), NOW);
  assert.equal(res.burnt, null);
  assert.equal(def.blds.length, 3);
});

test('50%以上なら小屋と温泉以外から1軒だけ失われる', () => {
  for (let seed = 1; seed < 30; seed++) {
    const def = mkSt({}, [{ t: 'hut', k: HOME }, { t: 'onsen', k: 9 }, house(10), { t: 'farm', k: 11 }]);
    const res = applyResult(mkSt({}), def, sum({ pct: 50 }), rng(seed), NOW);
    assert.ok(res.burnt === '家' || res.burnt === '畑', String(res.burnt));
    assert.equal(def.blds.length, 3);
    assert.ok(def.blds.some(b => b.t === 'hut') && def.blds.some(b => b.t === 'onsen'));
  }
});

test('燃やせる建物が無ければ burnt は null', () => {
  const def = mkSt({}, [{ t: 'hut', k: HOME }, { t: 'onsen', k: 9 }]);
  assert.equal(applyResult(mkSt({}), def, sum({ pct: 80 }), rng(1), NOW).burnt, null);
  assert.equal(def.blds.length, 2);
});

test('兵と隊長：失った分を引き、隊長は10分休む', () => {
  const att = mkSt({}, null, { mars: 3, diana: 0, inf: 0 });
  applyResult(att, mkSt({}), sum({ lost: { mars: 2, diana: 0, inf: 0 }, capDown: true }), rng(1), NOW);
  assert.equal(att.troops.mars, 1);
  assert.equal(att.capRest, NOW + 10 * 60e3);
  assert.equal(att.captain, 'jupiter');
  const att2 = mkSt({}, null, { mars: 1, diana: 0, inf: 0 });
  applyResult(att2, mkSt({}), sum({ lost: { mars: 5, diana: 0, inf: 0 } }), rng(1), NOW);
  assert.equal(att2.troops.mars, 0);
  assert.equal(att2.capRest, 0);
});

test('守る側の守備兵は倒れた分だけ減り、0未満にならない', () => {
  const def = mkSt({}, null, { mars: 2, diana: 1, inf: 0 });
  applyResult(mkSt({}), def, sum({ defLost: { mars: 1, diana: 3, inf: 2 } }), rng(1), NOW);
  assert.deepEqual(def.troops, { mars: 1, diana: 0, inf: 0 });
});

test('トロフィーと勝ち数', () => {
  const att = mkSt({});
  assert.deepEqual(applyResult(att, mkSt({}), sum({ pct: 50 }), rng(1), NOW).trophies, { att: 10, def: -8 });
  assert.equal(att.wins, 1);
  const att2 = mkSt({});
  assert.deepEqual(applyResult(att2, mkSt({}), sum({ pct: 49 }), rng(1), NOW).trophies, { att: 0, def: 5 });
  assert.equal(att2.wins, 0);
});

test('守る側に日本語の知らせが残る', () => {
  const def = mkSt({ w: 100, s: 100 }, [{ t: 'hut', k: HOME }, house(10)]);
  const res = applyResult(mkSt({}), def, sum({ pct: 60 }), rng(1), NOW, 'ポチ');
  const l = def.log[def.log.length - 1];
  assert.equal(l.bad, 1);
  assert.equal(l.at, NOW);
  assert.match(l.m, /ポチに攻め込まれた。建物の60%を壊され/);
  assert.match(l.m, new RegExp('木' + res.loot.w));
  assert.match(l.m, /家/);
});
