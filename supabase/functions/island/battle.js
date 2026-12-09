// 戦闘の共有ロジック（画面とサーバーで同じバイト列を使う）
// 注意: 標準の平方根関数や三角関数は使わない（端末差で結果がずれないように整数だけで求める）
// 座標は 1/100 タイル単位の整数。タイル k の中心は x=(k%N)*100+50, z=(k/N|0)*100+50。
// 順序は配列の並びとタイル番号だけで決める（オブジェクトの鍵を順に回さない）。
import { N, rng, isLand, nb, cap, addLog, BD, RES } from './rules.js';

export const TICK_HZ = 10;
export const SCOUT_TICKS = 300;  // 偵察30秒（誰も動かない）
export const BATTLE_TICKS = 900; // 戦闘90秒（最初の put か偵察の終わりの早いほうから数える）
export const EXT_TICKS = 300;    // 締め切り後の増援（延長）30秒。1回だけ
export const MAX_TICKS = SCOUT_TICKS + BATTLE_TICKS + EXT_TICKS; // 1戦の最長
export const MAX_CMDS = 900;   // run が読む指示の上限
export const MAX_FIELD = 60;   // 戦場に同時に出せる攻める側の数
export const DEF_MAX = 30;     // 小屋から出てくる守備兵の上限
const AGGRO = 500;             // 守備兵が攻める兵に気づく距離

// 0 以上の整数 n の平方根の切り捨て（ニュートン法の整数版）
export function isqrt(n) {
  if (n < 2) return n;
  let x = n;
  let y = Math.floor((x + 1) / 2);
  while (y < x) {
    x = y;
    y = Math.floor((x + Math.floor(n / x)) / 2);
  }
  return x;
}

const TK = ['mars', 'diana', 'inf'];             // 兵舎の兵
const CK = ['jupiter', 'neptune', 'hayabusa'];   // 隊長
// range・speed は 1/100 タイル、cd はコマ。air:1 は空の敵も撃てる。
// 癖：bird=狙いが外れる確率(%)、bolt=1コマごとに雷が自分に落ちる確率(1/1000)、fuel=飛べるコマ数
export const UNIT = {
  mars:     { hp: 135, dmg: 12, range: 120, speed: 8,  cd: 8,  move: 'land', prefer: 'any', weak: 1 },
  diana:    { hp: 75,  dmg: 10,  range: 350, speed: 7,  cd: 10, move: 'land', prefer: 'def', air: 1, bird: 20 },
  inf:      { hp: 65,  dmg: 6,  range: 120, speed: 11,  cd: 8,  move: 'land', prefer: 'any' },
  jupiter:  { hp: 440, dmg: 18, range: 200, speed: 7,  cd: 10, move: 'land', prefer: 'any', air: 1, aura: 300, boost: 25, bolt: 3, boltDmg: 60 },
  neptune:  { hp: 480, dmg: 22, range: 130, speed: 10, cd: 9,  move: 'sea',  prefer: 'any' },
  hayabusa: { hp: 280, dmg: 16, range: 150, speed: 14, cd: 8,  move: 'air',  prefer: 'any', fuel: 300 }
};
// 守り。air は空の敵への威力の倍率（見張り台は段階1の暫定で半分）。dmg の無いものは撃たない的。
export const DEFS = {
  tower: { hp: 300, dmg: 10, range: 400, cd: 8, air: 0.5 },
  wall:  { hp: 360 },
  hut:   { hp: 350 },
  house: { hp: 200 },
  lumber: { hp: 140 }, quarry: { hp: 180 }, farm: { hp: 120 }, fisher: { hp: 140 },
  store: { hp: 280 }, well: { hp: 160 }, hideout: { hp: 180 }, mine: { hp: 220 },
  barracks: { hp: 300 }, fulmen: { hp: 240 }, onsen: { hp: 180 },
  other: { hp: 150 }
};
const defOf = t => Object.hasOwn(DEFS, t) ? DEFS[t] : DEFS.other;
const cnt = n => (Number.isInteger(n) && n > 0 ? n : 0);
const cx = k => (k % N) * 100 + 50, cz = k => (k / N | 0) * 100 + 50;
const d2 = (ax, az, bx, bz) => (ax - bx) * (ax - bx) + (az - bz) * (az - bz);

