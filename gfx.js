// 見た目の計算（three を使わない部分）。島・戦闘・画面の演出が使う。テストは tests/gfx.test.js。
// 戦闘の勝ち負け（battle.js・rules.js）には一切かかわらない。

const land = ty => ty !== 'sea' && ty !== 'water';

// 岸の水深：海のタイルごとに、陸までの近さを 0〜255 で返す（陸は255）。海の色と白波に使う小さな絵（N×N）の中身
export function shoreField(T, N) {
  const out = new Uint8Array(N * N), L = [];
  for (let k = 0; k < N * N; k++) if (land(T[k])) { out[k] = 255; L.push([k % N, k / N | 0]); }
  for (let k = 0; k < N * N; k++) {
    if (land(T[k]) || T[k] === 'water') continue;
    const x = k % N, z = k / N | 0; let d = 9;
    for (const [a, b] of L) { const e = Math.hypot(a - x, b - z); if (e < d) d = e; }
    out[k] = Math.round(Math.max(0, 1 - d / 4) * 220);
  }
  return out;
}

// 数え上げ：t（0〜1）の時に見せる整数。始めに速く、最後はぴったり target
export function countUp(target, t) {
  const u = Math.max(0, Math.min(1, t));
  return Math.round(target * (1 - (1 - u) ** 3)) || 0;
}

// 建物の燃え方（0〜1）。体力6割までは燃えず、減るほど強い。壊れたら（0）火は消えて瓦礫になる
export function burn(hp, max) {
  if (hp <= 0 || !max) return 0;
  const r = hp / max;
  return r >= .6 ? 0 : ((.6 - r) / .6) ** .8;
}

// 粒子の量の倍率と、画面の揺れの強さ。動きを減らす設定（prefers-reduced-motion）では少なく、揺らさない
export const fxBudget = reduced => reduced ? { mul: .4, shake: 0 } : { mul: 1, shake: .12 };

// ホームの最初のカメラの距離：島（半径 r）が横幅に収まるように。aspect は 幅/高さ、fov は縦の画角（game.js の size と同じ値を渡す）
export function homeCam(aspect, r, fov = aspect < 1 ? 55 : 42) {
  const tv = Math.tan(fov / 2 * Math.PI / 180), th = tv * aspect;
  // 横は島の幅の7割ほどが収まれば十分（縦持ちで全部入れると島が小さくなりすぎる）。縦は上の表示の分だけ余裕を見る
  const dist = Math.max(r * .68 / th, r * 1.05 / tv);
  return { dist: Math.max(8, Math.min(46, dist)), fov };
}

// 放っておいた時のカメラのゆるい揺れ（ラジアン）。0から始まり、±0.045 をゆっくり行き来する
export const sway = t => .045 * (1 - Math.exp(-t / 4)) * Math.sin(t * .157);

// 前より min 以上増えた鍵（素材・アウルム）。初回（prev が無い）は何も返さない
export function rises(prev, next, min = 1) {
  if (!prev) return [];
  return Object.keys(next).filter(k => next[k] - (prev[k] ?? Infinity) >= min);
}
