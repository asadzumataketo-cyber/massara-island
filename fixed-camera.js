// 固定ホーム画面のカメラ（動かす・拡大する）の計算。純粋な関数だけ（DOM を使わない）なので node のテストで確かめられる。描画とイベントの受け口は fixed-view.js。
// 考え方：絵 → 画面 は screen = pic × s + (dx, dy)（fixed.js の picToScreen / screenToPic）。fit() が作る基本の見え方 base に、
// カメラ cam = { z（拡大 1.0〜1.8）, dx, dy（絵の左上の画面上の位置）} を重ねて v = { s: base.s × z, dx, dy } を作る。以後のタップ・描画は v だけを通す。
import { FIX, fromPic, toPic, screenToPic, picToScreen } from './fixed.js';

export const ZOOM_MIN = 1, ZOOM_MAX = 1.8;
export const TAP_PX = 8;      // これ未満の動きはタップ
const TAU = 325;              // 慣性の止まりやすさ（ms）。速さ v で離すと、およそ v × TAU だけ滑って止まる
const STOP = .02;             // これ（px/ms）より遅くなったら止める
const FLING_MIN = .05;        // 離した時にこれ（px/ms）より遅ければ慣性なし
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export const initCam = base => ({ z: 1, dx: base.dx, dy: base.dy });
export const viewOf = (base, cam) => ({ s: base.s * cam.z, dx: cam.dx, dy: cam.dy });

// 1つの向きの置ける範囲：絵（size）が見える範囲 [a, b] を必ず覆うようにする。見える範囲より小さければ中央
const axis = (d, size, a, b) => size >= b - a ? clamp(d, b - size, a) : (a + b - size) / 2;
// ins：{ top, bottom }＝上の資源の帯・下のメニューが画面を隠している高さ（px）。絵の端は帯・メニューの縁まで来られる（隠れて見えない部分を作らない）
export function clampCam(base, cam, W, H, ins) {
  const s = base.s * cam.z;
  return { z: cam.z, dx: axis(cam.dx, FIX.iw * s, 0, W), dy: axis(cam.dy, FIX.ih * s, ins.top, H - ins.bottom) };
}
export const panBy = (base, cam, ddx, ddy, W, H, ins) => clampCam(base, { z: cam.z, dx: cam.dx + ddx, dy: cam.dy + ddy }, W, H, ins);
// (cx, cy) の下の絵の点を動かさずに、倍率を z2 にする（2本指の中心・ホイールのカーソル）
export function zoomAt(base, cam, z2, cx, cy, W, H, ins) {
  const z = clamp(z2, ZOOM_MIN, ZOOM_MAX), k = z / cam.z;
  return clampCam(base, { z, dx: cx - (cx - cam.dx) * k, dy: cy - (cy - cam.dy) * k }, W, H, ins);
}
// 画面の大きさが変わった時：画面の真ん中に見ていた絵の点を保つ
export function refit(oldBase, cam, base, oldW, oldH, W, H, ins) {
  const p = screenToPic(viewOf(oldBase, cam), oldW / 2, oldH / 2), s = base.s * cam.z;
  return clampCam(base, { z: cam.z, dx: W / 2 - p.x * s, dy: H / 2 - p.y * s }, W, H, ins);
}

// 画面の点 ↔ マス k（タップの変換はここ1か所。v が動かし量と倍率を持つ）
export const cellAt = (v, cx, cy) => { const p = screenToPic(v, cx, cy); return fromPic(p.x, p.y); };
export const cellToScreen = (v, k) => { const p = toPic(k); return picToScreen(v, p.x, p.y); };

// ホイール：上へ回す（deltaY < 0）と拡大。deltaMode 1＝行単位
export const wheelFactor = (deltaY, deltaMode) => Math.exp(-deltaY * (deltaMode === 1 ? 16 : 1) * .0015);

