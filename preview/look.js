// 質感タイルの貼り先の決め方（three を使わない部分）。貼る処理は tex.js、テストは tests/look.test.js。
// glb の頂点の色（線形の 0〜1）から「どの質感を乗せるか」を決める。glb の形と色は壊さず、色に質感を乗せるだけ。
import { N, isLand } from './rules.js';

// 公開用（512×512・JPEG）。元の1024×1024のタイルは design-inbox/textures/、縮め方は tools/make-tex.py
export const TILES = {
  grass: 'assets/tex/01_grass.jpg', dirt: 'assets/tex/02_dirt_path.jpg', rock: 'assets/tex/03_rock_cliff.jpg',
  stone: 'assets/tex/04_stone_wall.jpg', roof: 'assets/tex/05_red_roof.jpg', plaster: 'assets/tex/06_white_plaster.jpg',
  wood: 'assets/tex/07_wood_planks.jpg', sand: 'assets/tex/08_beach_sand.jpg', water: 'assets/tex/09_shallow_water.jpg',
};

// 線形の色 → 色相（度）・彩度・明るさ（見た目の sRGB で数える）
const enc = v => v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055;
function hsv(r, g, b) {
  const R = enc(r), G = enc(g), B = enc(b), mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  let h = 0;
  if (d > 1e-6) h = mx === R ? 60 * (((G - B) / d + 6) % 6) : mx === G ? 60 * ((B - R) / d + 2) : 60 * ((R - G) / d + 4);
  return { R, G, B, h, s: mx ? d / mx : 0, v: mx };
}

// 建物（glb）の頂点の色 → 'roof'（赤い瓦）'plaster'（漆喰）'wood'（木）'stone'（石）か、貼らない（null）
// 貼らない：金の飾り・畑の作物・緑・紺・青・旗の赤（赤で、橙みの無い色）
export function bldKind(r, g, b) {
  const { h, s, v } = hsv(r, g, b);
  if (s < .3) return v >= .82 ? 'plaster' : v >= .5 ? 'stone' : null;
  if (h >= 5 && h <= 16 && v >= .4 && v <= .8) return 'roof';
  if (h > 16 && h <= 40 && v <= .78) return 'wood';
  return null;
}

// 地面（島の上面・岸の部品）の頂点の色 → 'grass' | 'sand' | 'rock'
export function groundKind(r, g, b) {
  const { R, G, s } = hsv(r, g, b);
  if (G - R >= .1) return 'grass';
  return s >= .3 ? 'sand' : 'rock';
}

// 土の道：建物のマスどうしを、いちばん近い所から順に L 字（横→縦）でつなぐ。N×N の 0〜255（建物のマスは薄め）。
// 壁は道でつながない（並んで線になるだけなので）。陸でないマスには敷かない。建物が1つ以下なら何も敷かない
export function roadMask(blds, T) {
  const out = new Uint8Array(N * N), ks = [...new Set(blds.filter(b => b.t !== 'wall').map(b => b.k))];
  if (ks.length < 2) return out;
  const put = (k, v) => { if (isLand(T[k]) && out[k] < v) out[k] = v; };
  const X = k => k % N, Z = k => k / N | 0, dist = (a, b) => Math.abs(X(a) - X(b)) + Math.abs(Z(a) - Z(b));
  const inTree = new Set([ks[0]]), rest = new Set(ks.slice(1));
  while (rest.size) { // Prim 法：木に入っている建物から最も近い、まだの建物を足す
    let best = null;
    for (const a of inTree) for (const b of rest) { const d = dist(a, b); if (!best || d < best.d) best = { a, b, d }; }
    const { a, b } = best; inTree.add(b); rest.delete(b);
    const sx = Math.sign(X(b) - X(a)), sz = Math.sign(Z(b) - Z(a));
    for (let x = X(a); x !== X(b); x += sx) put(Z(a) * N + x, 255);
    for (let z = Z(a); z !== Z(b); z += sz) put(z * N + X(b), 255);
  }
  for (const k of ks) put(k, out[k] ? 255 : 150);
  return out;
}
