// 戦闘の共有ロジック（画面とサーバーで同じバイト列を使う）
// 注意: 浮動小数点の Math.sqrt は使わない（端末差で結果がずれないように整数だけで求める）

export const TICK_HZ = 10;
export const BATTLE_TICKS = 900;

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
