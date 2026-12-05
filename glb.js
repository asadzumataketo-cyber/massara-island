// Blender で作った3D素材（glb）の一覧と、three を使わない小さな計算。読み込み（GLTFLoader）は assets3d.js。テストは tests/glb.test.js。
import { N, C0 } from './rules.js';

// glb がある物だけ置き換える。無い物・読めなかった物は models.js のコード製の模型のまま。
// 島は種ごとに形が違うので、地形の glb はその種の島にだけ使う（中の署名が合う時だけ）。
export const GLB = {
  blds: { barracks: 'assets/models/barracks.glb' },
  islands: { 660186223: 'assets/models/island-660186223.glb' },
};

// 島の並びの署名（FNV-1a 32bit）。Blender 側（tools/blender/make_assets.py）も同じ計算で glb に書き込む
export function islandSig(T) {
  let h = 0x811c9dc5;
  for (const ch of T.join(',')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

// glb（バイナリの glTF 2.0）から JSON とバイナリの塊を取り出す
export function readGlb(buf) {
  const u = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf, dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  if (u.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('glb ではありません');
  let o = 12, json = null, bin = new Uint8Array(0);
  while (o + 8 <= u.byteLength) {
    const len = dv.getUint32(o, true), type = dv.getUint32(o + 4, true), part = u.subarray(o + 8, o + 8 + len);
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(part));
    else if (type === 0x004e4942) bin = part;
    o += 8 + len;
  }
  if (!json) throw new Error('glb に JSON がありません');
  return { json, bin };
}

// 三角形の数（索引があれば索引の数、無ければ頂点の数から）
export const triangles = json => (json.meshes || []).reduce((s, m) => s + m.primitives.reduce((t, p) => t + json.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0), 0);

// 地形の三角形の持ち主のマス：中心のまわり3×3のうち、海でない（陸か池の）マスでいちばん近いもの。無ければ -1。
// 崖や浜の坂は辺の外（海のマス）へ少しはみ出すので、tileAt だけだと海のマスになってしまう
export function ownerTile(x, z, T) {
  const ix = Math.round(x + C0), iz = Math.round(z + C0); let best = -1, bd = Infinity;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const X = ix + a, Z = iz + b; if (X < 0 || Z < 0 || X >= N || Z >= N || T[Z * N + X] === 'sea') continue;
    const d = Math.hypot(X - C0 - x, Z - C0 - z); if (d < bd) { bd = d; best = Z * N + X; }
  }
  return best;
}
