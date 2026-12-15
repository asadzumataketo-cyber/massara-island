// 画面のつなぎ込み（screens.js）の検証：表示の決まりごと・画面の切り替え・押せる／押せないの判定
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as S from '../screens.js';
import { GOALS, BD } from '../rules.js';
import { energyAt } from '../battle-flow.js';

const NOW = 1_000_000_000;
const V = (o = {}) => ({ ...o, st: { troops: { mars: 0, diana: 0, inf: 0 }, captain: null, capRest: 0, g0: 1, lv: 0, r: { w: 0, s: 0, f: 0, i: 0, e: 20 }, c: 0, blds: [{ t: 'hut', k: 0 }], ...(o.st || {}) } });

test('数の表示：3桁ごとに区切り、端数は切り捨て', () => {
  assert.equal(S.fmt(12430), '12,430');
  assert.equal(S.fmt(3.7), '3');
  assert.equal(S.fmt(0), '0');
  assert.equal(S.fmt(9999999), '9,999,999');
});

test('残り時間の表示：分は切り上げ、時間と日をまとめる', () => {
  assert.equal(S.fmtLeft(0), '');
  assert.equal(S.fmtLeft(-5), '');
  assert.equal(S.fmtLeft(61e3), '2分');
  assert.equal(S.fmtLeft((2 * 60 + 14) * 60e3), '2時間14分');
  assert.equal(S.fmtLeft(3 * 3600e3), '3時間');
  assert.equal(S.fmtLeft(26 * 3600e3), '1日2時間');
});

test('隊長の状態：いない／出せる／休み中 残り〇分', () => {
  assert.deepEqual(S.capStatus(V(), NOW), { key: null, ok: false, text: '隊長なし' });
  assert.deepEqual(S.capStatus(V({ st: { captain: 'jupiter', capRest: NOW - 1 } }), NOW), { key: 'jupiter', ok: true, text: '出せる' });
  assert.deepEqual(S.capStatus(V({ st: { captain: 'neptune', capRest: NOW + 28 * 60e3 - 1000 } }), NOW), { key: 'neptune', ok: false, text: '休み中 残り28分' });
});

test('兵の数：3種の合計と内訳（表示名は rules.js の名前）', () => {
  const v = V({ st: { troops: { mars: 3, diana: 2, inf: 0 } } });
  assert.equal(S.armyTotal(v), 5);
  assert.deepEqual(S.troopRows(v).map(r => [r.n, r.count]), [['レギオナリウス', 3], ['サギッタリウス', 2], ['ペデス', 0]]);
});

test('攻め込めるか：手持ち0で隊長も出せない時は「兵がいない」', () => {
  const t = { shield: 0 };
  assert.deepEqual(S.attackGate(V(), t, NOW), { ok: false, why: '兵がいない' });
  assert.deepEqual(S.attackGate(V({ st: { captain: 'jupiter', capRest: NOW + 60e3 } }), t, NOW), { ok: false, why: '兵がいない' });
  assert.deepEqual(S.attackGate(V({ st: { captain: 'jupiter', capRest: 0 } }), t, NOW), { ok: true, why: '' });
  assert.deepEqual(S.attackGate(V({ st: { troops: { mars: 1, diana: 0, inf: 0 } } }), t, NOW), { ok: true, why: '' });
});

test('攻め込めるか：保護中の相手とエネルギー不足は押せない', () => {
  const v = V({ st: { troops: { mars: 1, diana: 0, inf: 0 } } });
  assert.deepEqual(S.attackGate(v, { shield: 5000 }, NOW), { ok: false, why: '保護中' });
  const low = V({ st: { troops: { mars: 1, diana: 0, inf: 0 }, r: { w: 0, s: 0, f: 0, i: 0, e: 9 } } });
  assert.deepEqual(S.attackGate(low, { shield: 0 }, NOW), { ok: false, why: 'エネルギーが足りない' });
});

