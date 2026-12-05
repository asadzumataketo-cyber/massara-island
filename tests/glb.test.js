// Blender で作った3D素材（glb）と、その読み込みの three を使わない部分（glb.js）。
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { islandSig, readGlb, triangles, ownerTile, GLB } from '../glb.js';
import { genIsland, N, C0, isLand } from '../rules.js';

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

test('島の署名：同じ島なら同じ、1マス違えば違う', () => {
  const T = genIsland(42);
  assert.equal(islandSig(T), islandSig([...T]));
  const U = [...T]; U[100] = U[100] === 'sea' ? 'grass' : 'sea';
  assert.notEqual(islandSig(T), islandSig(U));
  assert.match(islandSig(T), /^[0-9a-f]{8}$/);
});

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

test('三角形の持ち主のマス：陸の崖や浜は外へはみ出しても、いちばん近い陸（池も含む）のマス', () => {
  const T = new Array(N * N).fill('sea'), k = 5 * N + 7, w = 5 * N + 8, x = 7 - C0, z = 5 - C0;
  T[k] = 'grass'; T[w] = 'water';
  assert.equal(ownerTile(x, z, T), k, 'マスの中');
  assert.equal(ownerTile(x - .53, z, T), k, '左の崖（海のマスへ少しはみ出す）');
  assert.equal(ownerTile(x - .2, z + .8, T), k, '手前の浜の坂の下');
  assert.equal(ownerTile(x + 1, z, T), w, '池');
  assert.equal(ownerTile(x - 3, z, T), -1, '海の真ん中');
});

// ---- 作った glb そのもの（tools/blender/make_assets.py の出力）----
const at = p => new URL('../' + p, import.meta.url);
const posBounds = g => { const m = g.json.meshes.flatMap(m => m.primitives.map(p => g.json.accessors[p.attributes.POSITION])); return { min: [0, 1, 2].map(i => Math.min(...m.map(a => a.min[i]))), max: [0, 1, 2].map(i => Math.max(...m.map(a => a.max[i]))) }; };

for (const [t, p] of Object.entries(GLB.blds)) {
  test(`建物の glb（${t}）：200KB以下・数千三角形以下・頂点の色つき・1マスに収まり地面に立つ`, () => {
    const buf = fs.readFileSync(at(p));
    assert.ok(buf.length <= 200 * 1024, `大きさ ${buf.length} バイト`);
    const g = readGlb(buf), tri = triangles(g.json);
    assert.ok(tri > 50 && tri <= 3000, `三角形 ${tri}`);
    assert.ok(g.json.meshes.every(m => m.primitives.every(q => 'COLOR_0' in q.attributes)), '頂点の色');
    const b = posBounds(g);
    assert.ok(Math.abs(b.min[1]) < .01, `底の高さ ${b.min[1]}`);
    for (const i of [0, 2]) assert.ok(b.min[i] >= -.5 && b.max[i] <= .5, `横幅 ${b.min[i]}〜${b.max[i]}`);
  });
}

for (const [seed, p] of Object.entries(GLB.islands)) {
  test(`島の glb（種 ${seed}）：200KB以下・署名がその島と一致・陸の上面より上に何も無い（マスは平ら）`, () => {
    const buf = fs.readFileSync(at(p));
    assert.ok(buf.length <= 200 * 1024, `大きさ ${buf.length} バイト`);
    const g = readGlb(buf), T = genIsland(+seed);
    const node = g.json.nodes.find(n => n.extras && n.extras.sig);
    assert.ok(node, '署名の入った節');
    assert.equal(node.extras.sig, islandSig(T));
    const tri = triangles(g.json);
    assert.ok(tri > T.filter(isLand).length && tri <= 8000, `三角形 ${tri}`);
    const b = posBounds(g);
    assert.ok(b.max[1] <= .001, `いちばん高い所 ${b.max[1]}`);
    assert.ok(g.json.meshes.every(m => m.primitives.every(q => 'COLOR_0' in q.attributes)), '頂点の色');
  });
}
