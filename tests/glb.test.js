// Blender で作った3D素材（glb）と、その読み込みの three を使わない部分（glb.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readGlb, triangles, GLB, KIT_PARTS, shoreKind, assembleIsland, DIR, RIGHT } from '../glb.js';
import { genIsland, N, BD, isLand } from '../rules.js';

// 最小の glb を組み立てる（JSON の塊＋バイナリの塊）
function makeGlb(json, bin = Buffer.alloc(0)) {
  const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, c)]);
  const j = pad(Buffer.from(JSON.stringify(json)), 0x20), b = pad(bin, 0);
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4);
  const ch = (buf, type) => { const h = Buffer.alloc(8); h.writeUInt32LE(buf.length, 0); h.writeUInt32LE(type, 4); return Buffer.concat([h, buf]); };
  const body = Buffer.concat([ch(j, 0x4e4f534a), ...(bin.length ? [ch(b, 0x004e4942)] : [])]);
  head.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head, body]);
}

test('glb を読む：JSON を取り出し、glb でない物は断る', () => {
  const g = readGlb(makeGlb({ asset: { version: '2.0' } }, Buffer.from([1, 2, 3, 4])));
  assert.equal(g.json.asset.version, '2.0');
  assert.equal(g.bin.length, 4);
  assert.throws(() => readGlb(Buffer.from('not a glb at all')));
});

test('三角形の数：索引ありは索引の数÷3、索引なしは頂点の数÷3', () => {
  const json = { accessors: [{ count: 30 }, { count: 12 }], meshes: [{ primitives: [{ attributes: { POSITION: 1 }, indices: 0 }, { attributes: { POSITION: 1 } }] }] };
  assert.equal(triangles(json), 10 + 4);
});

test('建物の glb の一覧：rules.js の建物15種すべて', () => {
  assert.deepEqual(Object.keys(GLB.blds).sort(), Object.keys(BD).sort());
});

/* ---------- 島の組み立て（どの島にも使える） ---------- */
const at = (T, x, z) => x < 0 || z < 0 || x >= N || z >= N ? 'sea' : T[z * N + x];
const SEEDS = [1, 2, 3, 42, 660186223, 123456789, 987654321, 31337];

test('岸の種類：海に面した陸だけが崖か浜、内陸と海は null', () => {
  for (const seed of SEEDS) {
    const T = genIsland(seed);
    for (let k = 0; k < N * N; k++) {
      const x = k % N, z = k / N | 0, coast = isLand(T[k]) && DIR.some(([a, b]) => at(T, x + a, z + b) === 'sea');
      const s = shoreKind(T, k);
      if (coast) assert.ok(s === 'cliff' || s === 'beach', `種${seed} マス${k}`); else assert.equal(s, null);
    }
  }
});

test('組み立て：海に面した辺ごとに、そのマスの岸の種類の辺の部品がちょうど1つ（向きは外向き）', () => {
  for (const seed of SEEDS) {
    const T = genIsland(seed), parts = assembleIsland(T);
    for (let k = 0; k < N * N; k++) {
      if (!isLand(T[k])) { assert.ok(!parts.some(p => p.k === k), `海や池のマス${k}に部品`); continue; }
      const x = k % N, z = k / N | 0;
      DIR.forEach(([a, b], q) => {
        const mine = parts.filter(p => p.k === k && p.q === q && !/Corner|End/.test(p.p));
        const nt = at(T, x + a, z + b);
        if (nt === 'sea') { assert.equal(mine.length, 1, `種${seed} マス${k} 向き${q}`); assert.ok(mine[0].p.startsWith(shoreKind(T, k)), mine[0].p); }
        else if (nt === 'water') assert.deepEqual(mine.map(p => p.p), ['bank']);
        else assert.equal(mine.length, 0);
      });
    }
  }
});

test('組み立て：出っ張った角（隣り合う2辺が海）ごとに角の部品が1つ。角の部品の右と前がその2辺を向く', () => {
  for (const seed of SEEDS) {
    const T = genIsland(seed), parts = assembleIsland(T);
    for (let k = 0; k < N * N; k++) {
      if (!isLand(T[k])) continue;
      const x = k % N, z = k / N | 0, sea = DIR.map(([a, b]) => at(T, x + a, z + b) === 'sea');
      const isR = (q, i) => DIR[i][0] === RIGHT[q][0] && DIR[i][1] === RIGHT[q][1];
      const want = [0, 1, 2, 3].filter(q => sea[q] && sea[DIR.findIndex((d, i) => isR(q, i))]).length;
      const got = parts.filter(p => p.k === k && /Corner/.test(p.p));
      assert.equal(got.length, want, `種${seed} マス${k}`);
      for (const p of got) {
        assert.ok(sea[p.q] && sea[DIR.findIndex((d, i) => isR(p.q, i))], `角の向き q=${p.q}`);
        assert.ok(p.p.startsWith(shoreKind(T, k)));
      }
    }
  }
});

test('組み立て：同じ島なら同じ部品の並び（決定論）', () => {
  const T = genIsland(7);
  assert.deepEqual(assembleIsland(T), assembleIsland([...T]));
});

// ---- 作った glb そのもの（tools/blender/make_assets.py の出力）----
const file = p => new URL('../' + p, import.meta.url);
const posBounds = (g, meshes = g.json.meshes) => { const m = meshes.flatMap(m => m.primitives.map(p => g.json.accessors[p.attributes.POSITION])); return { min: [0, 1, 2].map(i => Math.min(...m.map(a => a.min[i]))), max: [0, 1, 2].map(i => Math.max(...m.map(a => a.max[i]))) }; };

for (const [t, p] of Object.entries(GLB.blds)) {
  test(`建物の glb（${t}）：200KB以下・3000三角形以下・頂点の色つき・1マスに収まり地面に立つ`, () => {
    const buf = fs.readFileSync(file(p));
    assert.ok(buf.length <= 200 * 1024, `大きさ ${buf.length} バイト`);
    const g = readGlb(buf), tri = triangles(g.json);
    assert.ok(tri > 50 && tri <= 3000, `三角形 ${tri}`);
    assert.ok(g.json.meshes.every(m => m.primitives.every(q => 'COLOR_0' in q.attributes)), '頂点の色');
    const b = posBounds(g);
    assert.ok(Math.abs(b.min[1]) < .01, `底の高さ ${b.min[1]}`);
    for (const i of [0, 2]) assert.ok(b.min[i] >= -.5001 && b.max[i] <= .5001, `横幅 ${b.min[i]}〜${b.max[i]}`);
  });
}

test('岸の部品の glb：200KB以下・部品がすべて名前で入っている・どれも陸の上面（y=0）より上に出ない', () => {
  const buf = fs.readFileSync(file(GLB.kit));
  assert.ok(buf.length <= 200 * 1024, `大きさ ${buf.length} バイト`);
  const g = readGlb(buf);
  for (const n of KIT_PARTS) {
    const node = g.json.nodes.find(o => o.name === n); assert.ok(node, `部品 ${n}`);
    const b = posBounds(g, [g.json.meshes[node.mesh]]);
    assert.ok(b.max[1] <= .001, `${n} の高さ ${b.max[1]}`);
    assert.ok('COLOR_0' in g.json.meshes[node.mesh].primitives[0].attributes);
  }
});
