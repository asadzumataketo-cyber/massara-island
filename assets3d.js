// Blender で作った3D素材（glb）の読み込みの薄い層。three r128 の GLTFLoader（index.html が CDN の通常スクリプトで読む）を使う。
// glb がある物だけ置き換える。GLTFLoader が無い・glb が読めない時は null を返し、呼ぶ側は今のコード製の模型を使う。
// 一覧と three を使わない計算（島の組み立て）は glb.js（テストは tests/glb.test.js）。作り方は tools/blender/。
import { N, C0, isLand } from './rules.js';
import { GLB, KIT_PARTS, assembleIsland, shoreKind } from './glb.js';
import { BAKED } from './models.js';
import { loadTex, groundMaterial, buildingMaterial } from './tex.js';
import { bldKind, groundKind, roadMask } from './look.js';
const T = globalThis.THREE;

function load(url) {
  return new Promise(res => {
    if (!T || !T.GLTFLoader) return res(null);
    new T.GLTFLoader().load(url, g => res(g.scene), undefined, e => { console.warn('3D素材を読めませんでした', url, e); res(null); });
  });
}
const firstMesh = root => { let m = null; root && root.traverse(o => { if (!m && o.isMesh) m = o; }); return m; };

/* ---------- 建物 ---------- */
const BLD = new Map(); // 種類 → 元の Mesh（形を全部の複製で共有）
let bldP = null;
// 建物の glb をまとめて読む。1つでも読めたら true
export function loadBuildings() {
  if (!bldP) bldP = Promise.all([loadTex(), ...Object.entries(GLB.blds).map(async ([t, url]) => {
    const m = firstMesh(await load(url)); if (!m) return;
    m.material.dispose(); m.material = BAKED; // 今の模型（bake）と同じ材質：頂点の色・共有（捨てない）
    BLD.set(t, m);
  })]).then(() => { // 質感タイルが読めていたら、色に質感を乗せる材質に替える（屋根=瓦・壁=漆喰/石/木。読めていなければ今のまま）
    const tm = buildingMaterial();
    if (tm) for (const m of BLD.values()) {
      const c = floats(m.geometry.attributes.color, 3), kind = new Float32Array(c.length / 3 * 4);
      for (let i = 0; i < c.length / 3; i++) { const j = ['roof', 'plaster', 'wood', 'stone'].indexOf(bldKind(c[i * 3], c[i * 3 + 1], c[i * 3 + 2])); if (j >= 0) kind[i * 4 + j] = 1; }
      m.geometry.setAttribute('kind', new T.BufferAttribute(kind, 4)); m.material = tm;
    }
    return BLD.size > 0;
  });
  return bldP;
}
// 建物の glb の複製（形と材質を共有するので userData.shared：捨てない。game.js の drop と同じ約束）。無ければ null
export function glbBuilding(t) {
  const src = BLD.get(t); if (!src) return null;
  const m = new T.Mesh(src.geometry, src.material); m.castShadow = m.receiveShadow = true; m.userData.shared = 1;
  return m;
}

/* ---------- 島の地形：岸の部品（terrain-kit.glb）を島の格子に合わせて並べ、1つの Mesh にまとめる ---------- */
const KIT = new Map(); // 部品の名前 → { p: 位置, n: 法線, c: 色（0〜1 の3成分） }
let kitP = null;
// 色は 16bit の正規化（0〜65535）で届く。r128 の getX は正規化を戻さないので、ここで 0〜1 に直す
function floats(attr, n) {
  const sc = attr.normalized ? (attr.array instanceof Uint8Array ? 255 : 65535) : 1, out = new Float32Array(attr.count * n);
  for (let i = 0; i < attr.count; i++) for (let j = 0; j < n; j++) out[i * n + j] = attr.array[i * attr.itemSize + j] / sc;
  return out;
}
// 岸の部品を読む。全部そろったら true
export function loadKit() {
  if (!kitP) kitP = Promise.all([load(GLB.kit), loadTex()]).then(([root]) => {
    if (!root) return false;
    let ok = true;
    for (const name of KIT_PARTS) {
      const m = root.getObjectByName(name); if (!m || !m.isMesh) { console.warn('岸の部品がありません', name); ok = false; continue; }
      const g = m.geometry.toNonIndexed();
      KIT.set(name, { p: floats(g.attributes.position, 3), n: floats(g.attributes.normal, 3), c: floats(g.attributes.color, 3) });
      g.dispose();
    }
    root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    return ok;
  });
  return kitP;
}

