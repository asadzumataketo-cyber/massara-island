// 段階2（無料召喚）：日本時間の日付・日次受取・抽選・天井・上限置換・出撃隊長・移行
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../rules.js';
import { newState, migrate, CAPTAINS, COIN_MAX } from '../rules.js';

const clone = o => JSON.parse(JSON.stringify(o));
const KEYS = Object.keys(CAPTAINS);
// 並べた値を順に返す乱数（足りなくなったら失敗させて、想定外の乱数消費に気づく）
const seq = (...v) => { let i = 0; return () => { if (i >= v.length) throw new Error('乱数が足りない'); return v[i++]; }; };
const ready = (o = {}) => { const st = newState(1, 'x'); G.firstGacha(st, () => 0); st.c = 1000; Object.assign(st, o); return st; };
// スロット選択用の値：captain 0〜.1 / 兵 .1〜.4 / 素材 .4〜.8 / エネルギー .8〜1
const CAP = .05, TRP = .2, MAT = .5, ENG = .9;

// ---- 日本時間の日付 ----
test('jstDate：UTC+9で日付を切る（日本時間0時が境目）', () => {
  assert.equal(G.jstDate(Date.UTC(2026, 0, 1, 14, 59, 59)), '2026-01-01'); // 日本 23:59:59
  assert.equal(G.jstDate(Date.UTC(2026, 0, 1, 15, 0, 0)), '2026-01-02');   // 日本 0:00:00
  assert.equal(G.jstDate(Date.UTC(2026, 11, 31, 15, 0, 0)), '2027-01-01'); // 年またぎ
  assert.equal(G.jstDate(Date.UTC(2028, 1, 28, 15, 0, 0)), '2028-02-29');  // うるう日
});

// ---- 日次受取 ----
test('訪問報酬：1日1回 +100。同じ日の2回目は0で、アウルムも日付も変わらない', () => {
  const st = ready({ c: 0 }), t = Date.UTC(2026, 0, 1, 1);
  assert.equal(G.claimDaily(st, 'v', t), 100);
  assert.equal(st.c, 100); assert.equal(st.day.v, '2026-01-01');
  assert.equal(G.claimDaily(st, 'v', t + 3600e3), 0);
  assert.equal(st.c, 100);
});
test('訪問報酬：日本時間0時を越えたらもう一度もらえる', () => {
  const st = ready({ c: 0 });
  G.claimDaily(st, 'v', Date.UTC(2026, 0, 1, 14, 59, 59));
  assert.equal(G.claimDaily(st, 'v', Date.UTC(2026, 0, 1, 15, 0, 0)), 100);
  assert.equal(st.c, 200);
});
test('戦闘報酬：1日1回 +50。訪問とは別枠', () => {
  const st = ready({ c: 0 }), t = Date.UTC(2026, 0, 1, 1);
  assert.equal(G.claimDaily(st, 'v', t), 100);
  assert.equal(G.claimDaily(st, 'b', t), 50);
  assert.equal(G.claimDaily(st, 'b', t), 0);
  assert.equal(st.c, 150);
});
test('日次受取：アウルムは COIN_MAX で止まり、受取済みの印は付く', () => {
  const st = ready({ c: COIN_MAX - 10 });
  G.claimDaily(st, 'v', Date.UTC(2026, 0, 1));
  assert.equal(st.c, COIN_MAX); assert.equal(st.day.v, '2026-01-01');
});
test('日次受取：ログに出る', () => {
  const st = ready({ c: 0 }); const n = st.log.length;
  G.claimDaily(st, 'v', Date.UTC(2026, 0, 1)); G.claimDaily(st, 'b', Date.UTC(2026, 0, 1));
  assert.equal(st.log.length, n + 2);
  assert.match(st.log[n].m, /100/); assert.match(st.log[n + 1].m, /50/);
});
test('battleUsed：兵か隊長を1体でも出していれば真。開始だけ・誰も出していなければ偽', () => {
  assert.equal(G.battleUsed({ mars: 0, diana: 0, inf: 0, cap: null }), false);
  assert.equal(G.battleUsed({ mars: 1, diana: 0, inf: 0, cap: null }), true);
  assert.equal(G.battleUsed({ mars: 0, diana: 0, inf: 0, cap: 'jupiter' }), true);
  assert.equal(G.battleUsed(undefined), false);
});

