// テスト用：昔の島の生成器（種ごとに形が違う 26×26 の島）。battle.test.js の手作りの配置（座標を決め打ち）がこの形を前提にしている。
// ゲームの島は rules.js の genIsland（固定の島）。戦闘の計算は島の形によらないので、決め打ちの単体テストはこの形のまま使う
import { N, C0, rng } from '../rules.js';
export function oldIsland(seed) {
  const R = rng(seed), o = [R() * 9, R() * 9, R() * 9, R() * 9];
  const nz = (x, z) => Math.sin(x * .55 + o[0]) * Math.cos(z * .5 + o[1]) + Math.sin((x - z) * .33 + o[2]) * .6 + Math.cos((x + z) * .8 + o[3]) * .3;
  const t = [], px = C0 + 3, pz = C0 - 2.5;
  for (let k = 0; k < N * N; k++) {
    const x = k % N, z = k / N | 0, dx = x - C0, dz = z - C0, d = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const edge = 11.3 + Math.sin(a * 3 + o[0]) * 1.1 + Math.cos(a * 5 + o[1]) * .7;
    let ty = 'sea';
    if (d < edge) {
      ty = 'grass'; const n = nz(x, z);
      if (Math.hypot(x - px, z - pz) < 1.6) ty = 'water';
      else if (d < 2.2) { }
      else if (n > .55) ty = 'forest';
      else if (n < -.85) ty = d > 8 ? 'ore' : 'rock';
      else if (R() < .06) ty = 'forest';
      else if (R() < .035) ty = d > 8.5 && R() < .5 ? 'ore' : 'rock';
    }
    t.push(ty);
  }
  [[2, 2, 'forest'], [3, 1, 'forest'], [-3, 2, 'forest'], [-2, -3, 'rock'], [1, -3, 'rock']].forEach(([x, z, ty]) => { t[Math.round(C0 + z) * N + Math.round(C0 + x)] = ty; });
  t[Math.round(C0) * N + Math.round(C0)] = 'grass';
  return t;
}