// 島の地形（TT：地形の配列）。部品が読めていなければ null。{ mesh, paint(dim), drop() }
// paint(dim)：dim(k) が真のマス（霧の外）を、models.js の paintTiles と同じ式で暗くする
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// calm：戦闘画面用（模様を弱め、建物の足もとの土の輪は無し）。setRoads(blds)：建物のマスを結ぶ土の道を引き直す（建物が増減した時に呼ぶ）
export function buildIsland(TT, calm = false) {
  if (KIT.size < KIT_PARTS.length) return null;
  const pos = [], nor = [], col = [], kind = [], owner = [], c = new T.Color();
  const gk = (r, g, b) => { const i = ['grass', 'sand', 'rock'].indexOf(groundKind(r, g, b)); kind.push(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0, 0); }; // 地面の質感の重み（草・砂・岩・池の水）
  const quad = (k, y, hex) => { // マスの上面（陸は y=0 で平ら。色は paintTiles と同じ。浜のマスは砂、崖のマスは草）
    const x = k % N - C0, z = (k / N | 0) - C0;
    c.set(hex).convertSRGBToLinear(); if (isLand(TT[k])) c.multiplyScalar(.94 + hash(k * 7.3) * .1);
    for (const [a, b] of [[-.5, -.5], [-.5, .5], [.5, .5], [-.5, -.5], [.5, .5], [.5, -.5]]) { pos.push(x + a, y, z + b); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); if (hex === '#4fb3df') kind.push(0, 0, 0, 1); else gk(c.r, c.g, c.b); }
    owner.push(k, k);
  };
  for (let k = 0; k < N * N; k++) {
    const ty = TT[k]; if (ty === 'sea') continue;
    if (ty === 'water') { quad(k, -.16, '#4fb3df'); continue; }
    const kind = shoreKind(TT, k), x = k % N, z = k / N | 0;
    quad(k, 0, ty === 'rock' || ty === 'ore' ? '#a7ad86' : kind === 'beach' ? '#efd9a0' : (x + z) % 2 ? '#74b84c' : '#70b349');
  }
  for (const { p, k, q } of assembleIsland(TT)) { // 部品を q·90度回してマスへ（x' = x cos + z sin、z' = -x sin + z cos）
    const P = KIT.get(p), cs = [1, 0, -1, 0][q], sn = [0, 1, 0, -1][q], cx = k % N - C0, cz = (k / N | 0) - C0;
    for (let i = 0; i < P.p.length; i += 3) {
      const x = P.p[i], z = P.p[i + 2], nx = P.n[i], nz = P.n[i + 2];
      pos.push(cx + x * cs + z * sn, P.p[i + 1], cz - x * sn + z * cs);
      nor.push(nx * cs + nz * sn, P.n[i + 1], -nx * sn + nz * cs);
      col.push(P.c[i], P.c[i + 1], P.c[i + 2]); gk(P.c[i], P.c[i + 1], P.c[i + 2]);
    }
    for (let t = 0; t < P.p.length / 9; t++) owner.push(k);
  }
  const geo = new T.BufferGeometry(), base = Float32Array.from(col), ca = new T.Float32BufferAttribute(col, 3);
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', ca);
  const roadData = new Uint8Array(N * N), roadTex = new T.DataTexture(roadData, N, N, T.LuminanceFormat, T.UnsignedByteType);
  roadTex.magFilter = roadTex.minFilter = T.LinearFilter; roadTex.needsUpdate = true;
  const tm = groundMaterial(roadTex, calm); // 質感タイルが読めていれば草・砂・岩・道の質感を乗せる（読めていなければ今の色のまま）
  if (tm) geo.setAttribute('kind', new T.Float32BufferAttribute(kind, 4));
  const mat = tm || new T.MeshLambertMaterial({ vertexColors: true }), mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true;
  const fog = new T.Color(0x6c7f8c).convertSRGBToLinear();
  const paint = dim => {
    for (let t = 0; t < owner.length; t++) {
      const d = dim(owner[t]);
      for (let i = t * 3; i < t * 3 + 3; i++) {
        c.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]); if (d) c.multiplyScalar(.5).lerp(fog, .35);
        ca.setXYZ(i, c.r, c.g, c.b);
      }
    }
    ca.needsUpdate = true;
  };
  const setRoads = blds => { const m = roadMask(blds, TT); if (calm) for (let k = 0; k < m.length; k++) if (m[k] < 255) m[k] = 0; roadData.set(m); roadTex.needsUpdate = true; };
  return { mesh, paint, setRoads, drop: () => { geo.dispose(); mat.dispose(); roadTex.dispose(); } };
}