// ---- 移行 ----
test('newState：owned=[]・pity=0・day が入る', () => {
  const st = newState(1, 'x');
  assert.deepEqual(st.owned, []); assert.equal(st.pity, 0); assert.deepEqual(st.day, { v: '', b: '' });
});
test('migrate：captain があれば owned=[captain]。何度かけても同じ', () => {
  const st = { r: { e: 1 }, blds: [], captain: 'neptune', mig: 1, c: 5 };
  migrate(st); const a = clone(st); migrate(st);
  assert.deepEqual(st.owned, ['neptune']); assert.deepEqual(st, a); assert.equal(st.pity, 0);
});
test('migrate：captain なしなら owned=[]。owned が既にあれば壊さない', () => {
  const s1 = { r: { e: 1 }, blds: [], mig: 1 }; migrate(s1); assert.deepEqual(s1.owned, []);
  const s2 = { r: { e: 1 }, blds: [], captain: 'jupiter', owned: ['jupiter', 'neptune'], pity: 4, day: { v: 'a', b: 'b' }, mig: 1 };
  migrate(s2); // 昔の足りない項目は補うが、owned・pity・day は触らない
  assert.deepEqual([s2.owned, s2.pity, s2.day, s2.captain], [['jupiter', 'neptune'], 4, { v: 'a', b: 'b' }, 'jupiter']);
});
test('firstGacha：owned に入り、pity は進まない', () => {
  const st = newState(1, 'x'); const { captain } = G.firstGacha(st, () => 0);
  assert.deepEqual(st.owned, [captain]); assert.equal(st.pity, 0);
});

// ---- 召喚の条件 ----
test('召喚の費用は100アウルム', () => { assert.equal(G.GACHA_COST, 100); assert.equal(G.PITY_AT, 9); });
test('初回召喚の前は召喚できない（何も変わらない）', () => {
  const st = newState(1, 'x'); st.c = 500; const b = clone(st);
  assert.throws(() => G.gachaPull(st, () => 0.5, 1), /初回/);
  assert.deepEqual(st, b);
});
test('残高不足：エラーで、アウルム・天井・乱数のどれも進まない', () => {
  const st = ready({ c: 99, pity: 3 }); const b = clone(st);
  assert.throws(() => G.gachaPull(st, () => { throw new Error('乱数を使った'); }, 1), /アウルム/);
  assert.deepEqual(st, b);
});
test('召喚：100アウルム減る', () => {
  const st = ready({ c: 250 }); G.gachaPull(st, seq(MAT, 0), 1); assert.equal(st.c, 150);
});

