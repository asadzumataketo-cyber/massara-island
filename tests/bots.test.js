// ボット島（tools/bots.mjs）の検証：数・再現性・rules.js の決まり・power・名前・SQL・戦闘が最後まで走ること
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as G from '../rules.js';
import { snapshot, createBattle, canDeploy, run, summary, isOver, MAX_TICKS, DEF_MAX } from '../battle.js';
import { makeBots, toSeedSql, toUnseedSql, toUpdateSql, toFixedSql } from '../tools/bots.mjs';
import { ARMIES, rate } from '../tools/botbal.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const bots = makeBots();
const clone = o => JSON.parse(JSON.stringify(o));

test('ボット島は30個できる', () => {
  assert.equal(bots.length, 30);
  assert.equal(new Set(bots.map(b => b.id)).size, 30);
  for (const b of bots) assert.match(b.id, /^[0-9a-f-]{36}$/); // サーバーが受け付ける id の形
});

test('種が同じなら同じ結果、違えば違う結果になる', () => {
  assert.deepEqual(makeBots(20261204), bots);
  assert.equal(toSeedSql(makeBots(20261204)), toSeedSql(bots));
  assert.notDeepEqual(makeBots(1).map(b => b.st), bots.map(b => b.st));
});

test('名前は30個すべて違い、サーバーの名前の決まり（12字以内・<>や制御文字なし）に合う', () => {
  const names = bots.map(b => b.name);
  assert.equal(new Set(names).size, 30);
  for (const n of names) {
    assert.ok(n.length >= 1 && n.length <= 12, n);
    assert.equal(n, n.replace(/[\u0000-\u001f<>]/g, '').trim(), n);
    assert.doesNotMatch(n, /\p{Extended_Pictographic}/u, '絵文字は使わない: ' + n);
  }
  // ひらがな・カタカナ・漢字・ローマ字が混ざっている
  const all = names.join('');
  assert.match(all, /\p{Script=Hiragana}/u); assert.match(all, /\p{Script=Katakana}/u);
  assert.match(all, /\p{Script=Han}/u); assert.match(all, /[A-Za-z]/);
});

