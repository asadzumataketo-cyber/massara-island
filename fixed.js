// 固定の絵のホーム画面（標準。?view=3d で今の3D）の決まりごと。描画はしない（fixed-view.js が描く）ので node のテストで確かめられる。
// 島の絵（斜め上から見た1枚絵）の上に等角投影の格子を重ね、ゲームのマス k と絵の上の位置を行き来する。
import { N, C0, BD } from './rules.js';

// ---- 較正はここだけ直す ----
// bg：背景の絵（差し替える時はこのファイルを置き換えるだけ。大きさ iw×ih と構図が同じなら他は直さなくてよい）
// ox,oy：島の真ん中（HOME）のマスの中心が来る、絵の上の位置（絵のピクセル）
// tw,th：1マスのひし形の横幅・縦幅（絵のピクセル）。X+1 で右下へ半マス、Z+1 で左下へ半マス
// cols,rows：格子の列数・行数（HOME を真ん中に置く）。mask：rows 行 × cols 文字、# が建てられるマス（草地。池・崖・岩・木の根元は .）
// spr：建物の絵の横幅（マスの横幅の何倍か）。foot：絵の下端を、マスの中心からマスの縦幅の何倍下に合わせるか
export const FIX = {
  bg: 'assets/base/island_empty.jpg', iw: 941, ih: 1672,
  ox: 470, oy: 740, tw: 116, th: 96, cols: 13, rows: 13,
  spr: 1.6, foot: .42,
  mask: [
    '....####.....',
    '...######....',
    '...#.#####...',
    '..#...#####..',
    '..#....####..',
    '..#...#####..',
    '..###########',
    '..##########.',
    '...#######...',
    '...##.#.##..#',
    '..........###',
    '.......######',
    '.......###...'
  ]
};
export const sprite = t => `assets/fixed/b/${t}.webp`; // 建物の絵（512×512 を縮めたもの。足元は下端の真ん中）

export const spriteKinds = () => Object.keys(BD); // 読み込む建物の絵（1枚でも読めなければ3Dへ戻す）
// 固定の絵のホームが標準。今の3Dに戻したい時だけ ?view=3d
export const fixedOn = search => new URLSearchParams(search || '').get('view') !== '3d';

const H = Math.round(C0); // HOME の X・Z
const c0 = H - (FIX.cols >> 1), r0 = H - (FIX.rows >> 1); // 格子の左上のマスの X・Z
// k → 絵の上のマスの中心
export function toPic(k) {
  const dx = k % N - H, dz = (k / N | 0) - H;
  return { x: FIX.ox + (dx - dz) * FIX.tw / 2, y: FIX.oy + (dx + dz) * FIX.th / 2 };
}
// 絵の上の点 → k（格子の外は -1）
export function fromPic(x, y) {
  const u = (x - FIX.ox) / FIX.tw, v = (y - FIX.oy) / FIX.th; // u = (dx-dz)/2, v = (dx+dz)/2
  const dx = Math.round(v + u), dz = Math.round(v - u), c = H + dx - c0, r = H + dz - r0;
  if (c < 0 || r < 0 || c >= FIX.cols || r >= FIX.rows) return -1;
  return (H + dz) * N + H + dx;
}
export function inGrid(k) {
  const c = k % N - c0, r = (k / N | 0) - r0;
  return k >= 0 && c >= 0 && r >= 0 && c < FIX.cols && r < FIX.rows;
}
// 描く建物（格子の中）と、格子の外にある建物の数。st.blds はそのまま（固定ホームで描かないだけ）
export const split = blds => { const shown = blds.filter(b => inGrid(b.k)); return { shown, off: blds.length - shown.length }; };
export const offNote = n => n > 0 ? `島の外の建物 ${n} 棟（?view=3d で見えます）` : '';
export function buildable(k) {
  const c = k % N - c0, r = (k / N | 0) - r0;
  return c >= 0 && r >= 0 && c < FIX.cols && r < FIX.rows && FIX.mask[r][c] === '#';
}
// ルール（screens.js の canPlace）の結果に、絵の草地の制限を足す
export const placeCheck = (r, k) => !r.ok || buildable(k) ? r : { ok: false, why: 'ここは草地ではないので建てられません' };
// 奥（X+Z が小さい）から手前へ。同じ深さは左から
const depth = k => k % N + (k / N | 0);
export const byDepth = blds => [...blds].sort((a, b) => depth(a.k) - depth(b.k) || (a.k % N - (a.k / N | 0)) - (b.k % N - (b.k / N | 0)));
// 画面に収める：縦長の画面は絵で覆い（はみ出しは切る）、横長の画面は絵全体を入れる。screen = pic × s + (dx, dy)
export function fit(W, H2) {
  const s = W <= H2 ? Math.max(W / FIX.iw, H2 / FIX.ih) : Math.min(W / FIX.iw, H2 / FIX.ih);
  return { s, dx: (W - FIX.iw * s) / 2, dy: (H2 - FIX.ih * s) / 2 };
}