// ---- 排出表 ----
test('排出：未所持隊長が1人なら10%枠はその隊長。owned に入り、天井が0に戻る', () => {
  const st = ready({ owned: ['jupiter', 'neptune'], captain: 'jupiter', pity: 5 });
  const r = G.gachaPull(st, seq(CAP, 0), 1);
  assert.deepEqual(r, { type: 'captain', key: 'hayabusa', cost: 100, pay: 'c' });
  assert.deepEqual(st.owned, ['jupiter', 'neptune', 'hayabusa']); assert.equal(st.pity, 0);
  assert.equal(st.captain, 'jupiter'); // 自動交代しない
});
test('排出：未所持が2人なら各5%（枠内を半分ずつ）', () => {
  const mk = () => ready({ owned: ['jupiter'], captain: 'jupiter' });
  const a = mk(), b = mk();
  assert.equal(G.gachaPull(a, seq(CAP, .1), 1).key, 'neptune');
  assert.equal(G.gachaPull(b, seq(CAP, .9), 1).key, 'hayabusa');
});
test('排出：兵の補充は3兵種が各10%で1人', () => {
  const keys = [.0, .34, .67].map(sub => { const st = ready(); const r = G.gachaPull(st, seq(TRP, sub), 1); return [r.key, st.troops[r.key]]; });
  assert.deepEqual(keys.map(k => k[0]), ['mars', 'diana', 'inf']);
  assert.deepEqual(keys.map(k => k[1]), [3 + 1, 1, 1]); // mars は初回の3人＋1
});
test('排出：素材は 木20・石15・食料20・鉄3 のいずれか（各10%）', () => {
  const exp = [['w', 20], ['s', 15], ['f', 20], ['i', 3]];
  [0, .3, .6, .9].forEach((sub, i) => {
    const st = ready(); st.r = { w: 0, s: 0, f: 0, i: 0, e: 0 };
    const r = G.gachaPull(st, seq(MAT, sub), 1);
    assert.deepEqual([r.type, r.key, r.n], ['res', exp[i][0], exp[i][1]]);
    assert.equal(st.r[exp[i][0]], exp[i][1]);
  });
});
test('排出：エネルギー+10（20%枠）', () => {
  const st = ready(); st.r.e = 5; const r = G.gachaPull(st, seq(ENG, 0), 1);
  assert.deepEqual([r.type, r.n], ['energy', 10]); assert.equal(st.r.e, 15);
});
test('排出：スロット境界（.1 .4 .8 ちょうど）は次の枠に入る', () => {
  const t = u => { const st = ready({ owned: ['jupiter'] }); return G.gachaPull(st, seq(u, 0), 1).type; };
  assert.deepEqual([t(.0999), t(.1), t(.3999), t(.4), t(.7999), t(.8)], ['captain', 'troop', 'troop', 'res', 'res', 'energy']);
});
test('排出：確率の配分（乱数を一様に振った回数が 10/30/40/20%）', () => {
  const n = { captain: 0, troop: 0, res: 0, energy: 0 };
  for (let i = 0; i < 1000; i++) {
    const st = ready({ owned: ['jupiter'], c: 100 }); st.r = { w: 0, s: 0, f: 0, i: 0, e: 0 };
    n[G.gachaPull(st, seq((i + .5) / 1000, .5), 1).type]++;
  }
  assert.deepEqual(n, { captain: 100, troop: 300, res: 400, energy: 200 });
});

// ---- 上限時のペデス置換 ----
test('素材が上限で入らない：丸ごとペデス1人に置換（部分付与なし・素材は変わらない）', () => {
  const st = ready(); st.r.w = G.cap(st) - 5; const w0 = st.r.w, inf0 = st.troops.inf;
  const r = G.gachaPull(st, seq(MAT, 0), 1); // 木20（5しか入らない）
  assert.deepEqual([r.type, r.key, r.replaced], ['troop', 'inf', true]);
  assert.equal(st.r.w, w0); assert.equal(st.troops.inf, inf0 + 1);
});
test('素材がちょうど上限まで入るなら置換しない', () => {
  const st = ready(); st.r.w = G.cap(st) - 20;
  const r = G.gachaPull(st, seq(MAT, 0), 1);
  assert.equal(r.type, 'res'); assert.equal(st.r.w, G.cap(st));
});
test('エネルギーが上限で入らない：ペデス1人に置換', () => {
  const st = ready(); st.r.e = G.ecap(st) - 9; const inf0 = st.troops.inf;
  const r = G.gachaPull(st, seq(ENG, 0), 1);
  assert.deepEqual([r.type, r.key, r.replaced], ['troop', 'inf', true]);
  assert.equal(st.r.e, G.ecap(st) - 9); assert.equal(st.troops.inf, inf0 + 1);
});
test('置換でもアウルムは払い戻さない・再抽選しない（乱数は2つしか使わない）', () => {
  const st = ready({ c: 300 }); st.r.i = G.cap(st) - 1;
  G.gachaPull(st, seq(MAT, .9), 1); // 鉄3（2回目の乱数で鉄を選ぶ）。3つ目を使うと「乱数が足りない」で落ちる
  assert.equal(st.c, 200);
});

