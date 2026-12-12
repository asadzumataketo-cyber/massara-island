// 撮影と確認のための偽のサーバー（本番の Supabase にはつながない）。島の Edge Function と同じ形の返事を、
// rules.js・battle.js とボット島の生成器（bots.mjs）で作る。自分の島は「中堅」のボット島、攻め先は「上位」のボット島。
import * as G from '../rules.js';
import * as B from '../battle.js';
import { makeBots } from './bots.mjs';

const bots = makeBots();
const pick = band => bots.find(b => b.band === band && !b.shieldMin);
export const me = JSON.parse(JSON.stringify(pick('中堅')));
let foe = JSON.parse(JSON.stringify(pick('上位')));
// 攻め先を名前で選ぶ。battle-check は、戦闘の最初のカメラ（390×664）で画面の真ん中あたりに置ける岸が多く、家のある島を使う
// （島の形は全員同じ固定の島。岸の空き具合は建物の置き方で変わる）
export const setFoe = name => { foe = JSON.parse(JSON.stringify(bots.find(o => o.name === name))); };
me.st.g0 = 1; if (!me.st.captain) me.st.captain = 'jupiter'; me.st.capRest = 0;
me.st.troops = { mars: 12, diana: 8, inf: 6 }; me.st.r.e = 60; me.st.c = 1280; me.st.log = [];
const now0 = Date.now();
me.st.last = now0;
const view = row => {
  const st = row.st, now = Date.now();
  return { id: row.id, name: row.name, st: { ...st, army: G.army(st) }, now, rates: G.rates(st), cap: G.cap(st), ecap: G.ecap(st), total: G.total(st), homes: G.homes(st), def: G.defense(st), workers: G.workers(st), trophies: row.trophies, shield: 0, troops: st.troops, captain: st.captain, capRest: st.capRest, g0: st.g0 };
};
let battle = null, forceWin = false;
export const setWin = w => { forceWin = w; }; // forceWin：勝ちの結果画面を撮るため、撮影の時だけ壊した割合を72%として返す
export function api(body) {
  const a = body.act;
  if (a === 'gather') { // 木・岩・鉱石だけ、本物のサーバーと同じ決まりで1ずつ取る（釣りは省く）
    const T = G.genIsland(me.st.seed), now = Date.now(), got = { w: 0, s: 0, f: 0, i: 0 };
    for (const k of (body.ks || []).slice(0, 20)) {
      const ty = T[k], r = ty === 'forest' ? 'w' : ty === 'rock' ? 's' : ty === 'ore' ? 'i' : null;
      if (!r || !G.isOpen(me.st, k) || me.st.blds.some(b => b.k === k)) continue;
      const n = G.amt(me.st, T, k, now); if (n <= 0 || me.st.r[r] >= G.cap(me.st)) continue;
      me.st.t[k] = [n - 1, n - 1 <= 0 ? now + G.REGROW_MS[ty] : 0]; me.st.r[r]++; got[r]++;
    }
    return { ...view(me), out: { got, miss: 0 } };
  }
  if (a === 'state') { me.st = G.migrateBlds(me.st); return view(me); } // 本物のサーバーの load と同じく、昔の島の形の建物を固定の島の草地へ移す
  if (a === 'battle_start') {
    const T = G.genIsland(foe.st.seed), snap = B.snapshot(foe.st, T), army = { troops: { ...me.st.troops }, cap: me.st.captain };
    battle = { snap, seed: 12345, army };
    return { bid: '00000000-0000-4000-8000-000000000001', seed: 12345, snap, army, endsAt: Date.now() + 150e3 };
  }
  if (a === 'battle_end') {
    const sum = B.summary(B.run(battle.snap, battle.seed, battle.army, body.cmds || [])); if (forceWin) sum.pct = 72;
    const loot = sum.pct >= 50 ? { w: 120, s: 80, f: 40 } : { w: 30 };
    return { ...view(me), out: { pct: sum.pct, loot, burnt: sum.pct >= 50 ? '倉庫' : null, lost: sum.lost, trophies: { att: sum.pct >= 50 ? 24 : -8, def: 0 }, ext: sum.ext } };
  }
  // 建てる・壊す：撮影と確認のため、島の状態に反映するだけ（素材の支払い・ルールの判定は本物のサーバーの役目）
  if (a === 'build') { me.st.blds.push({ t: body.t, k: body.k }); return view(me); }
  if (a === 'demolish') { me.st.blds = me.st.blds.filter(b => b.k !== body.k); return view(me); }
  return view(me);
}