test('最初の画面：資格情報・通信・初回ガチャで行き先が決まる', () => {
  assert.equal(S.bootRoute({ cred: null }), 'title');
  assert.equal(S.bootRoute({ cred: {}, loading: true }), 'loading');
  assert.equal(S.bootRoute({ cred: {}, error: 'net' }), 'offline');
  assert.equal(S.bootRoute({ cred: {}, error: 'auth' }), 'title');
  assert.equal(S.bootRoute({ cred: {}, v: V({ st: { g0: 0 } }) }), 'onboard');
  assert.equal(S.bootRoute({ cred: {}, v: V({ st: { g0: 1 } }) }), 'home');
});

test('古い形の島（g0 が無い・0）でも初回ガチャを出す', () => {
  assert.equal(S.needGacha({ st: { g0: 0, captain: null } }), true);
  assert.equal(S.needGacha({ st: { captain: null } }), true);
  assert.equal(S.needGacha({ st: { g0: 1, captain: 'jupiter' } }), false);
});

test('画面の切り替え：開く・戻る・ホームに戻ると積み上げが消える', () => {
  const n = S.createNav();
  assert.equal(n.cur(), 'home');
  n.open('sortie'); n.open('prep');
  assert.equal(n.cur(), 'prep');
  assert.equal(n.back(), 'sortie');
  n.open('ranking');
  assert.deepEqual(n.stack(), ['home', 'sortie', 'ranking']);
  n.home();
  assert.deepEqual(n.stack(), ['home']);
  assert.equal(n.back(), 'home');
  n.open('sortie'); n.open('sortie');
  assert.deepEqual(n.stack(), ['home', 'sortie'], '同じ画面は重ねない');
});

test('はじめの案内：ミネルヴァの話は3枚で、最後に神託召喚へ進む', () => {
  assert.equal(S.ONBOARD.length, 3);
  for (const p of S.ONBOARD) { assert.ok(p.title && p.text); assert.doesNotMatch(p.title + p.text, /略奪/); }
});

test('召喚結果：隊長の名前・中の人・得意・癖は rules.js の文言', () => {
  const c = S.captainCard('jupiter');
  assert.equal(c.n, 'ユピテル・トナンス');
  assert.equal(c.who, 'げんさん');
  assert.ok(c.good && c.quirk);
  assert.equal(S.FOLLOWERS, 'レギオナリウス3人がついてきた');
  for (const k of ['jupiter', 'neptune', 'hayabusa']) assert.ok(S.captainCard(k).quirk);
});

test('プロモコード：4〜20字の英数字とハイフンだけ', () => {
  assert.equal(S.validCode(' TAKEMIN '), 'TAKEMIN');
  assert.equal(S.validCode('ab-12'), 'ab-12');
  assert.equal(S.validCode('abc'), null);
  assert.equal(S.validCode('a'.repeat(21)), null);
  assert.equal(S.validCode('あいうえお'), null);
  assert.equal(S.validCode('ab cd'), null);
});

test('プロモコードの結果：out.got を名前と数で知らせる', () => {
  assert.equal(S.gotText({ c: 50000, w: 100, e: 40 }), 'アウルム+50,000・木+100・エネルギー+40');
  assert.equal(S.gotText({}), '受け取れる物はありませんでした（上限です）');
});

test('守りの記録：攻められた戦いだけ、誰に・何%・取られた素材', () => {
  const list = [
    { kind: 'battle', mine: false, an: 'アポロンの島', detail: { pct: 54, loot: { w: 9800, s: 6200 } }, created_at: '2026-12-04T00:00:00Z' },
    { kind: 'battle', mine: true, an: '自分', detail: { pct: 10, loot: {} }, created_at: '2026-12-04T00:00:00Z' },
    { kind: 'spy', mine: false, an: 'へパイ', ok: true, detail: {}, created_at: '2026-12-04T00:00:00Z' }
  ];
  const r = S.defenseRecords(list);
  assert.equal(r.length, 1);
  assert.equal(r[0].who, 'アポロンの島');
  assert.equal(r[0].pct, 54);
  assert.equal(r[0].loot, '木9,800・石6,200');
});