// ---- 天井 ----
test('天井：外れるたびに pity が1ずつ進む（兵・素材・エネルギー）', () => {
  const st = ready({ owned: ['jupiter'], c: 1000 });
  G.gachaPull(st, seq(TRP, 0), 1); G.gachaPull(st, seq(MAT, 0), 1); G.gachaPull(st, seq(ENG, 0), 1);
  assert.equal(st.pity, 3);
});
test('天井：9回連続で外れた次の10回目は、乱数が何であれ未所持隊長100%', () => {
  for (const u of [.0, .1, .5, .99]) {
    const st = ready({ owned: ['jupiter'], captain: 'jupiter', pity: 9, c: 100 });
    const r = G.gachaPull(st, seq(u, 0), 1);
    assert.equal(r.type, 'captain'); assert.ok(['neptune', 'hayabusa'].includes(r.key));
    assert.equal(st.pity, 0);
  }
});
test('天井：初めから通しで、必ず10回以内に隊長が出る（乱数は毎回「外れ」の値）', () => {
  const st = ready({ c: 100000 }); let pulls = 0;
  while (st.owned.length === 1) { G.gachaPull(st, seq(.99, .5), 1); pulls++; assert.ok(pulls <= 10); }
  assert.equal(pulls, 10);
  while (st.owned.length < 3) { G.gachaPull(st, seq(.99, .5), 1); pulls++; assert.ok(pulls <= 20); }
  assert.equal(pulls, 20); assert.equal(new Set(st.owned).size, 3);
});
test('天井：外れ続けたランダム抽選でも、どの連続10回にも必ず隊長が1回は出る（未所持がいる間）', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const rnd = G.rng(seed), st = ready({ c: 1e6 }); let gap = 0;
    while (st.owned.length < 3) { const r = G.gachaPull(st, rnd, 1); gap = r.type === 'captain' ? 0 : gap + 1; assert.ok(gap <= 9, 'seed' + seed); }
  }
});
test('天井：残高不足の失敗は pity を進めない', () => {
  const st = ready({ c: 50, pity: 8 });
  assert.throws(() => G.gachaPull(st, () => 0, 1)); assert.equal(st.pity, 8);
});
test('置換（上限）で隊長枠でない外れでも pity は進む', () => {
  const st = ready({ owned: ['jupiter'] }); st.r.w = G.cap(st);
  G.gachaPull(st, seq(MAT, 0), 1); assert.equal(st.pity, 1);
});
test('pullsToPity：確定までの回数（pity 9 なら 1＝次で確定）。全員加入後は null', () => {
  assert.equal(G.pullsToPity(ready({ pity: 0, owned: ['jupiter'] })), 10);
  assert.equal(G.pullsToPity(ready({ pity: 9, owned: ['jupiter'] })), 1);
  assert.equal(G.pullsToPity(ready({ owned: KEYS.slice() })), null);
});

// ---- 全員加入後 ----
test('全員加入後：隊長枠10%は「好きな兵1人」に置換され、天井は終わる（pity 0）', () => {
  const st = ready({ owned: KEYS.slice(), pity: 7 }); const t0 = st.troops.diana;
  const r = G.gachaPull(st, seq(CAP, 0), 1, { pick: 'diana' });
  assert.deepEqual([r.type, r.key], ['troop', 'diana']); assert.equal(st.troops.diana, t0 + 1);
  assert.equal(st.pity, 0); assert.deepEqual(st.owned, KEYS);
});
test('全員加入後：好きな兵が不正・未指定なら失敗せず mars', () => {
  const st = ready({ owned: KEYS.slice() }); const r = G.gachaPull(st, seq(CAP, 0), 1, { pick: 'x' });
  assert.equal(r.key, 'mars');
});
test('全員加入後：何回引いても隊長は重複しない', () => {
  const rnd = G.rng(7), st = ready({ owned: KEYS.slice(), c: 1e6 });
  for (let i = 0; i < 300; i++) G.gachaPull(st, rnd, 1);
  assert.deepEqual(st.owned, KEYS);
});
test('隊長の重複は出さない：どの乱数でも、出た隊長は所持済みでない', () => {
  for (let i = 0; i < 100; i++) {
    const st = ready({ owned: ['jupiter', 'neptune'], pity: 9 });
    assert.equal(G.gachaPull(st, seq((i + .5) / 100, (i + .5) / 100), 1).key, 'hayabusa');
  }
});