// 守る側の状態から、戦闘に要るものだけを写す（地形も含める）
export function snapshot(defSt, T) {
  const tr = defSt.troops || {};
  return {
    T: T.slice(),
    blds: defSt.blds.map((o, i) => ({ i, t: o.t, k: o.k, hp: defOf(o.t).hp })),
    troops: { mars: cnt(tr.mars), diana: cnt(tr.diana), inf: cnt(tr.inf) }
  };
}

export function createBattle(snap, seed, army) {
  const a = army && typeof army === 'object' ? army : {};
  const tr = a.troops && typeof a.troops === 'object' ? a.troops : {};
  const b = {
    tick: 0, seed: seed | 0, T: snap.T, units: [], blds: [], fx: [], fallen: [],
    left: { mars: cnt(tr.mars), diana: cnt(tr.diana), inf: cnt(tr.inf), cap: CK.includes(a.cap) ? a.cap : null },
    quit: false, nid: 1, ver: 0,
    start: -1, ext: 0, clock: BATTLE_TICKS, scout: SCOUT_TICKS, // start=戦闘の時計が始まったコマ（-1 は偵察中）
    at: new Array(N * N).fill(-1),          // タイル → 立っている建物の番号
    dist: new Int16Array(N * N), prev: new Int16Array(N * N), q: new Int16Array(N * N)
  };
  for (const o of snap.blds) {
    const j = b.blds.length;
    b.blds.push({ i: o.i, t: o.t, k: o.k, hp: o.hp, max: o.hp, cd: 0 });
    if (o.hp > 0) b.at[o.k] = j;
  }
  spawnDefenders(b, snap.troops || {});
  return b;
}

// 守備兵は小屋（無ければ最初の建物）のまわりの空いた陸に、近い順に出てくる
function spawnDefenders(b, tr) {
  const want = [];
  for (const u of TK) for (let i = 0; i < cnt(tr[u]) && want.length < DEF_MAX; i++) want.push(u);
  if (!want.length || !b.blds.length) return;
  const home = (b.blds.find(o => o.t === 'hut') || b.blds[0]).k;
  b.dist.fill(-1); b.dist[home] = 0;
  const q = b.q; let h = 0, n = 0, w = 0; q[n++] = home;
  while (h < n && w < want.length) {
    const k = q[h++];
    for (const j of nb(k)) {
      if (b.dist[j] >= 0 || !isLand(b.T[j])) continue;
      b.dist[j] = b.dist[k] + 1; q[n++] = j;
      // 初期配置では建物を越えて空き地を探す。移動では越えない。
      if (b.at[j] < 0 && w < want.length) addUnit(b, want[w++], 'def', j);
    }
  }
}

function addUnit(b, u, side, k) {
  const U = UNIT[u], id = b.nid++;
  const o = { id, u, side, x: cx(k), z: cz(k), hp: U.hp, fly: U.move === 'air' ? 1 : 0, cd: 0, tile: k, tgt: -1, path: null, pi: 0, goal: -1, ver: -1 };
  o.R = rng(b.seed ^ Math.imul(id, 2654435761 | 0)); // 両陣営で同じ癖を適用する
  if (side === 'atk' && U.fuel) o.fuel = U.fuel;
  b.units.push(o);
  return o;
}

// 置ける場所：陸の兵は海に面した空いた陸、ネプトゥヌスは陸に面した海、空の兵は島のどこでも
export function canDeploy(b, u, k) {
  if (!Number.isInteger(k) || k < 0 || k >= N * N || !(TK.includes(u) || CK.includes(u))) return false;
  const T = b.T, mv = UNIT[u].move;
  if (mv === 'air') return isLand(T[k]);
  if (mv === 'sea') return T[k] === 'sea' && nb(k).some(j => isLand(T[j]));
  return isLand(T[k]) && b.at[k] < 0 && nb(k).some(j => T[j] === 'sea');
}