// rules.js の決まりに合っているか（生成器とは別に、状態だけを見て確かめる）
function problems(bot) {
  const p = [], st = bot.st, T = G.genIsland(st.seed), tag = bot.name + ': ';
  const bad = m => p.push(tag + m);
  const before = JSON.stringify(st);
  if (JSON.stringify(G.migrate(clone(st))) !== before) bad('migrate で形が変わる');
  if (!Number.isInteger(st.seed)) bad('seed が整数でない');
  if (!(st.lv >= 0 && st.lv < G.LV.length)) bad('開拓レベルが範囲外');
  if (st.name !== bot.name) bad('st.name と name が違う');
  if (st.bot !== true) bad('ボットの印がない');
  // 建物
  const seen = new Set(); let stores = 0, huts = 0;
  const capAt = () => 50 + 100 * stores; // 建てた時点の素材の上限（倉庫は建てた順に効く）
  st.blds.forEach((b, i) => {
    const d = G.BD[b.t];
    if (!d) return bad('知らない建物 ' + b.t);
    if (!(Number.isInteger(b.k) && b.k >= 0 && b.k < G.N * G.N)) return bad('場所が範囲外');
    if (seen.has(b.k)) bad('重ね置き k=' + b.k); seen.add(b.k);
    if (!G.isOpen(st, b.k)) bad('霧の上 k=' + b.k + ' ' + b.t);
    if (!G.isLand(T[b.k])) bad('水の上 k=' + b.k);
    if (T[b.k] !== 'grass' && G.amt(st, T, b.k, 0) > 0 && !(st.t[b.k] && st.t[b.k][0] === 0)) bad('木や岩の残る場所 k=' + b.k);
    if (d.shore && !G.nb(b.k).some(j => !G.isLand(T[j]))) bad('漁師小屋が水辺でない');
    if (d.lv && st.lv < d.lv) bad(b.t + ' は開拓レベル' + d.lv + 'が要る');
    if (d.hide) { if (b.t === 'hut') { huts++; if (b.k !== G.HOME || i !== 0) bad('小屋の位置'); } else if (!(b.t === 'onsen' && G.count(st, 'mine') > 0)) bad('作れない建物 ' + b.t); }
    for (const [r, n] of Object.entries(d.cost)) if (n > capAt()) bad(b.t + ' の費用が上限を超える');
    if (b.t === 'store') stores++;
    if (b.t === 'barracks' && !(b.train in G.TROOPS)) bad('兵舎の育てる兵が不正');
  });
  if (huts !== 1) bad('小屋が1つでない');
  for (let l = 1; l <= st.lv; l++) for (const n of Object.values(G.LV[l].c)) if (n > 50 + 100 * G.count(st, 'store')) bad('開拓の費用が上限を超える');
  // 村人
  if (st.v.length < 2 || st.v.length > G.homes(st)) bad('村人 ' + st.v.length + ' が家(' + G.homes(st) + ')に合わない');
  if (new Set(st.v).size !== st.v.length) bad('村人の名前がかぶる');
  if (G.rates(st).f < 0) bad('食料が毎分マイナス（村人が家出する）');
  // 素材（上限の2〜8割）
  const C = G.cap(st);
  for (const r of ['w', 's', 'f', 'i']) {
    if (!Number.isInteger(st.r[r]) || st.r[r] < 0 || st.r[r] > C) bad('素材 ' + r + ' が範囲外');
    if (st.r[r] < Math.floor(C * .2) || st.r[r] > Math.ceil(C * .8)) bad('素材 ' + r + ' が上限の2〜8割でない');
  }
  if (!(st.r.e >= 0 && st.r.e <= G.ecap(st))) bad('エネルギーが範囲外');
  // 兵と隊長
  for (const u of Object.keys(G.TROOPS)) if (!Number.isInteger(st.troops[u]) || st.troops[u] < 0) bad('兵の数が不正');
  const starter = st.captain ? G.STARTER_TROOPS.mars : 0;
  if (!G.count(st, 'barracks') && G.army(st) > starter) bad('兵舎が無いのに兵が増えている');
  if (st.captain !== null && !(st.captain in G.CAPTAINS)) bad('隊長が不正');
  if ((st.captain ? 1 : 0) !== st.g0) bad('g0 と隊長が合わない');
  // 数値と記録
  if (bot.power !== G.total(st)) bad('power が total と違う');
  if (bot.ver !== 1) bad('ver が1でない');
  if (!(bot.trophies >= 0 && bot.trophies <= 900)) bad('トロフィーが範囲外');
  if (!/^bot:/.test(bot.secret_hash)) bad('secret_hash が bot: で始まらない');
  if (JSON.stringify(st).includes('NaN')) bad('NaN がある');
  return p;
}

test('すべての島が rules.js の決まりに合っている', () => {
  const all = bots.flatMap(problems);
  assert.deepEqual(all, []);
});

test('検査そのものが違反を見つけられる（重ね置き・霧・上限超え・兵舎なしの兵）', () => {
  const b0 = clone(bots.find(b => G.count(b.st, 'barracks') && b.st.lv >= 1));
  b0.st.blds.push({ t: 'house', k: b0.st.blds[1].k });
  assert.ok(problems(b0).some(m => m.includes('重ね置き')));
  const b1 = clone(bots[0]); b1.st.blds.push({ t: 'house', k: 0 });
  assert.ok(problems(b1).some(m => m.includes('霧')));
  const b2 = clone(bots[0]); b2.st.r.w = G.cap(b2.st) + 1;
  assert.ok(problems(b2).some(m => m.includes('素材 w')));
  const b3 = clone(bots[0]); b3.st.blds = b3.st.blds.filter(b => b.t !== 'barracks'); b3.st.troops.mars = 40;
  assert.ok(problems(b3).some(m => m.includes('兵舎が無い')));
});

test('ボットの印は migrate を通しても消えない', () => {
  for (const b of bots) assert.equal(G.migrate(clone(b.st)).bot, true);
});

