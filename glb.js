// Blender で作った3D素材（glb）の一覧と、three を使わない小さな計算。読み込み（GLTFLoader）は assets3d.js。テストは tests/glb.test.js。
import { N, C0, BD, isLand } from './rules.js';

// glb がある物だけ置き換える。無い物・読めなかった物は models.js のコード製の模型のまま。
export const GLB = {
  blds: Object.fromEntries(Object.keys(BD).map(t => [t, `assets/models/${t}.glb`])),
  kit: 'assets/models/terrain-kit.glb', // 岸の部品（tools/blender/terrain.py）。島の格子から組み立てる
};
// 岸の部品の名前（terrain-kit.glb の中の物の名前）
export const KIT_PARTS = ['cliff0', 'cliff1', 'cliff2', 'cliffCorner', 'beach', 'beachCorner', 'beachEndR', 'beachEndL', 'bank'];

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

/* ---------- 島の地形の組み立て ---------- */
// 部品は「手前（+z）の辺」向きに作ってある。q 回（90度ずつ、three の rotation.y = q·π/2）回すと、
// 手前は DIR[q]、右（+x）は RIGHT[q]（＝DIR[q+1]）の向きになる（[x, z] の格子の向き）
export const DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];
export const RIGHT = [[1, 0], [0, -1], [-1, 0], [0, 1]];
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const at = (T, x, z) => x < 0 || z < 0 || x >= N || z >= N ? 'sea' : T[z * N + x];

// 島ごとの塗り分けのずれ（陸のマスの数から。種を持たない戦闘画面の島 snap.T でも同じになる）
const PH = new WeakMap(), phase = T => { if (!PH.has(T)) PH.set(T, T.filter(isLand).length % 7); return PH.get(T); };
// 岸の種類：海に面した陸のマスは 'cliff'（岩の崖）か 'beach'（砂浜）。島の中心からの向きでゆるく塗り分ける（ひと続きの崖と浜）。それ以外は null
export function shoreKind(T, k) {
  if (!isLand(T[k])) return null;
  const x = k % N, z = k / N | 0;
  if (!DIR.some(([a, b]) => at(T, x + a, z + b) === 'sea')) return null;
  return Math.sin(Math.atan2(z - C0, x - C0) * 3 + 1.3 + phase(T)) > .15 ? 'cliff' : 'beach';
}

// 島の格子から、置く部品の並び [{ p: 部品の名前, k: マス, q: 回す回数 }] を作る（決定論）
export function assembleIsland(T) {
  const out = [];
  for (let k = 0; k < N * N; k++) {
    if (!isLand(T[k])) continue;
    const x = k % N, z = k / N | 0, kind = shoreKind(T, k);
    const sea = q => at(T, x + DIR[q][0], z + DIR[q][1]) === 'sea';
    for (let q = 0; q < 4; q++) {
      const [a, b] = DIR[q], nt = at(T, x + a, z + b);
      if (nt === 'water') { out.push({ p: 'bank', k, q }); continue; }
      if (nt !== 'sea') continue;
      out.push({ p: kind === 'cliff' ? 'cliff' + (hash(k * 4 + q) * 3 | 0) : 'beach', k, q });
      if (sea((q + 1) % 4)) out.push({ p: kind + 'Corner', k, q }); // 手前と右の両方が海：出っ張った角
      if (kind !== 'beach') continue;
      // 砂浜の坂の端：横の隣も同じ砂浜で続くか、出っ張った角なら要らない。それ以外はふたをする（崖は柱の横が閉じているので要らない）
      for (const [s, name] of [[1, 'beachEndR'], [-1, 'beachEndL']]) {
        const sx = x + RIGHT[q][0] * s, sz = z + RIGHT[q][1] * s, st = at(T, sx, sz);
        if (st === 'sea') continue;
        const goes = isLand(st) && at(T, sx + a, sz + b) === 'sea' && shoreKind(T, sz * N + sx) === 'beach';
        if (!goes) out.push({ p: name, k, q });
      }
    }
  }
  return out;
}