// 時計の表示用の値（残りコマ）を今のコマに合わせる
function clockUp(b) {
  if (b.start < 0) { b.scout = Math.max(0, SCOUT_TICKS - b.tick); b.clock = BATTLE_TICKS; return; }
  b.scout = 0; b.clock = Math.max(0, endTick(b) - b.tick);
}
const endTick = b => b.start + BATTLE_TICKS + (b.ext ? EXT_TICKS : 0);
const standing = b => b.blds.some(o => o.t !== 'wall' && o.hp > 0);

// 延長できるか：戦闘の時計が0になったそのコマで、まだ全部壊しておらず、撤退しておらず、手持ちの兵か隊長が残っている（1回だけ）
export function canExt(b) {
  const l = b.left;
  return !b.ext && !b.quit && b.start >= 0 && b.tick === b.start + BATTLE_TICKS && standing(b) && !!(l.mars || l.diana || l.inf || l.cap);
}

export function command(b, cmd) {
  if (!cmd || typeof cmd !== 'object' || cmd.c !== b.tick) return;
  if (cmd.a === 'ext') { if (canExt(b)) { b.ext = 1; clockUp(b); } return; }
  if (isOver(b)) return;
  const a = cmd.a, k = cmd.k;
  if (a === 'quit') { b.quit = true; return; }
  if (!Number.isInteger(k) || k < 0 || k >= N * N) return;
  if (a === 'put') {
    const u = cmd.u, troop = TK.includes(u);
    if (troop ? !(b.left[u] > 0) : !(CK.includes(u) && b.left.cap === u)) return;
    if (!canDeploy(b, u, k)) return;
    let on = 0;
    for (const x of b.units) if (x.side === 'atk') on++;
    if (on >= MAX_FIELD) return;
    if (troop) b.left[u]--; else b.left.cap = null;
    if (b.start < 0) { b.start = b.tick; clockUp(b); } // 最初の put で戦闘の時計が始まる
    addUnit(b, u, 'atk', k);
  } else if (a === 'go') {
    const c = b.units.find(x => x.side === 'atk' && CK.includes(x.u));
    if (c) order(b, c, k);
  }
}

// 幅優先探索。mode が 'sea' なら海と水も通れる。建物のあるタイルは通れない
function bfs(b, from, mode) {
  const T = b.T, dist = b.dist, prev = b.prev, q = b.q;
  dist.fill(-1); dist[from] = 0; prev[from] = -1;
  let h = 0, n = 0; q[n++] = from;
  while (h < n) {
    const k = q[h++];
    for (const j of nb(k)) {
      if (dist[j] >= 0 || b.at[j] >= 0) continue;
      const ty = T[j];
      if (!(isLand(ty) || (mode === 'sea' && (ty === 'sea' || ty === 'water')))) continue;
      dist[j] = dist[k] + 1; prev[j] = k; q[n++] = j;
    }
  }
}
// 建物のとなりで、たどり着けるいちばん近いタイル（同点はタイル番号の小さいほう）
function bestNb(b, k) {
  let best = -1;
  for (const j of nb(k)) {
    const d = b.dist[j];
    if (d < 0) continue;
    if (best < 0 || d < b.dist[best] || (d === b.dist[best] && j < best)) best = j;
  }
  return best;
}
function trace(b, k) {
  const p = [];
  for (let x = k; x !== -1; x = b.prev[x]) p.push(x);
  return p.reverse();
}
function rank(U, o) {
  if (U.prefer === 'def') return defOf(o.t).dmg ? 0 : 1;
  if (U.weak) return o.hp * 2 < o.max ? 0 : 1;   // 壊れかけに群がる
  return 0;
}

// 目標を選び直す。城壁より他の建物、次に好み、近さ、タイル番号の順。陸の兵は道の無い建物を選ばない
function retarget(b, u) {
  const U = UNIT[u.u], air = U.move === 'air';
  u.ver = b.ver; u.tgt = -1; u.path = null; u.pi = 0;
  if (!air) bfs(b, u.tile, U.move);
  let bw = 0, br = 0, bd = 0, bk = 0, bn = -1;
  for (let j = 0; j < b.blds.length; j++) {
    const o = b.blds[j];
    if (o.hp <= 0) continue;
    const w = o.t === 'wall' ? 1 : 0;
    if (air && w) continue;                     // 空の兵は城壁を相手にしない
    let d, n = -1;
    if (air) d = d2(u.x, u.z, cx(o.k), cz(o.k));
    else { n = bestNb(b, o.k); if (n < 0) continue; d = b.dist[n]; }
    const r = w ? 0 : rank(U, o);
    if (u.tgt < 0 || w < bw || (w === bw && (r < br || (r === br && (d < bd || (d === bd && o.k < bk)))))) {
      u.tgt = j; bw = w; br = r; bd = d; bk = o.k; bn = n;
    }
  }
  if (u.tgt >= 0 && !air) u.path = trace(b, bn);
}