test('強さに広い幅があり、トロフィーは強さとだいたい合う', () => {
  const ps = bots.map(b => b.power).sort((a, b) => a - b);
  assert.ok(ps[0] >= 30 && ps[0] < 80, '最弱 ' + ps[0]); assert.ok(ps[29] >= 400 && ps[29] <= 900, '最強 ' + ps[29]);
  const tr = bots.map(b => b.trophies);
  assert.ok(Math.min(...tr) <= 50 && Math.max(...tr) >= 650 && Math.max(...tr) <= 900);
  // 順位の相関（強い島ほどトロフィーが多い）
  const rank = a => a.map(v => a.filter(x => x < v).length);
  const rp = rank(bots.map(b => b.power)), rt = rank(tr), n = 30;
  const rho = 1 - 6 * rp.reduce((a, r, i) => a + (r - rt[i]) ** 2, 0) / (n * (n * n - 1));
  assert.ok(rho > 0.7 && rho < 1, '順位相関 ' + rho.toFixed(3)); // 合っているが、完全一致ではない（トロフィーにぶれがある）
  // 少数の強い島＋多数の中くらい
  assert.ok(tr.filter(t => t >= 650).length <= 7, '強い島が多すぎる');
  assert.ok(tr.filter(t => t >= 150 && t < 650).length >= 12, '中くらいの島が少ない');
});

test('建て方の癖・開拓・隊長・保護・last_seen にばらつきがある', () => {
  assert.deepEqual([...new Set(bots.map(b => b.style))].sort(), ['army', 'eco', 'mix', 'mur']);
  assert.ok(new Set(bots.map(b => b.st.lv)).size === 4, '開拓レベルが4種そろう');
  assert.ok(new Set(bots.map(b => b.st.seed)).size === 30, '島の形（seed）がすべて違う');
  const caps = bots.map(b => b.st.captain);
  for (const k of Object.keys(G.CAPTAINS)) assert.ok(caps.includes(k), '隊長 ' + k + ' がいない');
  assert.ok(caps.includes(null), '隊長なしの島もある');
  const walls = s => bots.filter(b => b.style === s).map(b => G.count(b.st, 'wall') + G.count(b.st, 'tower'));
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(mean(walls('mur')) > 1.5 * mean(walls('eco')), '守り重視は城壁とスペクラが多い');
  const troops = s => bots.filter(b => b.style === s).map(b => G.army(b.st));
  assert.ok(mean(troops('army')) > 1.5 * mean(troops('eco')), '兵重視は兵が多い');
  const prot = bots.filter(b => b.shieldMin > 0);
  assert.ok(prot.length >= 3 && prot.length <= 8, '保護中の島は一部だけ');
  for (const b of prot) assert.ok(b.shieldMin >= 10 && b.shieldMin <= 240);
  for (const b of bots) assert.ok(b.lastSeenMin >= 1 && b.lastSeenMin <= 7 * 24 * 60);
  assert.ok(Math.max(...bots.map(b => b.lastSeenMin)) > 3 * 24 * 60 && Math.min(...bots.map(b => b.lastSeenMin)) < 6 * 60);
});