// ---- 二重消費しない ----
test('同じ rid の再送：2回目は課金も抽選もせず、1回目と同じ結果を返す', () => {
  const st = ready({ c: 300 });
  const a = G.gachaPull(st, seq(MAT, 0), 1, { rid: 'r1' });
  const snap = clone(st);
  const b = G.gachaPull(st, () => { throw new Error('再抽選した'); }, 2, { rid: 'r1' });
  assert.deepEqual(st, snap); assert.equal(st.c, 200);
  assert.deepEqual({ ...b, dup: undefined }, { ...a, dup: undefined }); assert.equal(b.dup, true);
});
test('別の rid なら別の召喚として課金される', () => {
  const st = ready({ c: 300 });
  G.gachaPull(st, seq(MAT, 0), 1, { rid: 'r1' }); G.gachaPull(st, seq(MAT, 0), 2, { rid: 'r2' });
  assert.equal(st.c, 100);
});
test('rid の再送でも、残高が足りなくなった後に再送された時は結果を返す（エラーにしない）', () => {
  const st = ready({ c: 100 });
  const a = G.gachaPull(st, seq(MAT, 0), 1, { rid: 'r1' });
  assert.equal(st.c, 0);
  assert.equal(G.gachaPull(st, () => 0, 2, { rid: 'r1' }).type, a.type);
});
// サーバーの mine() と同じ「読む→処理→ver付きで保存、失敗なら読み直してやり直し」の模型
function fakeServer(st0) {
  const db = { st: clone(st0), ver: 0 };
  async function mine(fn, gate) {
    for (let i = 0; i < 4; i++) {
      const row = { st: clone(db.st), ver: db.ver };
      await (gate && gate());
      const out = fn(row.st);
      if (db.ver === row.ver) { db.st = row.st; db.ver++; return out; }
    }
    throw new Error('混み合っています');
  }
  return { db, mine };
}
test('同時に2回押された（残高100）：1回だけ成功し、アウルムは0・天井は1だけ進む', async () => {
  const { db, mine } = fakeServer(ready({ c: 100, owned: ['jupiter'] }));
  let open; const barrier = new Promise(r => { open = r; }); let waiting = 0;
  const gate = () => { if (++waiting === 2) open(); return waiting <= 2 ? barrier : null; }; // 最初の2つは同じ版を読む
  const rs = await Promise.allSettled([1, 2].map(i => mine(st => G.gachaPull(st, seq(MAT, 0), 1), gate)));
  assert.equal(rs.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(rs.filter(r => r.status === 'rejected').length, 1);
  assert.equal(db.st.c, 0); assert.equal(db.st.pity, 1); assert.equal(db.ver, 1);
});
test('残高300で4連打（同時）：成功した回数×100だけ減り、保存の版も同じ数だけ進む', async () => {
  const { db, mine } = fakeServer(ready({ c: 300, owned: ['jupiter'] })); const rnd = G.rng(3);
  const rs = await Promise.allSettled(Array.from({ length: 4 }, () => mine(st => G.gachaPull(st, rnd, 1))));
  const ok = rs.filter(r => r.status === 'fulfilled').length;
  assert.ok(ok >= 1 && ok <= 3);
  assert.equal(db.st.c, 300 - 100 * ok); assert.equal(db.ver, ok);
});

// ---- 出撃隊長 ----
test('setCaptain：所持している隊長を出撃隊長にできる', () => {
  const st = ready({ owned: ['jupiter', 'neptune'], captain: 'jupiter' });
  G.setCaptain(st, 'neptune', false); assert.equal(st.captain, 'neptune');
});
test('setCaptain：未所持の隊長・存在しない隊長は選べない', () => {
  const st = ready({ owned: ['jupiter'], captain: 'jupiter' });
  assert.throws(() => G.setCaptain(st, 'neptune', false), /持って/);
  assert.throws(() => G.setCaptain(st, 'zzz', false), /持って/);
  assert.equal(st.captain, 'jupiter');
});
test('setCaptain：戦闘中は変えられない', () => {
  const st = ready({ owned: ['jupiter', 'neptune'], captain: 'jupiter' });
  assert.throws(() => G.setCaptain(st, 'neptune', true), /戦闘/);
  assert.equal(st.captain, 'jupiter');
});
test('新加入で出撃隊長は自動交代しない／休息(capRest)は全隊長で共有で、交代しても消えない', () => {
  const st = ready({ owned: ['jupiter'], captain: 'jupiter', capRest: 123456 });
  G.gachaPull(st, seq(CAP, 0), 1);
  assert.equal(st.captain, 'jupiter');
  G.setCaptain(st, st.owned[1], false); assert.equal(st.capRest, 123456);
});

// ---- 配線（index.ts / 画面） ----
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../supabase/functions/island/index.ts', import.meta.url), 'utf8').replace(/\/\/[^\n]*/g, '');
test('index.ts：gacha と setcaptain の受け口が mine() の中にあり、rules.js の関数を使う', () => {
  const g = src.slice(src.indexOf("act === 'gacha'"), src.indexOf("act === 'setcaptain'"));
  assert.ok(g.includes('mine(') && g.includes('G.gachaPull('), 'gacha');
  const s = src.slice(src.indexOf("act === 'setcaptain'"));
  assert.ok(s.slice(0, 900).includes('mine(') && s.slice(0, 900).includes('G.setCaptain('), 'setcaptain');
});
test('index.ts：訪問報酬は mine() の settle の後、戦闘報酬は finishBattle で battleUsed のときだけ', () => {
  const m = src.slice(src.indexOf('async function mine('), src.indexOf('const roomFor'));
  assert.ok(m.indexOf('G.settle(') < m.indexOf("G.claimDaily(row.st, 'v'"), 'mine');
  const f = src.slice(src.indexOf('async function finishBattle('), src.indexOf('async function sweepExpired('));
  assert.match(f, /G\.battleUsed\(sum\.used\)[\s\S]*G\.claimDaily\(a\.st, 'b'/);
});
test('index.ts：召喚の rid と好きな兵を渡し、setcaptain は戦闘中の島を断る', () => {
  assert.match(src, /G\.gachaPull\(st, Math\.random, now, \{ rid: [^}]*pick:/);
  assert.match(src, /battle_until[\s\S]*G\.setCaptain\(/);
});

// ---- 画面の判定（screens.js） ----
import * as S from '../screens.js';
const V = st => ({ st });
test('summonPanel：初回召喚の前は出さない', () => {
  assert.equal(S.summonPanel(V(newState(1, 'x'))).show, false);
});
test('summonPanel：残高・確定までの回数・押せるか', () => {
  const p = S.summonPanel(V(ready({ c: 99, pity: 4, owned: ['jupiter'] })));
  assert.deepEqual([p.show, p.canPull, p.cost, p.toPity], [true, false, 100, 6]);
  assert.match(p.pityText, /あと6回/);
  assert.equal(S.summonPanel(V(ready({ c: 100 }))).canPull, true);
});
test('summonPanel：pity 9 は「次の1回で隊長確定」。全員加入後は天井の表示なし・兵の選択あり', () => {
  assert.match(S.summonPanel(V(ready({ pity: 9, owned: ['jupiter'] }))).pityText, /次の1回/);
  const all = S.summonPanel(V(ready({ owned: KEYS.slice() })));
  assert.equal(all.pityText, ''); assert.equal(all.allOwned, true);
});
test('summonPanel：所持隊長の一覧と出撃中の印', () => {
  const p = S.summonPanel(V(ready({ owned: ['jupiter', 'neptune'], captain: 'neptune' })));
  assert.deepEqual(p.owned.map(o => [o.k, o.active]), [['jupiter', false], ['neptune', true]]);
});
test('summonResultText：隊長・兵・素材・置換の文', () => {
  assert.match(S.summonResultText({ type: 'captain', key: 'jupiter' }), /ユピテル/);
  assert.match(S.summonResultText({ type: 'troop', key: 'inf', n: 1, replaced: true }), /ペデス.*上限/);
  assert.match(S.summonResultText({ type: 'res', key: 'w', n: 20 }), /木.*20/);
  assert.match(S.summonResultText({ type: 'energy', key: 'e', n: 10 }), /エネルギー.*10/);
});
test('ui.js：追加召喚は gacha に rid を付けて送り、隊長の選択は setcaptain を呼ぶ', () => {
  const ui = readFileSync(new URL('../ui.js', import.meta.url), 'utf8');
  assert.match(ui, /ctx\.call\('gacha', \{ rid: crypto\.randomUUID\(\)/);
  assert.match(ui, /ctx\.call\('setcaptain', \{ k \}\)/);
});

// ---- 戦闘結果の当て直し（保存競合で読み直した最新の行へ、差分だけを足す） ----
test('applyAttackerDelta：その間の召喚（素材・兵・隊長・アウルム）が戦闘の差分で消えない', () => {
  const a = ready({ c: 500 }); a.r = { w: 10, s: 10, f: 10, i: 0, e: 30 }; a.troops = { mars: 3, diana: 0, inf: 0 };
  const s0 = G.attackerSnap(a);
  // 戦闘：木+8略奪、エネルギー-10（延長）、兵 mars -1、隊長ダウン、勝ち
  a.r.w += 8; a.r.e -= 10; a.troops.mars -= 1; a.capRest = 999; a.wins = 1;
  const s1 = G.attackerSnap(a);
  // 競合の間に別の保存（召喚で石+15、ペデス+1、隊長加入、アウルム-100）が入った最新の行
  const latest = ready({ c: 400, owned: ['jupiter', 'neptune'], pity: 3 }); latest.r = { w: 10, s: 25, f: 10, i: 0, e: 30 };
  latest.troops = { mars: 3, diana: 0, inf: 1 };
  G.applyAttackerDelta(latest, s0, s1);
  assert.deepEqual(latest.r, { w: 18, s: 25, f: 10, i: 0, e: 20 });
  assert.deepEqual(latest.troops, { mars: 2, diana: 0, inf: 1 });
  assert.equal(latest.capRest, 999); assert.equal(latest.wins, 1);
  assert.equal(latest.c, 400); assert.deepEqual(latest.owned, ['jupiter', 'neptune']); assert.equal(latest.pity, 3);
});
test('applyAttackerDelta：変わらなかった項目は最新のまま・マイナスにならず・素材は上限を超えない', () => {
  const s = ready(); s.r = { w: 0, s: 0, f: 0, i: 0, e: 0 }; const s0 = G.attackerSnap(s);
  s.r.w = G.cap(s); s.troops.mars -= 3; const s1 = G.attackerSnap(s);
  const latest = ready({ capRest: 77 }); latest.r = { w: 10, s: 5, f: 0, i: 0, e: 0 }; latest.troops.mars = 1;
  G.applyAttackerDelta(latest, s0, s1);
  assert.equal(latest.r.w, G.cap(latest)); assert.equal(latest.r.s, 5);
  assert.equal(latest.troops.mars, 0); assert.equal(latest.capRest, 77);
});
test('index.ts：finishBattle の競合時の再保存は丸ごと上書きせず、差分を当て直す', () => {
  const f = src.slice(src.indexOf('async function finishBattle('), src.indexOf('async function sweepExpired('));
  assert.ok(!/Object\.assign\(st, \{ r: A\.r/.test(f), '丸ごと上書きが残っている');
  assert.ok(f.includes('G.attackerSnap(') && f.includes('G.applyAttackerDelta('));
});