// 隊長への指示：建物なら狙う、空き地ならそこへ向かう。たどり着けない指示は無視する
function order(b, u, k) {
  const U = UNIT[u.u], j = b.at[k];
  if (U.move === 'air') {
    if (j >= 0) { u.tgt = j; u.goal = -1; u.ver = b.ver; } else { u.goal = k; u.tgt = -1; }
    return;
  }
  bfs(b, u.tile, U.move);
  if (j >= 0) {
    const n = bestNb(b, k);
    if (n < 0) return;
    u.tgt = j; u.goal = -1; u.ver = b.ver; u.path = trace(b, n); u.pi = 0;
  } else {
    if (b.dist[k] < 0) return;
    u.goal = k; u.tgt = -1; u.path = trace(b, k); u.pi = 0;
  }
}

// (tx,tz) へ sp だけ近づく。着いたら true
function moveTo(u, tx, tz, sp) {
  const dx = tx - u.x, dz = tz - u.z, d = isqrt(dx * dx + dz * dz);
  if (d <= sp) { u.x = tx; u.z = tz; return true; }
  u.x += Math.trunc(dx * sp / d); u.z += Math.trunc(dz * sp / d);
  return false;
}
// 道に沿って進む。道が尽きていたら false
function walk(u, sp) {
  if (!u.path || u.pi >= u.path.length) return false;
  const k = u.path[u.pi];
  if (moveTo(u, cx(k), cz(k), sp)) { u.tile = k; u.pi++; }
  return true;
}

function hitBld(b, j, dmg, t) {
  const o = b.blds[j];
  o.hp -= dmg;
  b.fx.push({ t, x: cx(o.k), z: cz(o.k) });
  if (o.hp <= 0) { o.hp = 0; b.at[o.k] = -1; b.ver++; b.fx.push({ t: 'boom', x: cx(o.k), z: cz(o.k) }); }
}
function hitUnit(b, e, dmg, t) {
  e.hp -= dmg;
  b.fx.push({ t, x: e.x, z: e.z });
  if (e.hp <= 0) e.hp = 0;
}
// 射程内でいちばん近い相手の兵（同点は id の小さいほう＝配列の前）
function nearest(b, u, side, r, air) {
  let best = null, bd = 0;
  for (const e of b.units) {
    if (e.side !== side || e.hp <= 0 || (e.fly && !air)) continue;
    const d = d2(u.x, u.z, e.x, e.z);
    if (d <= r * r && (!best || d < bd)) { best = e; bd = d; }
  }
  return best;
}

function shoot(b, u, U, jup, e, j) {
  u.cd = U.cd;
  let dmg = U.dmg;
  const J = UNIT.jupiter;
  if (jup && jup.hp > 0 && jup !== u && d2(u.x, u.z, jup.x, jup.z) <= J.aura * J.aura) dmg = Math.trunc(dmg * (100 + J.boost) / 100);
  if (U.bird && (u.R() * 100 | 0) < U.bird) { // 鳥を見て狙いがそれる
    b.fx.push({ t: 'bird', x: e ? e.x : cx(b.blds[j].k), z: e ? e.z : cz(b.blds[j].k) });
    return;
  }
  const t = u.u === 'jupiter' ? 'bolt' : 'hit';
  if (e) hitUnit(b, e, dmg, t); else hitBld(b, j, dmg, t);
}

