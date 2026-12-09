// 固定ホームのカメラ（fixed-camera.js）：動かす範囲・拡大の中心・慣性・タップとドラッグの見分け・画面→マスの変換
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../fixed-camera.js';
import * as F from '../fixed.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} と ${b} が ${e} 以上ずれている`);
const W = 390, H = 844, INS = { top: 120, bottom: 110 };
const base = F.fit(W, H);
const cam0 = () => C.initCam(base);

test('はじめは 1.0 倍で、今の fit と同じ見え方', () => {
  const v = C.viewOf(base, cam0());
  assert.deepEqual(v, { s: base.s, dx: base.dx, dy: base.dy });
});

test('拡大は 1.0〜1.8 倍に収まる', () => {
  const c = C.zoomAt(base, cam0(), 99, W / 2, H / 2, W, H, INS);
  assert.equal(c.z, 1.8);
  const d = C.zoomAt(base, c, .01, W / 2, H / 2, W, H, INS);
  assert.equal(d.z, 1);
});

test('拡大は指の下の絵の点を動かさない（2本指の中心基準）', () => {
  const c1 = C.zoomAt(base, cam0(), 1.5, 250, 400, W, H, INS);
  const before = F.screenToPic(C.viewOf(base, cam0()), 250, 400);
  const after = F.screenToPic(C.viewOf(base, c1), 250, 400);
  near(before.x, after.x, 1e-6); near(before.y, after.y, 1e-6);
});

test('端で止まる：拡大しても絵の外（海の余白）は見えない。上は資源の帯、下はメニューの縁まで', () => {
  let c = C.zoomAt(base, cam0(), 1.8, W / 2, H / 2, W, H, INS);
  c = C.panBy(base, c, 99999, 99999, W, H, INS); // 絵を右下へ思い切り引く
  let v = C.viewOf(base, c);
  assert.equal(v.dx, 0, '左の端が画面の左に付いて止まる');
  assert.equal(v.dy, INS.top, '絵の上端が上の帯の下で止まる（帯の裏に隠れる部分を作らない）');
  c = C.panBy(base, c, -99999, -99999, W, H, INS);
  v = C.viewOf(base, c);
  near(v.dx + F.FIX.iw * v.s, W); // 右の端が画面の右に付く
  near(v.dy + F.FIX.ih * v.s, H - INS.bottom); // 絵の下端が下のメニューの上で止まる
});

test('絵が見える範囲より小さい向きは中央に置く（横長画面の左右は海）', () => {
  const b = F.fit(844, 390), c = C.initCam(b);
  const p = C.panBy(b, c, 300, 0, 844, 390, { top: 60, bottom: 90 });
  const v = C.viewOf(b, p);
  near(v.dx, (844 - F.FIX.iw * v.s) / 2); // 横には動かない
  assert.ok(v.dx > 0);
});

test('画面の大きさが変わっても、中央に見ていた絵の点は保たれ、範囲に収まる', () => {
  let c = C.zoomAt(base, cam0(), 1.6, 100, 300, W, H, INS);
  c = C.panBy(base, c, -40, 70, W, H, INS);
  const mid = F.screenToPic(C.viewOf(base, c), W / 2, H / 2);
  const b2 = F.fit(430, 932), c2 = C.refit(base, c, b2, W, H, 430, 932, INS);
  const mid2 = F.screenToPic(C.viewOf(b2, c2), 215, 466);
  near(mid.x, mid2.x, 1); near(mid.y, mid2.y, 1);
  assert.equal(c2.z, 1.6);
});

test('画面→絵→マス：動かしても拡大しても、描いた場所をタップすると同じマスに戻る', () => {
  let c = C.zoomAt(base, cam0(), 1.7, 300, 500, W, H, INS);
  c = C.panBy(base, c, -50, -80, W, H, INS);
  for (const cam of [cam0(), c]) {
    const v = C.viewOf(base, cam);
    for (const k of [351, 247, 402, 276, 355]) {
      const q = C.cellToScreen(v, k);
      assert.equal(C.cellAt(v, q.x, q.y), k, `k=${k}`);
    }
  }
});

test('動かす前と後で、同じ画面の点は別のマスになる（変換に動かし量が入っている）', () => {
  const v0 = C.viewOf(base, cam0()), c = C.panBy(base, C.zoomAt(base, cam0(), 1.8, 195, 422, W, H, INS), -60, -90, W, H, INS), v1 = C.viewOf(base, c);
  assert.notEqual(C.cellAt(v0, 195, 422), C.cellAt(v1, 195, 422));
});

