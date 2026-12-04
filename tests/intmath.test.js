// 整数の平方根 isqrt の検証（Math.sqrt を使わない整数実装が正しいか）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isqrt } from '../battle.js';

test('isqrt の代表値が正しい', () => {
  assert.equal(isqrt(0), 0);
  assert.equal(isqrt(1), 1);
  assert.equal(isqrt(15), 3);
  assert.equal(isqrt(16), 4);
  assert.equal(isqrt(2 ** 31 - 1), 46340);
});

test('0〜100000 のすべての n で切り捨ての定義を満たす', () => {
  for (let n = 0; n <= 100000; n++) {
    const r = isqrt(n);
    assert.ok(r * r <= n && n < (r + 1) * (r + 1), `isqrt(${n}) = ${r} が不正`);
  }
});