function actAtk(b, u, jup) {
  const U = UNIT[u.u];
  if (U.fuel && --u.fuel <= 0) { u.hp = 0; u.why = 'fuel'; b.fx.push({ t: 'fuel_out', x: u.x, z: u.z }); return; }
  if (U.bolt && (u.R() * 1000 | 0) < U.bolt) {  // 雷が自分に落ちる
    u.hp -= U.boltDmg; b.fx.push({ t: 'bolt_self', x: u.x, z: u.z });
    if (u.hp <= 0) { u.hp = 0; u.why = 'bolt'; return; }
  }
  if (u.cd > 0) u.cd--;
  const e = nearest(b, u, 'def', U.range, U.air);
  if (e) { if (u.cd === 0) shoot(b, u, U, jup, e, -1); return; }
  const sp = U.move === 'sea' && isLand(b.T[u.tile]) ? U.speed >> 1 : U.speed; // 陸では速さ半分
  if (u.goal >= 0) {
    const done = U.move === 'air' ? moveTo(u, cx(u.goal), cz(u.goal), sp) : !walk(u, sp);
    if (done) { if (U.move === 'air') u.tile = u.goal; u.goal = -1; u.ver = -1; }
    return;
  }
  if (u.tgt < 0 ? u.ver !== b.ver : b.blds[u.tgt].hp <= 0) retarget(b, u);
  if (u.tgt < 0) return;
  const o = b.blds[u.tgt], tx = cx(o.k), tz = cz(o.k);
  if (d2(u.x, u.z, tx, tz) <= U.range * U.range) { if (u.cd === 0) shoot(b, u, U, jup, null, u.tgt); return; }
  if (U.move === 'air') moveTo(u, tx, tz, sp); else walk(u, sp);
}

function actDef(b, u) {
  const U = UNIT[u.u];
  if (u.cd > 0) u.cd--;
  const e = nearest(b, u, 'atk', AGGRO, U.air);
  if (!e) return;
  if (d2(u.x, u.z, e.x, e.z) <= U.range * U.range) { if (u.cd === 0) shoot(b, u, U, null, e, -1); return; }
  // 守備兵も陸の通路を使う。対象タイルか地形の版が変わった時だけ探索する。
  const k = Math.floor(e.z / 100) * N + Math.floor(e.x / 100);
  if (u.chase !== k || u.chaseVer !== b.ver) {
    u.chase = k; u.chaseVer = b.ver;
    bfs(b, u.tile, 'land');
    const n = b.dist[k] >= 0 ? k : bestNb(b, k);
    u.path = n < 0 ? null : trace(b, n); u.pi = 0;
  }
  walk(u, U.speed);
}

export function step(b) {
  if (isOver(b)) return;
  b.fx = [];
  if (b.start < 0) {                            // 偵察中は誰も動かない
    if (b.tick < SCOUT_TICKS) { b.tick++; if (b.tick === SCOUT_TICKS) b.start = SCOUT_TICKS; clockUp(b); return; }
    b.start = b.tick;
  }
  const jup = b.units.find(u => u.side === 'atk' && u.u === 'jupiter' && u.hp > 0) || null;
  for (const u of b.units) {
    if (u.hp <= 0) continue;
    if (u.side === 'atk') actAtk(b, u, jup); else actDef(b, u);
  }
  for (const o of b.blds) {                     // 見張り台
    const D = defOf(o.t);
    if (!D.dmg || o.hp <= 0) continue;
    if (o.cd > 0) o.cd--;
    if (o.cd > 0) continue;
    const e = nearest(b, { x: cx(o.k), z: cz(o.k) }, 'atk', D.range, D.air > 0);
    if (e) { o.cd = D.cd; hitUnit(b, e, e.fly ? Math.trunc(D.dmg * D.air) : D.dmg, 'hit'); }
  }
  if (b.units.some(u => u.hp <= 0)) {
    for (const u of b.units) if (u.hp <= 0) b.fallen.push({ id: u.id, u: u.u, side: u.side, why: u.why || 'down' });
    b.units = b.units.filter(u => u.hp > 0);
  }
  b.tick++;
  clockUp(b);
}

// 終わり：時間切れ・撤退・城壁以外の建物が全部壊れた・攻める側が全滅して手持ちも0
export function isOver(b) {
  if (b.quit || b.tick >= MAX_TICKS || (b.start >= 0 && b.tick >= endTick(b))) return true;
  if (!standing(b)) return true;
  const l = b.left;
  return !b.units.some(u => u.side === 'atk') && !l.mars && !l.diana && !l.inf && !l.cap;
}