test('SQL：30行・誰もログインできない値・重複しない・st が一致・消す用は印だけを対象にする', () => {
  const sql = toSeedSql(bots), un = toUnseedSql();
  assert.equal(readFileSync(join(root, 'supabase/seed_bots.sql'), 'utf8'), sql, 'seed_bots.sql が生成器の出力と違う（node tools/bots.mjs で作り直す）');
  assert.equal(readFileSync(join(root, 'supabase/unseed_bots.sql'), 'utf8'), un, 'unseed_bots.sql が生成器の出力と違う');
  assert.match(sql, /insert into isl_players/i);
  assert.match(sql, /on conflict \(id\) do nothing/i);
  assert.equal((sql.match(/'bot:[0-9a-f]+'/g) || []).length, 30);
  for (const b of bots) assert.ok(!/^[0-9a-f]{64}$/.test(b.secret_hash)); // sha256 の形とは一致しえない
  const js = [...sql.matchAll(/\$bot\$(.*?)\$bot\$::jsonb/gs)].map(m => JSON.parse(m[1]));
  assert.equal(js.length, 30);
  js.forEach((st, i) => assert.deepEqual(st, bots[i].st));
  assert.ok(!/\bupdate\b|\bdelete\b|\bdrop\b|\btruncate\b/i.test(sql));
  // 更新用（本番に流す前提：ボットの印のある行だけ、st・power・ver だけを更新する。入れる・消すはしない）
  const up = toUpdateSql(bots);
  assert.equal(existsSync(join(root, 'supabase/update_bots.sql')), false, '昔の update_bots.sql は廃止（今の更新用は update_bots_fixed.sql だけ）');
  assert.ok(readFileSync(join(root, 'supabase/update_bots_fixed.sql'), 'utf8').includes(up), 'update_bots_fixed.sql に今の更新の中身が入っていない');
  const upd = up.split('\n').filter(l => /^update isl_players/i.test(l));
  assert.equal(upd.length, 30);
  for (const l of upd) { assert.match(l, /st @> '\{"bot": true\}'::jsonb/); assert.match(l, /ver = ver \+ 1/); assert.match(l, /where id = '/); }
  const upCode = up.split('\n').filter(l => !l.startsWith('--')).join('\n').replace(/\$bot\$.*?\$bot\$/gs, '');
  assert.ok(!/\binsert\b|\bdelete\b|\bdrop\b|\btruncate\b|isl_battles|isl_raids|shield_until|last_seen|trophies|secret_hash|battle_until/i.test(upCode));
  const ujs = [...up.matchAll(/\$bot\$(.*?)\$bot\$::jsonb/gs)].map(m => JSON.parse(m[1]));
  assert.equal(ujs.length, 30); ujs.forEach((st, i) => assert.deepEqual(st, bots[i].st));
  // 消す用
  assert.match(un, /delete from isl_battles/i); assert.match(un, /delete from isl_raids/i); assert.match(un, /delete from isl_players/i);
  assert.equal((un.match(/\{"bot": ?true\}/g) || []).length >= 3, true);
  assert.ok(!/delete from isl_players\s*;/i.test(un) && !/truncate/i.test(un));
});

// 普通の攻め（兵22人＋隊長）を海辺から出して、最後まで走らせる
const ARMY = { troops: { mars: 10, diana: 6, inf: 6 }, cap: 'jupiter' };
function spots(b, u, near, n) {
  const nx = near % G.N, nz = near / G.N | 0, r = [];
  for (let k = 0; k < G.N * G.N; k++) if (canDeploy(b, u, k)) r.push(k);
  r.sort((a, c) => ((a % G.N - nx) ** 2 + ((a / G.N | 0) - nz) ** 2) - ((c % G.N - nx) ** 2 + ((c / G.N | 0) - nz) ** 2) || a - c);
  return r.slice(0, n);
}
function attack(bot, seed) {
  const snap = snapshot(bot.st, G.genIsland(bot.st.seed));
  const b0 = createBattle(snap, seed, clone(ARMY)), cmds = [];
  spots(b0, 'mars', G.HOME, 10).forEach((k, i) => cmds.push({ c: i, a: 'put', u: 'mars', k }));
  spots(b0, 'diana', G.HOME, 6).forEach((k, i) => cmds.push({ c: 20 + i, a: 'put', u: 'diana', k }));
  spots(b0, 'inf', G.HOME, 6).forEach((k, i) => cmds.push({ c: 30 + i, a: 'put', u: 'inf', k }));
  cmds.push({ c: 40, a: 'put', u: 'jupiter', k: spots(b0, 'jupiter', G.HOME, 1)[0] });
  return run(snap, seed, clone(ARMY), cmds);
}

test('戦闘シミュレーション：弱い島から強い島まで、止まらずに最後まで走る', () => {
  const byPower = [...bots].sort((a, b) => a.power - b.power);
  const pick = [0, 4, 9, 14, 19, 24, 27, 29].map(i => byPower[i]);
  const pcts = [];
  for (const bot of pick) {
    const b = attack(bot, 12345);
    assert.ok(isOver(b), bot.name + ' が終わらない');
    assert.ok(b.tick <= MAX_TICKS, bot.name);
    const s = summary(b);
    assert.ok(s.pct >= 0 && s.pct <= 100, bot.name);
    pcts.push(s.pct);
    assert.deepEqual(summary(attack(bot, 12345)), s, bot.name + ' で結果が毎回同じでない');
  }
  assert.equal(pcts.length, 8);
});

test('戦闘シミュレーション：30島すべてで例外なく終わる', () => {
  for (const bot of bots) assert.ok(isOver(attack(bot, 777)), bot.name);
});

test('ボット島は時間が進んでも兵が増えない（本物の島は増える）', () => {
  const T8 = 8 * 60 * 60e3;
  for (const bot of bots) {
    const st = clone(bot.st), T = G.genIsland(st.seed), v0 = st.v.length, t0 = G.total(st);
    G.settle(st, T, st.last + T8, () => .99); // 事件の起きない乱数
    assert.deepEqual(st.troops, bot.st.troops, bot.name + ' の兵が増えた');
    for (const r of ['w', 's', 'f', 'i']) assert.ok(st.r[r] >= 0 && st.r[r] <= G.cap(st), bot.name);
    const dv = st.v.length - v0; // 総合力の増えは、村人が増えた分（1人5＋防衛の端数）だけ
    assert.ok(G.total(st) - t0 >= 0 && G.total(st) - t0 <= 5 * dv + Math.ceil(.3 * dv) + 1, bot.name + ' の総合力が村人以外で動いた');
  }
  // 対照：印を外した同じ島は、兵舎があれば兵が増える
  const b = bots.find(x => G.count(x.st, 'barracks') && G.army(x.st) > 20), st = clone(b.st); delete st.bot;
  G.settle(st, G.genIsland(st.seed), st.last + T8, () => .99);
  assert.ok(G.army(st) > G.army(b.st), '対照が増えない');
});

// ---- 強さの階段（tools/botbal.mjs の戦闘シミュレーション。総合力の低い順に並べて見る） ----
const FAST = { seeds: [11], anchors: [G.HOME, G.N * 13 + 2, G.N * 13 + 23] }; // 中心・西・東から攻める
const ladder = [...bots].sort((a, b) => a.power - b.power).map(b => ({ b, ...Object.fromEntries(['starter', 'small', 'normal', 'big'].map(k => [k, rate(b, ARMIES[k], FAST)])) }));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

test('階段：新規の島（兵3+隊長）は、弱い島には勝て、強い島には勝てない', () => {
  const w = ladder.map(x => x.starter.win);
  assert.ok(mean(w.slice(0, 6)) >= .8, '弱い6島の勝率 ' + mean(w.slice(0, 6)));
  assert.ok(w.slice(0, 6).filter(v => v >= .99).length >= 3, '弱い島は確実に勝てる');
  const beatable = w.filter(v => v >= .5).length;
  assert.ok(beatable >= 6 && beatable <= 12, '新規が勝てる島の数 ' + beatable);
  assert.ok(w.slice(15).every(v => v <= .2), '総合力の上位15島は新規では勝てない');
  assert.ok(w.slice(5, 12).filter(v => v > 0 && v < 1).length >= 1, '勝ったり負けたりの島が途中にある');
});

test('階段：兵を10人に育てれば中くらいの島に勝て、普通の攻め（兵22+隊長）でも強い島は厳しい', () => {
  const sm = ladder.map(x => x.small.win), nm = ladder.map(x => x.normal.win), bg = ladder.map(x => x.big.win);
  assert.ok(mean(sm.slice(0, 9)) >= .9, '兵10で下位9島 ' + mean(sm.slice(0, 9)));
  assert.ok(sm.slice(9, 20).some(v => v > 0 && v < 1), '兵10だと勝ったり負けたりの島が中ほどにある');
  assert.ok(mean(sm.slice(20)) <= .3, '兵10で上位10島 ' + mean(sm.slice(20)));
  assert.ok(nm.filter(v => v >= .99).length <= 18, '兵22でも確実に勝てる島が多すぎる ' + nm.filter(v => v >= .99).length);
  assert.ok(mean(nm.slice(-5)) <= .3, '兵22で最強5島 ' + mean(nm.slice(-5)));
  assert.ok(mean(nm.slice(0, 15)) >= .85, '兵22で下位15島 ' + mean(nm.slice(0, 15)));
  assert.ok(mean(bg.slice(-3)) <= .7, '兵40でも最強3島は楽ではない ' + mean(bg.slice(-3)));
  assert.ok(mean(bg.slice(0, 20)) >= .9, '兵40なら下位20島は勝てる ' + mean(bg.slice(0, 20)));
});

test('階段：総合力が高い島ほど壊しにくい（三分割で段になり、順位相関も強い）', () => {
  for (const k of ['starter', 'small', 'normal']) {
    const p = ladder.map(x => x[k].pct), t = [mean(p.slice(0, 10)), mean(p.slice(10, 20)), mean(p.slice(20))];
    assert.ok(t[0] > t[1] && t[1] > t[2] && t[0] - t[2] >= 25, k + ' の段 ' + t.map(Math.round));
  }
  const rank = a => a.map(v => a.filter(x => x < v).length + (a.filter(x => x === v).length - 1) / 2);
  const rp = rank(ladder.map(x => x.starter.pct)), rq = ladder.map((_, i) => i), n = 30;
  const rho = 1 - 6 * rp.reduce((a, r, i) => a + (r - (n - 1 - rq[i])) ** 2, 0) / (n * (n * n - 1));
  assert.ok(rho > .7, '総合力の低い順と壊しやすさの順位相関 ' + rho.toFixed(2));
});

test('階段：守備兵は DEF_MAX（30）までしか出ないので、強い島は兵の数でなく塔と城壁で固める', () => {
  const top = ladder.slice(-8).map(x => x.b.st);
  assert.ok(mean(top.map(st => G.count(st, 'tower'))) >= 6, '上位8島のスペクラ');
  assert.ok(mean(top.map(st => G.count(st, 'wall'))) >= 10, '上位8島のムールス');
  assert.ok(top.every(st => Math.min(30, G.army(st)) >= 20), '上位8島の守備兵');
});

test('守備兵は、兵の数（上限 DEF_MAX）どおりに全員が出てくる（小屋を建物でふさがない）', () => {
  for (const bot of bots) {
    const b = createBattle(snapshot(bot.st, G.genIsland(bot.st.seed)), 1, { troops: {} });
    assert.equal(b.units.filter(u => u.side === 'def').length, Math.min(DEF_MAX, G.army(bot.st)), bot.name);
  }
});

test('固定の島への更新SQL：update_bots_fixed.sql は生成器の出力と同じで、ボットの印のある行の st・power・ver だけを更新する', () => {
  const sql = toFixedSql(bots);
  assert.equal(readFileSync(join(root, 'supabase/update_bots_fixed.sql'), 'utf8'), sql, 'update_bots_fixed.sql が生成器の出力と違う（node tools/bots.mjs で作り直す）');
  assert.match(sql, /固定の島/);
  assert.match(sql, /isl_battles where done = false/); assert.match(sql, /> 78/);
  const rows = sql.split('\n').filter(l => /^update isl_players/i.test(l));
  assert.equal(rows.length, 30);
  for (const l of rows) assert.match(l, /st @> '\{"bot": true\}'::jsonb/);
  const js = [...sql.matchAll(/\$bot\$(.*?)\$bot\$::jsonb/gs)].map(m => JSON.parse(m[1]));
  js.forEach((st, i) => { assert.deepEqual(st, bots[i].st); for (const b of st.blds) assert.equal(G.genIsland(st.seed)[b.k], 'grass', b.t); });
});
