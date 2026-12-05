// ボット島の強さの確認：各ボット島に、いくつかの兵の構成で攻めたときの勝率（壊した割合50%以上）と略奪率を表にする。
// 使い方：node tools/botbal.mjs        （表を出す。時間は数十秒）
// 攻め方は単純（海辺から、島の東西南北と中心に近い場所を選んで全部出す）。上手な人はもう少し勝てる。
import { fileURLToPath } from 'node:url';
import * as G from '../rules.js';
import { snapshot, createBattle, canDeploy, run, summary, applyResult } from '../battle.js';
import { makeBots } from './bots.mjs';

const clone = o => JSON.parse(JSON.stringify(o));
// 攻める側の構成。starter＝初回ガチャ直後（レギオナリウス3人＋隊長。隊長は3種を均等に試す）
export const ARMIES = {
  starter: { label: '初回直後 (兵3+隊長)', troops: { mars: 3, diana: 0, inf: 0 }, caps: ['jupiter', 'neptune', 'hayabusa'] },
  small: { label: '育てた (兵10+隊長)', troops: { mars: 5, diana: 3, inf: 2 }, caps: ['jupiter', 'neptune', 'hayabusa'] },
  normal: { label: '普通 (兵22+隊長)', troops: { mars: 10, diana: 6, inf: 6 }, caps: ['jupiter'] },
  big: { label: '鍛えた (兵40+隊長)', troops: { mars: 20, diana: 10, inf: 10 }, caps: ['jupiter'] }
};
export const ANCHORS = [G.HOME, G.N * 13 + 2, G.N * 13 + 23, G.N * 2 + 13, G.N * 23 + 13]; // 中心・西・東・北・南の海辺を狙う

function spots(b, u, near, n) {
  const nx = near % G.N, nz = near / G.N | 0, r = [];
  for (let k = 0; k < G.N * G.N; k++) if (canDeploy(b, u, k)) r.push(k);
  r.sort((a, c) => ((a % G.N - nx) ** 2 + ((a / G.N | 0) - nz) ** 2) - ((c % G.N - nx) ** 2 + ((c / G.N | 0) - nz) ** 2) || a - c);
  return r.slice(0, n);
}

// 1回の戦い。結果の summary と、略奪（applyResult の loot）を返す
export function attackOnce(botSt, army, cap, anchor, seed) {
  const snap = snapshot(botSt, G.genIsland(botSt.seed));
  const a = { troops: clone(army.troops), cap };
  const b0 = createBattle(snap, seed, clone(a)), cmds = [];
  let c = 0;
  for (const u of ['mars', 'diana', 'inf']) for (const k of spots(b0, u, anchor, a.troops[u])) cmds.push({ c: c++, a: 'put', u, k });
  if (cap) { const k = spots(b0, cap, anchor, 1)[0]; if (k !== undefined) cmds.push({ c: c + 1, a: 'put', u: cap, k }); }
  const sum = summary(run(snap, seed, clone(a), cmds));
  const att = G.newState(1, 'x'), def = clone(botSt);
  const before = ['w', 's', 'f', 'i'].reduce((t, r) => t + def.r[r], 0);
  const res = applyResult(att, def, sum, () => 0, 0);
  const got = Object.values(res.loot).reduce((t, n) => t + n, 0);
  return { pct: sum.pct, win: sum.pct >= 50, loot: before ? got / before : 0 };
}

// ボット1島ぶんの集計：{ win: 勝率(0-1), pct: 平均の壊した割合, loot: 平均の略奪率 }
export function rate(bot, army, { seeds = [11, 22], anchors = ANCHORS } = {}) {
  let n = 0, w = 0, p = 0, l = 0;
  for (const cap of army.caps) for (const an of anchors) for (const sd of seeds) {
    const r = attackOnce(bot.st, army, cap, an, sd); n++; w += r.win ? 1 : 0; p += r.pct; l += r.loot;
  }
  return { win: w / n, pct: p / n, loot: l / n };
}

export function table(bots) {
  const rows = [...bots].sort((a, b) => a.power - b.power).map(b => ({ b, r: Object.fromEntries(Object.keys(ARMIES).map(k => [k, rate(b, ARMIES[k])])) }));
  return rows;
}
export const pc = v => String(Math.round(v * 100)).padStart(3) + '%';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const bots = makeBots();
  const rows = table(bots);
  console.log(['順', '島        ', '癖  ', '総合力', '兵', '守備兵', '壁', '塔', ...Object.values(ARMIES).map(a => a.label + ' 勝率/壊/略奪')].join(' | '));
  rows.forEach(({ b, r }, i) => {
    const st = b.st;
    console.log([String(i + 1).padStart(2), b.name.padEnd(10), b.style.padEnd(4), String(b.power).padStart(4), String(G.army(st)).padStart(3), String(Math.min(30, G.army(st))).padStart(3),
      String(G.count(st, 'wall')).padStart(2), String(G.count(st, 'tower')).padStart(2),
      ...Object.keys(ARMIES).map(k => pc(r[k].win) + ' ' + String(Math.round(r[k].pct)).padStart(3) + '% ' + pc(r[k].loot))].join(' | '));
  });
  for (const k of Object.keys(ARMIES)) {
    const w = rows.map(x => x.r[k].win);
    const never = w.filter(v => v === 0).length, always = w.filter(v => v >= .99).length, mid = w.length - never - always;
    console.log(`${ARMIES[k].label}: 平均勝率 ${pc(w.reduce((a, b) => a + b, 0) / w.length)} / 勝てない(0%) ${never}島 / 必勝(100%) ${always}島 / 中間 ${mid}島`);
  }
}
