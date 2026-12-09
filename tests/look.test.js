// 質感タイルの貼り先の決め方（three を使わない部分 look.js）と、公開用タイルの大きさ
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TILES, groundKind, bldKind, roadMask } from '../look.js';
import { readGlb, GLB } from '../glb.js';
import { N, genIsland, isLand } from '../rules.js';

// 文字の色（#rrggbb、sRGB）を、glb の頂点の色と同じ線形の 0〜1 に直す
const lin = h => [1, 3, 5].map(i => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });

test('建物の色：瓦は赤い屋根、漆喰は生成り、木は茶、石は灰ベージュ。金・緑・紺・旗の赤は貼らない', () => {
  const k = h => bldKind(...lin(h));
  for (const h of ['#b5523b', '#9c4330', '#7f3324']) assert.equal(k(h), 'roof', h);
  for (const h of ['#f1e6cf', '#e6d8b8', '#f6efe0', '#d4c7a9']) assert.equal(k(h), 'plaster', h);
  for (const h of ['#7a5233', '#5d3a20', '#6b482c', '#ad6237', '#92643a']) assert.equal(k(h), 'wood', h);
  for (const h of ['#b1a586', '#b5a989', '#c1b392', '#a99b7b']) assert.equal(k(h), 'stone', h);
  for (const h of ['#d9b76b', '#d6ae5e', '#1e2c50', '#3a8f49', '#2f5d9a', '#b23a3a', '#ac3838']) assert.equal(k(h), null, h);
});

test('地面の色：緑は草、砂色は砂、灰ベージュは岩', () => {
  const k = h => groundKind(...lin(h));
  for (const h of ['#74b84c', '#78b84e', '#6aa845']) assert.equal(k(h), 'grass', h);
  for (const h of ['#efd9a0', '#d6bd85', '#d9c48a']) assert.equal(k(h), 'sand', h);
  for (const h of ['#a99d82', '#b6a98c', '#cdc0a2', '#9d927b', '#a7ad86']) assert.equal(k(h), 'rock', h);
});

test('実際の glb の頂点の色：建物15種のどれにも屋根か壁が貼られ、岸の部品の草・砂・岩が3種そろう', () => {
  const colors = f => { // 頂点の色（線形の 0〜1）をすべて返す
    const { json, bin } = readGlb(new Uint8Array(fs.readFileSync(f))), dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength), out = [];
    for (const m of json.meshes) for (const p of m.primitives) {
      const a = json.accessors[p.attributes.COLOR_0], bv = json.bufferViews[a.bufferView], comp = a.type === 'VEC4' ? 4 : 3, sz = a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1;
      for (let i = 0; i < a.count; i++) {
        const o = (bv.byteOffset || 0) + (a.byteOffset || 0) + i * (bv.byteStride || comp * sz);
        out.push([0, 1, 2].map(j => a.componentType === 5126 ? dv.getFloat32(o + j * 4, true) : a.componentType === 5123 ? dv.getUint16(o + j * 2, true) / 65535 : dv.getUint8(o + j) / 255));
      }
    }
    return out;
  };
  for (const [t, url] of Object.entries(GLB.blds)) {
    const kinds = new Set(colors(url).map(c => bldKind(...c)));
    assert.ok(kinds.has('roof') || kinds.has('plaster') || kinds.has('wood') || kinds.has('stone'), `${t}：貼る所がある`);
  }
  assert.ok(new Set(colors(GLB.blds.house).map(c => bldKind(...c))).has('roof'), '家に瓦');
  const gk = new Set(colors(GLB.kit).map(c => groundKind(...c)));
  for (const n of ['grass', 'sand', 'rock']) assert.ok(gk.has(n), '岸の部品に ' + n);
});

test('土の道：建物のマスを結び、建物のないマスと海には敷かない。建物が1つ以下なら敷かない', () => {
  const T = genIsland(1), grass = [...Array(N * N).keys()].filter(k => T[k] === 'grass');
  assert.equal(roadMask([], T).every(v => v === 0), true);
  assert.equal(roadMask([{ k: grass[0] }], T).every(v => v === 0), true);
  const a = grass.find(k => k % N === 9 && (k / N | 0) === 14), b = a + 5 + 4 * N; // 右へ5・下へ4（固定の島の陸の上）
  assert.ok(T[a] === 'grass' && T[b] === 'grass');
  const m = roadMask([{ k: a }, { k: b }], T);
  assert.equal(m.length, N * N);
  assert.ok(m[a] > 0 && m[b] > 0, '建物のマスは土');
  let n = 0; for (let k = 0; k < N * N; k++) if (m[k] > 0) { n++; assert.ok(isLand(T[k]), '海や池には敷かない'); }
  assert.ok(n >= 9 && n <= 12, '2つを結ぶ道は 5+4+1 マスほど：' + n);
  // 2つの建物のマスが道だけでつながる（4近傍）
  const seen = new Set([a]), q = [a];
  while (q.length) { const c = q.pop(); for (const d of [1, -1, N, -N]) { const j = c + d; if (m[j] > 0 && !seen.has(j)) { seen.add(j); q.push(j); } } }
  assert.ok(seen.has(b), '道で b に着く');
});

test('土の道：3つ以上でも全部がひと続き（いちばん近い建物へつなぐ）', () => {
  const T = genIsland(1), at = (x, z) => z * N + x;
  const blds = [at(11, 13), at(17, 13), at(17, 18), at(11, 18)].filter(k => isLand(T[k])).map(k => ({ k })); // 固定の島の池を避けた四隅
  assert.equal(blds.length, 4);
  const m = roadMask(blds, T), seen = new Set([blds[0].k]), q = [blds[0].k];
  while (q.length) { const c = q.pop(); for (const d of [1, -1, N, -N]) { const j = c + d; if (m[j] > 0 && !seen.has(j)) { seen.add(j); q.push(j); } } }
  for (const b of blds) assert.ok(seen.has(b.k), '建物 ' + b.k + ' に道が届く');
});

test('公開用タイル：9枚そろい、1枚200KB以下', () => {
  assert.deepEqual(Object.keys(TILES).sort(), ['dirt', 'grass', 'plaster', 'rock', 'roof', 'sand', 'stone', 'water', 'wood']);
  for (const [n, f] of Object.entries(TILES)) {
    assert.ok(fs.existsSync(f), n + ' がある：' + f);
    assert.ok(fs.statSync(f).size <= 200 * 1024, n + ' は200KB以下：' + fs.statSync(f).size);
  }
});