/* ---------- 慣性 ---------- */
// v：{ vx, vy }（px/ms）。dt ms 進める。進む量は刻みによらない（60fps でも 30fps でも同じ所に止まる）
export function flingStep(v, dt) {
  const e = Math.exp(-dt / TAU), vx = v.vx * e, vy = v.vy * e;
  return { dx: v.vx * TAU * (1 - e), dy: v.vy * TAU * (1 - e), vx, vy, done: Math.hypot(vx, vy) < STOP };
}
// カメラに慣性を1コマ進める。端に当たった向きは速さを 0 にする
export function applyFling(base, cam, fling, dt, W, H, ins) {
  const s = flingStep(fling, dt), want = { z: cam.z, dx: cam.dx + s.dx, dy: cam.dy + s.dy }, c = clampCam(base, want, W, H, ins);
  const vx = c.dx === want.dx ? s.vx : 0, vy = c.dy === want.dy ? s.vy : 0;
  return { cam: c, fling: { vx, vy }, done: s.done || Math.hypot(vx, vy) < STOP };
}

/* ---------- 指の動き：タップ・ドラッグ・ピンチの見分け ---------- */
// 使い方：down / move / up に（ポインターの id・x・y・時刻 ms）を渡す。返り値（無ければ undefined）：
//   { type:'drag', x, y, dx, dy }              1本指が 8px 以上動いた（最初の1回は押した点からの全部の動き）
//   { type:'pinch', cx, cy, pcx, pcy, ratio }  2本指：中心（今・前）と、指の間隔の比
//   { type:'tap', x, y }                        8px 未満で離した（1本指のみ）
//   { type:'fling', vx, vy } / { type:'end' }   ドラッグ・ピンチの後に離した（速さがあれば慣性）
export const createGesture = () => ({ p: new Map(), moved: false, multi: false, samples: [] });
const mid = g => { const a = [...g.p.values()]; return { cx: (a[0].x + a[1].x) / 2, cy: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1 }; };
export function down(g, id, x, y, t) {
  if (!g.p.size) { g.moved = false; g.multi = false; g.samples = []; }
  g.p.set(id, { x, y, x0: x, y0: y, rx: x, ry: y });
  if (g.p.size >= 2) g.moved = g.multi = true; // 2本目が付いたら、もうタップではない（multi：この操作は2本指を含む）
  g.samples = [{ x, y, t }];
}
export function move(g, id, x, y, t) {
  const q = g.p.get(id); if (!q) return;
  q.x = x; q.y = y;
  if (g.p.size >= 2) {
    const m = mid(g); // 動いた指の前の位置で作った中心・間隔との比
    const old = [...g.p.entries()].map(([k, v]) => k === id ? { x: q.rx, y: q.ry } : { x: v.rx, y: v.ry }), pcx = (old[0].x + old[1].x) / 2, pcy = (old[0].y + old[1].y) / 2, pd = Math.hypot(old[0].x - old[1].x, old[0].y - old[1].y) || 1;
    q.rx = x; q.ry = y; g.samples = [];
    return { type: 'pinch', cx: m.cx, cy: m.cy, pcx, pcy, ratio: m.d / pd };
  }
  g.samples.push({ x, y, t }); if (g.samples.length > 12) g.samples.shift();
  if (!g.moved) { if (Math.hypot(x - q.x0, y - q.y0) < TAP_PX) return; g.moved = true; }
  const a = { type: 'drag', x, y, dx: x - q.rx, dy: y - q.ry }; q.rx = x; q.ry = y; return a;
}
export function up(g, id, x, y, t) {
  const q = g.p.get(id); if (!q) return;
  g.p.delete(id);
  if (g.p.size) { for (const r of g.p.values()) { r.rx = r.x; r.ry = r.y; } g.samples = []; return; } // 2本→1本：残った指で続ける（ジャンプしない）
  if (!g.moved) return { type: 'tap', x, y };
  const s = g.samples, last = s[s.length - 1];
  if (!last || t - last.t > 80) return { type: 'end' }; // 指を止めてから離した
  const first = s.find(o => last.t - o.t <= 100), dt = last.t - first.t;
  if (dt <= 0) return { type: 'end' };
  const vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
  return Math.hypot(vx, vy) < FLING_MIN ? { type: 'end' } : { type: 'fling', vx, vy };
}
// 途中でやめた（pointercancel）
export const cancel = g => { g.p.clear(); g.moved = true; g.samples = []; };
