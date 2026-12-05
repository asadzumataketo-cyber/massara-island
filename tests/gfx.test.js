// 見た目の計算（gfx.js）。three を使わない部分だけをここで確かめる。
import test from 'node:test';
import assert from 'node:assert/strict';
import { shoreField, countUp, burn, fxBudget, homeCam, sway, rises } from '../gfx.js';

test('岸の水深：陸は255、陸に近い海ほど大きく、遠い海は0', () => {
  const N = 9, T = new Array(N * N).fill('sea');
  T[4 * N + 4] = 'grass';
  const f = shoreField(T, N);
  assert.equal(f.length, N * N);
  assert.equal(f[4 * N + 4], 255);
  assert.ok(f[4 * N + 5] > f[4 * N + 6], '隣の海 > 2つ先の海');
  assert.ok(f[4 * N + 6] > 0);
  assert.equal(f[0], 0, '4マス以上離れた海は0');
});

test('岸の水深：島の中の池（water）も陸と同じく浅い扱いにしない', () => {
  const N = 5, T = new Array(N * N).fill('sea');
  T[12] = 'water';
  assert.equal(shoreField(T, N)[12], 0);
});

test('数え上げ：0から始まり、最後はぴったり目標、途中は単調', () => {
  assert.equal(countUp(72, 0), 0);
  assert.equal(countUp(72, 1), 72);
  assert.equal(countUp(72, 1.5), 72);
  let prev = -1;
  for (let t = 0; t <= 1; t += .05) { const v = countUp(72, t); assert.ok(Number.isInteger(v)); assert.ok(v >= prev); prev = v; }
  assert.ok(countUp(72, .5) > 36, '先に速く進む（ease-out）');
});

test('数え上げ：マイナスの目標（トロフィー −8）も0から下がる', () => {
  assert.equal(countUp(-8, 0), 0);
  assert.equal(countUp(-8, 1), -8);
  assert.ok(countUp(-8, .5) < 0);
});

test('燃え方：体力6割以上は燃えない、減るほど強く、壊れたら火は消える', () => {
  assert.equal(burn(100, 100), 0);
  assert.equal(burn(60, 100), 0);
  assert.ok(burn(30, 100) > burn(50, 100));
  assert.ok(burn(1, 100) <= 1 && burn(1, 100) > .9);
  assert.equal(burn(0, 100), 0);
});

test('粒子の量：動きを減らす設定では少なく、揺れは無し', () => {
  const n = fxBudget(false), r = fxBudget(true);
  assert.equal(n.mul, 1); assert.ok(n.shake > 0);
  assert.ok(r.mul < n.mul && r.mul > 0); assert.equal(r.shake, 0);
});

test('ホームのカメラ：縦持ちは島が収まるよう遠く、島が大きいほど遠い', () => {
  const tall = homeCam(390 / 844, 7.8), wide = homeCam(844 / 390, 7.8);
  assert.ok(tall.dist > wide.dist);
  assert.ok(homeCam(390 / 844, 13).dist > tall.dist);
  assert.ok(tall.dist <= 48, 'OrbitControls の maxDistance を超えない');
  assert.ok(wide.dist >= 8, 'minDistance を下回らない');
});

test('ゆるいカメラの揺れ：0から始まり、小さく（±0.06ラジアン以内）なめらか', () => {
  assert.equal(sway(0), 0);
  for (let t = 0; t < 120; t += .37) {
    assert.ok(Math.abs(sway(t)) <= .06);
    assert.ok(Math.abs(sway(t + .05) - sway(t)) < .005, '急に動かない');
  }
});

test('増えた素材：前より増えた鍵だけを返す（初回は返さない）', () => {
  assert.deepEqual(rises(null, { w: 3, s: 1 }), []);
  assert.deepEqual(rises({ w: 3, s: 1, c: 10 }, { w: 5, s: 1, c: 9 }), ['w']);
});

test('増えた素材：min より少ない増え方（時間でじわじわ増える分）は数えない', () => {
  assert.deepEqual(rises({ w: 3, s: 1 }, { w: 4, s: 6 }, 3), ['s']);
});
