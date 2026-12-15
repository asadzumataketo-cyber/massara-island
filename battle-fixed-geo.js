// 絵の島の上の戦闘の決まりごと（描かない・DOM を使わない）。描画は battle-fixed.js。テストは tests/battle-fixed.test.js。
// ホームと同じ絵・同じ格子（fixed.js の FIX と toPic）の上に、戦闘の座標（1/100 タイル）を置き直す。勝ち負けの計算（battle.js）には触らない。
import { N, C0, isLand, nb } from './rules.js';
import { FIX } from './fixed.js';
import { burn } from './gfx.js';

const H = Math.round(C0); // fixed.js と同じ：島の真ん中の X・Z

export const UNIT_PX = { troop: FIX.tw * .85, cap: FIX.tw * 1.15 }; // 兵・隊長の絵の一辺（絵のピクセル）。足元は下端の真ん中

// 戦闘の座標（x, z：1/100 タイル。タイル k の中心は (k%N)*100+50, (k/N|0)*100+50）→ 絵の上の位置。タイルの中心は fixed.js の toPic(k) と同じ点
export function tilePos(x, z) {
  const dx = (x - 50) / 100 - H, dz = (z - 50) / 100 - H;
  return { x: FIX.ox + (dx - dz) * FIX.tw / 2, y: FIX.oy + (dx + dz) * FIX.th / 2 };
}
// 絵の上の点 → タイル k。fixed.js の fromPic と違い、13×13 の格子の外（島の外の海）でも 26×26 の中なら返す。外は -1
export function picTile(x, y) {
  const u = (x - FIX.ox) / FIX.tw, v = (y - FIX.oy) / FIX.th;
  const tx = H + Math.round(v + u), tz = H + Math.round(v - u);
  return tx < 0 || tz < 0 || tx >= N || tz >= N ? -1 : tz * N + tx;
}

// 奥（X+Z が小さい）から手前へ。同じ深さは左から（X−Z が小さい順）、それも同じなら元の並びのまま。元の配列は変えない
export const drawOrder = items => items.map((o, i) => [o, i]).sort(([a, i], [b, j]) => (a.x + a.z) - (b.x + b.z) || (a.x - a.z) - (b.x - b.z) || i - j).map(([o]) => o);

// 向き（1＝右、-1＝左）。進む方向 (dx, dz) の画面上の左右。真上・真下（画面で横に動かない）時と、動かない時は今の向きのまま
export const faceOf = (prev, dx, dz) => dx - dz > 0 ? 1 : dx - dz < 0 ? -1 : prev;

// 建物の壊れ方。壊した割合（1 − hp/max）に合わせて暗く・低くなり、壊れたら崩れた見た目（小さく暗く）で煙がくすぶる。smoke：煙の強さ 0〜1
export function bldLook(hp, max) {
  if (hp <= 0) return { dead: true, scale: .55, dim: .55, smoke: .5 };
  const d = Math.min(1, Math.max(0, 1 - hp / max));
  return { dead: false, scale: 1 - .08 * d, dim: .38 * d, smoke: burn(hp, max) };
}

// 兵・隊長の絵（横にコマを並べた1枚）の中身。コマの数で決まる：12＝兵（立ち1・歩き4・攻撃4・やられ3）、8＝隊長（立ち1・攻撃4・やられ3。歩きは立ちのまま）
export const FRAME_S = .125; // 1コマの長さ（秒）
export function sheetLayout(n) {
  if (n === 12) return { idle: [0], walk: [1, 2, 3, 4], attack: [5, 6, 7, 8], hurt: [9, 10, 11] };
  if (n === 8) return { idle: [0], walk: [0], attack: [1, 2, 3, 4], hurt: [5, 6, 7] };
  return null;
}
// anim の t 秒目のコマ番号。立ち・歩きは繰り返し、攻撃・やられは最後のコマで止まる
export function frameIndex(lay, anim, t) {
  const a = lay[anim] || lay.idle, i = Math.max(0, Math.floor(t / FRAME_S));
  return a[anim === 'walk' || anim === 'idle' ? i % a.length : Math.min(i, a.length - 1)];
}

// 絵のファイル名（依頼文 B1・B2・B4 の名前。容量のため webp に縮めて置く）。side：'atk' 味方 / 'def' 敵。敵は右向きだけ（左は反転して使う）。置き場所は assets/ の下
export function unitArt(kind, side, dir) {
  if (side === 'def') return dir === 'right' ? `assets/enemies/enemy_${kind}_right.webp` : null;
  return `assets/characters/${kind}_${dir}.webp`;
}
// 届いている絵の一覧（assets/battle-art.json の files）。載っていない絵は取りに行かない（無い絵を取りに行くと通信エラーが出るため）
export const artFiles = m => ((m && Array.isArray(m.files)) ? m.files : []).filter(f => typeof f === 'string' && /^(characters|enemies|fx)\/[A-Za-z0-9_]+\.(png|webp)$/.test(f)).map(f => 'assets/' + f);

// 戦闘で実際に出る種類の絵だけ読む（メモリのため）。files：artFiles の結果。atk：出撃する兵・隊長の種類、def：相手の守備兵の種類。効果の絵（fx/）は全部
export function neededArt(files, atk, def) {
  return files.filter(f => {
    const m = /^assets\/(characters|enemies)\/(?:enemy_)?([a-z]+)_/.exec(f);
    return !m ? true : m[1] === 'characters' ? atk.includes(m[2]) : def.includes(m[2]);
  });
}
// p が ms ミリ秒以内に終わらなければ fallback で先へ進む（p は止まっても放っておくだけ。失敗して投げた時も fallback）
export const withTimeout = (p, ms, fallback) => new Promise(res => { const t = setTimeout(() => res(fallback), ms); p.then(v => { clearTimeout(t); res(v); }, () => { clearTimeout(t); res(fallback); }); });
export const ART_WAIT_MS = 6000; // 兵の絵がそろうのを、戦闘の開始前に待つ長さ。過ぎたら仮の絵で始め、絵は読み終わった物から差し替える

// 兵を置けるかもしれないマス：陸と、陸に面した海
export function reachTiles(T) {
  const r = [];
  for (let k = 0; k < N * N; k++) if (isLand(T[k]) || nb(k).some(j => isLand(T[j]))) r.push(k);
  return r;
}

// 固定カメラ：島全体（置けるマスと建物の絵の上端）が、上の表示（ins.top）と下の札（ins.bottom）に隠れず収まる見え方。screen = pic × s + (dx, dy)
// 絵の外（収めた結果、絵が画面に届かない所）は呼び出し側が海の色で埋める。ドラッグでは動かない
export function battleView(W, H2, T, ins) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const k of reachTiles(T)) {
    const p = tilePos((k % N) * 100 + 50, (k / N | 0) * 100 + 50), up = isLand(T[k]) ? FIX.tw * FIX.spr - FIX.th * FIX.foot : UNIT_PX.cap * .9; // 陸は建物の絵の高さ、海は隊長の高さ
    x0 = Math.min(x0, p.x - FIX.tw * .5); x1 = Math.max(x1, p.x + FIX.tw * .5);
    y0 = Math.min(y0, p.y - up); y1 = Math.max(y1, p.y + FIX.th * .5);
  }
  const pad = 6, aw = W - pad * 2, ah = H2 - ins.top - ins.bottom - pad * 2;
  const s = Math.min(aw / (x1 - x0), ah / (y1 - y0));
  return { s, dx: W / 2 - (x0 + x1) / 2 * s, dy: (ins.top + H2 - ins.bottom) / 2 - (y0 + y1) / 2 * s };
}