test('ランキング：総合力とトロフィーで並べ替え、自分の行に印', () => {
  const list = [{ id: 'a', name: 'A', power: 10, trophies: 50 }, { id: 'b', name: 'B', power: 30, trophies: 5 }];
  assert.deepEqual(S.rankRows(list, 'a', 'power').map(r => [r.rank, r.id, r.mine]), [[1, 'b', false], [2, 'a', true]]);
  assert.deepEqual(S.rankRows(list, 'a', 'trophies').map(r => r.id), ['a', 'b']);
});

test('建設の一覧：15種すべて（ムールスを含む）。小屋と温泉は建てられない', () => {
  const v = V();
  const c = S.buildCatalog(v);
  assert.equal(c.length, 15);
  assert.equal(c.length, Object.keys(BD).length);
  const wall = c.find(x => x.k === 'wall');
  assert.equal(wall.n, 'ムールス');
  assert.equal(wall.cat, 'def');
  assert.equal(c.find(x => x.k === 'hut').can, false);
  assert.equal(c.find(x => x.k === 'onsen').can, false);
  // 札の「開拓レベルN」は HUD の Lv（st.lv + 1）と同じ数え方。rules の lv:1 は HUD では Lv2
  assert.equal(c.find(x => x.k === 'mine').lock, '開拓レベル2で解放');
  assert.equal(c.find(x => x.k === 'barracks').lock, '開拓レベル2で解放');
  assert.equal(S.unlockText(1), '開拓レベル2');
});

test('素材が足りない時：足りない素材だけ、今の数と必要な数', () => {
  assert.deepEqual(S.shortage({ w: 20, s: 10 }, { w: 10, s: 12 }), [{ r: 'w', n: '木', have: 10, need: 20 }]);
  assert.deepEqual(S.shortage({ w: 20 }, { w: 25 }), []);
});

test('図鑑：隊長3・兵3・建物。持っていない物は影', () => {
  const v = V({ st: { captain: 'neptune', troops: { mars: 3, diana: 0, inf: 0 }, blds: [{ t: 'hut', k: 0 }, { t: 'wall', k: 1 }] } });
  const e = S.codexEntries(v);
  const own = k => e.find(x => x.k === k).own;
  assert.equal(e.filter(x => x.kind === 'cap').length, 3);
  assert.equal(e.filter(x => x.kind === 'troop').length, 3);
  assert.equal(own('neptune'), true);
  assert.equal(own('jupiter'), false);
  assert.equal(own('mars'), true);
  assert.equal(own('diana'), false);
  assert.equal(own('wall'), true);
  assert.equal(own('tower'), false);
});

test('目標の文言：「略奪」を使わない（段階1で攻め込む目標は目安に移した）', () => {
  const txt = GOALS.map(g => g[0]).join('\n');
  assert.doesNotMatch(txt, /略奪/);
  assert.match(txt, /兵舎を建てよう/);
});

test('延長の目安エネルギー：開始時の値から、フルメンの分だけ時間で増える（上限まで）', () => {
  const base = { e: 10, rate: 2, cap: 60, at: NOW };
  assert.equal(energyAt(base, NOW), 10);
  assert.equal(energyAt(base, NOW + 150e3), 15);
  assert.equal(energyAt(base, NOW + 3600e3), 60);
  assert.equal(energyAt(null, NOW), 0);
});

test('置ける場所：霧の外・水・建物の上・木が残る所・水辺でない漁師小屋は置けない', async () => {
  const { genIsland, N, HOME, isOpen } = await import('../rules.js');
  const T = genIsland(42), st = { lv: 0, blds: [{ t: 'hut', k: HOME }], t: {} };
  const find = f => { for (let k = 0; k < N * N; k++) if (f(k)) return k; return -1; };
  const grass = find(k => T[k] === 'grass' && isOpen(st, k) && k !== HOME);
  assert.deepEqual(S.canPlace(st, T, grass, 'house', NOW), { ok: true, why: '' });
  assert.equal(S.canPlace(st, T, HOME, 'house', NOW).why, 'もう建物があります');
  assert.equal(S.canPlace(st, T, find(k => T[k] === 'grass' && !isOpen(st, k)), 'house', NOW).why, '霧の中には建てられません');
  assert.equal(S.canPlace(st, T, find(k => T[k] === 'water' && isOpen(st, k)), 'house', NOW).why, '水の上には建てられません');
  assert.equal(S.canPlace(st, T, find(k => T[k] === 'forest' && isOpen(st, k)), 'house', NOW).why, '木を全部切ってから建てよう');
  const inland = find(k => T[k] === 'grass' && isOpen(st, k) && k !== HOME && [k - 1, k + 1, k - N, k + N].every(j => T[j] !== 'sea' && T[j] !== 'water'));
  assert.equal(S.canPlace(st, T, inland, 'fisher', NOW).why, '水辺のとなりに建てよう');
});

