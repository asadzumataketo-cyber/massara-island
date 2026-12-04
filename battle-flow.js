// 戦闘画面の進め方（three を使わない部分）。画面の操作を指示として記録し、battle.js を進める。
// 進め方はサーバーの run と同じ：そのコマの指示を当てる → 終わりか見る（時計0なら延長できるか）→ step。
// 画面は指示を「押したその時の b.tick」で記録し、すぐ command する。次の step より前なので run と同じ順になる。
import { createBattle, canDeploy, command, step, isOver, canExt, TICK_HZ, MAX_CMDS } from './battle.js';
import { N, ENERGY } from './rules.js';

const CK = ['jupiter', 'neptune', 'hayabusa'];
export const QUIPS = { bird: '鳥だ！', bolt_self: 'ギャー（雷）', fuel_out: '燃料切れ…' };

// phase：'run' 進行中 / 'ext' 時計0で延長の返事待ち / 'over' 終わり
// energy：延長ボタンを出すかの目安（自分の島の st.r.e）。支払いはサーバーが締めた時点で判定する
export function createFlow(snap, seed, army) {
  return { b: createBattle(snap, seed, army), cmds: [], phase: 'run', energy: 0 };
}

// サーバーは指示を先頭 MAX_CMDS 件しか読まない。超えて受け付けると画面とサーバーの結果がずれるので、
// 画面側でも受け付けない。最後の1件は撤退のために空けておく（撤退が読まれないと、サーバーだけ続きを進めてしまう）
const full = f => f.cmds.length >= MAX_CMDS - 1;
const rec = (f, c) => { command(f.b, c); f.cmds.push(c); };

// 戻り値：'ok' 置いた / 'bad' ここには置けない / 'none' 手持ちがない / 'full' 戦場がいっぱい / 'over' 進行中でない
export function put(f, u, k) {
  if (f.phase !== 'run' || isOver(f.b) || full(f)) return 'over';
  const l = f.b.left, troop = u === 'mars' || u === 'diana' || u === 'inf';
  if (troop ? !(l[u] > 0) : !(CK.includes(u) && l.cap === u)) return 'none';
  if (!canDeploy(f.b, u, k)) return 'bad';
  const c = { c: f.b.tick, a: 'put', u, k }, n = troop ? l[u] : 1;
  command(f.b, c);
  if ((troop ? l[u] : l.cap ? 1 : 0) === n) return 'full';
  f.cmds.push(c);
  return 'ok';
}

// 隊長がいる時だけ記録する（たどり着けない場所はサーバーと同じく battle.js が無視する）
export function go(f, k) {
  if (f.phase !== 'run' || isOver(f.b) || full(f)) return 'over';
  if (!f.b.units.some(u => u.side === 'atk' && CK.includes(u.u))) return 'none';
  rec(f, { c: f.b.tick, a: 'go', k });
  return 'ok';
}

export function quit(f) {
  if (f.phase === 'run' && !isOver(f.b) && f.cmds.length < MAX_CMDS) rec(f, { c: f.b.tick, a: 'quit' });
  f.phase = 'over';
}

// 最大 n コマ進める。進めたコマ数を返す
export function advance(f, n) {
  let done = 0;
  while (done < n && f.phase === 'run') {
    if (isOver(f.b)) { f.phase = canExt(f.b) && f.energy >= ENERGY.ext ? 'ext' : 'over'; break; }
    step(f.b); done++;
  }
  return done;
}

// 延長（増援）：時計0のそのコマで ext を記録する
export function ext(f) {
  if (f.phase !== 'ext') return false;
  if (full(f)) { f.phase = 'over'; return false; }
  rec(f, { c: f.b.tick, a: 'ext' });
  f.phase = f.b.ext ? 'run' : 'over';
  return f.phase === 'run';
}
export function decline(f) { if (f.phase === 'ext') f.phase = 'over'; }

const sec = t => Math.ceil(t / TICK_HZ);
export const clockLabel = b => b.start < 0 ? '偵察 残り' + sec(b.scout) + '秒' : '残り' + sec(b.clock) + '秒';

export function deployTiles(b, u) {
  const r = [];
  for (let k = 0; k < N * N; k++) if (canDeploy(b, u, k)) r.push(k);
  return r;
}

// 延長ボタンを出すかの目安のエネルギー。base：{ e 受け取った時の値, rate 1分あたり, cap 上限, at 受け取った時刻 }
// 戦闘の間もフルメンでたまるので、開始時の1回の値のままにしない
export function energyAt(base, now) {
  if (!base) return 0;
  return Math.min(base.cap, base.e + base.rate * Math.max(0, now - base.at) / 60000);
}

// 結果の題字（Board 08）。sent：battle_end の結果が届いたか
export function resultKind({ quit, pct, sent }) {
  if (!sent) return '通信エラー';
  if (pct >= 50) return '勝ち';
  return quit ? '撤退した' : '時間切れ';
}