/* ---- ドラッグとタップの見分け ---- */
const run = (steps, g = C.createGesture()) => { const out = []; for (const [type, id, x, y, t] of steps) { const a = C[type](g, id, x, y, t); if (a) out.push(a); } return out; };

test('8px 未満の動きはタップ', () => {
  const out = run([['down', 1, 100, 100, 0], ['move', 1, 105, 104, 30], ['up', 1, 105, 104, 60]]); // 距離 6.4
  assert.equal(out.at(-1).type, 'tap');
  assert.deepEqual([out.at(-1).x, out.at(-1).y], [105, 104]);
  assert.ok(!out.some(a => a.type === 'drag'));
});

test('8px ちょうど以上はドラッグ。離してもタップにならない（建物が押されない）', () => {
  const out = run([['down', 1, 100, 100, 0], ['move', 1, 108, 100, 30], ['move', 1, 130, 100, 60], ['up', 1, 130, 100, 200]]);
  assert.ok(out.some(a => a.type === 'drag'));
  assert.ok(!out.some(a => a.type === 'tap'));
  assert.equal(out.at(-1).type, 'end', '止めて離したので慣性なし');
});

test('ドラッグが始まった最初の動きは、押した点からの全部の動き（段差なし）', () => {
  const out = run([['down', 1, 100, 100, 0], ['move', 1, 104, 100, 10], ['move', 1, 110, 103, 20], ['move', 1, 115, 103, 30]]);
  const d = out.filter(a => a.type === 'drag');
  assert.deepEqual([d[0].dx, d[0].dy], [10, 3]);
  assert.deepEqual([d[1].dx, d[1].dy], [5, 0]);
});

test('2本指はタップにならず、中心と距離の比を返す', () => {
  const g = C.createGesture();
  const out = run([['down', 1, 100, 400, 0], ['down', 2, 200, 400, 5], ['move', 2, 300, 400, 30], ['up', 2, 300, 400, 40], ['up', 1, 100, 400, 50]], g);
  const p = out.find(a => a.type === 'pinch');
  assert.ok(p);
  near(p.ratio, 2); near(p.pcx, 150); near(p.cx, 200); assert.equal(p.cy, 400);
  assert.ok(!out.some(a => a.type === 'tap'));
});

test('指を離した速さで慣性になる。止めてから離せば慣性なし', () => {
  const fast = run([['down', 1, 100, 500, 0], ['move', 1, 100, 450, 20], ['move', 1, 100, 400, 40], ['up', 1, 100, 400, 50]]).at(-1);
  assert.equal(fast.type, 'fling');
  near(fast.vy, -2.5); assert.equal(fast.vx, 0);
  const held = run([['down', 1, 100, 500, 0], ['move', 1, 100, 400, 40], ['up', 1, 100, 400, 400]]).at(-1);
  assert.equal(held.type, 'end');
});

test('慣性：だんだん遅くなって止まり、進む距離はコマの刻みによらない', () => {
  const total = dtMs => { let v = { vx: 0, vy: -2 }, y = 0, n = 0; while (n++ < 5000) { const s = C.flingStep(v, dtMs); y += s.dy; v = s; if (s.done) break; } return y; };
  near(total(16), total(33), 7); // 60fps と 30fps でほぼ同じ所に止まる
  assert.ok(total(16) < -400 && total(16) > -900);
  const s = C.flingStep({ vx: 0, vy: -.01 }, 16); assert.equal(s.done, true);
});

test('慣性は端で止まる（その向きの速さを 0 にする）', () => {
  let c = C.zoomAt(base, cam0(), 1.8, W / 2, H / 2, W, H, INS);
  c = C.panBy(base, c, 99999, 0, W, H, INS); // 左端
  const r = C.applyFling(base, c, { vx: .5, vy: 0 }, 16, W, H, INS); // さらに右へ引く向き
  assert.equal(r.cam.dx, c.dx); assert.equal(r.fling.vx, 0);
});

test('ホイール：上へ回すと拡大、下へ回すと縮小', () => {
  assert.ok(C.wheelFactor(-100, 0) > 1);
  assert.ok(C.wheelFactor(100, 0) < 1);
  near(C.wheelFactor(-100, 0) * C.wheelFactor(100, 0), 1);
});