// サーバー用：記録された指示をコマ順に当てながら最後まで進める（指示は先頭から MAX_CMDS 件まで）
// 各コマで先に指示を当ててから終わりを判定する（時計0のコマの ext を受けるため）
export function run(snap, seed, army, cmds) {
  const b = createBattle(snap, seed, army), by = [];
  const list = Array.isArray(cmds) ? cmds.slice(0, MAX_CMDS) : [];
  for (const c of list) {
    if (!c || typeof c !== 'object' || !Number.isInteger(c.c) || c.c < 0 || c.c >= MAX_TICKS) continue;
    (by[c.c] || (by[c.c] = [])).push(c);
  }
  for (;;) {
    const l = by[b.tick];
    if (l) for (const c of l) command(b, c);
    if (isOver(b)) return b;
    step(b);
  }
}

// ---- 結果の計算と、最新の状態への反映 ----
const zero = () => ({ mars: 0, diana: 0, inf: 0 });

// 戦闘の結果。壊した割合は城壁を除く建物の最大hpに対する減った分（終わりの判定と同じく城壁は数えない）
export function summary(b) {
  let total = 0, lostHp = 0;
  for (const o of b.blds) {
    if (o.t === 'wall') continue;
    total += o.max; lostHp += o.max - Math.max(0, o.hp);
  }
  const lost = zero(), defLost = zero(), used = { mars: 0, diana: 0, inf: 0, cap: null };
  let capDown = false;
  for (const u of b.units) if (u.side === 'atk') { if (CK.includes(u.u)) used.cap = u.u; else used[u.u]++; }
  for (const f of b.fallen) {
    if (f.side === 'def') { defLost[f.u]++; continue; }
    if (CK.includes(f.u)) { if (f.why !== 'fuel') capDown = true; used.cap = f.u; } else { lost[f.u]++; used[f.u]++; }
  }
  return { pct: total > 0 ? Math.floor(lostHp * 100 / total) : 0, lost, capDown, used, defLost, ext: b.ext ? 1 : 0 };
}

// 最新の状態（写しではない）へ結果を当てる。trophies は増減の値（0未満の丸めは保存する側で行う）
export function applyResult(attSt, defSt, sum, rnd, now, attName = '') {
  const pct = sum.pct, win = pct >= 50;
  const loot = { w: 0, s: 0, f: 0, i: 0 };
  for (const r of ['w', 's', 'f', 'i']) {
    const have = Math.max(0, Math.floor(defSt.r[r])), free = Math.max(0, Math.floor(cap(attSt) - attSt.r[r]));
    loot[r] = Math.min(Math.floor(have * 30 * pct / 10000), have, free);
    defSt.r[r] -= loot[r]; attSt.r[r] += loot[r];
  }
  let burnt = null;
  if (win) {
    const c = [];
    defSt.blds.forEach((o, j) => { if (o.t !== 'hut' && o.t !== 'onsen') c.push(j); });
    if (c.length) {
      const j = c[Math.min(c.length - 1, Math.floor(rnd() * c.length))];
      burnt = BD[defSt.blds[j].t].n;
      defSt.blds.splice(j, 1);
    }
  }
  for (const u of TK) {
    attSt.troops[u] = Math.max(0, attSt.troops[u] - (sum.lost[u] || 0));
    defSt.troops[u] = Math.max(0, defSt.troops[u] - ((sum.defLost && sum.defLost[u]) || 0));
  }
  if (sum.capDown) attSt.capRest = now + 10 * 60e3;
  if (win) attSt.wins = (attSt.wins || 0) + 1;
  const got = Object.keys(RES).filter(r => loot[r] > 0).map(r => RES[r] + loot[r]);
  addLog(defSt, (attName || '誰か') + 'に攻め込まれた。建物の' + pct + '%を壊され、' + (got.length ? got.join('・') + 'を奪われた' : '何も奪われなかった') + (burnt ? '。' + burnt + 'が燃えて失われた' : ''), 1, now);
  return { loot, burnt, trophies: win ? { att: 10, def: -8 } : { att: 0, def: 5 } };
}