test('結果の題字：撤退した／勝ち（50%以上）／時間切れ、届かない時は通信エラー', async () => {
  const { resultKind } = await import('../battle-flow.js');
  assert.equal(resultKind({ quit: true, pct: 20, sent: true }), '撤退した');
  assert.equal(resultKind({ quit: true, pct: 60, sent: true }), '勝ち');
  assert.equal(resultKind({ quit: false, pct: 50, sent: true }), '勝ち');
  assert.equal(resultKind({ quit: false, pct: 49, sent: true }), '時間切れ');
  assert.equal(resultKind({ quit: false, pct: 70, sent: false }), '通信エラー');
});

test('Esc：案内は飛ばす（召喚へ進む）、神託召喚・召喚結果・タイトルでは何もしない、ふつうの画面はもどる', () => {
  assert.equal(S.escAction({ id: 'onboard', back: false, acts: { skip() {} } }), 'skip');
  assert.equal(S.escAction({ id: 'summon', back: false, acts: { go() {} } }), 'none');
  assert.equal(S.escAction({ id: 'summonRes', back: false, acts: { ok() {} } }), 'none');
  assert.equal(S.escAction({ id: 'title', back: false, acts: {} }), 'none');
  assert.equal(S.escAction({ id: 'build', acts: {} }), 'back');
  assert.equal(S.escAction(null), 'none');
});

test('島の切り替え：前の島と seed が違えば地形を作り直す', () => {
  assert.equal(S.islandSwitched(null, { st: { seed: 5 } }), false, '最初の受け取りは切り替えではない');
  assert.equal(S.islandSwitched({ st: { seed: 5 } }, { st: { seed: 5 } }), false);
  assert.equal(S.islandSwitched({ st: { seed: 5 } }, { st: { seed: 9 } }), true);
});

test('合言葉の分解：「id.secret」の形だけ受け付け、前後の空白は無視する', () => {
  assert.deepEqual(S.parsePass('  abc-1.s3cr.et '), { id: 'abc-1', secret: 's3cr.et' });
  assert.equal(S.parsePass('ドットなし'), null);
  assert.equal(S.parsePass('.secretだけ'), null);
  assert.equal(S.parsePass('idだけ.'), null);
});

test('HUDの保護の残り：狭い枠に収まる短い書き方', () => {
  const H = 3600000;
  assert.equal(S.fmtLeftShort(H + 59 * 60000), '1:59');
  assert.equal(S.fmtLeftShort(3 * H), '3:00');
  assert.equal(S.fmtLeftShort(25 * 60000), '25分');
  assert.equal(S.fmtLeftShort(49 * H), '2日');
  assert.equal(S.fmtLeftShort(0), '');
});

test('見た目の決まり（index.html）：ボタン内の画像は大きさが決まる・図鑑のタブは折れない・長い名前は文字の途中で折れない', () => {
  const css = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(css, /\.btn img\{[^}]*width:\d+px/);
  assert.match(css, /\.tabs button\{[^}]*white-space:nowrap/);
  assert.match(css, /\.capline b[^{]*\{[^}]*word-break:keep-all/);
});

test('知らせの置き場：戦闘中の知らせはホームに持ち越さず、目標の吹き出しと重ならない位置', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(html, /#toast\{[^}]*top:calc\(var\(--top\) \+ 216px\)/);
  const bv = readFileSync(new URL('../battle-view.js', import.meta.url), 'utf8');
  assert.match(bv, /const unhook = \(\) => \{[\s\S]*?\$\('toast'\)[\s\S]*?classList\.remove\('on'\)/);
});
