// Blender で作った3D素材（glb）の読み込みの薄い層。three r128 の GLTFLoader（index.html が CDN の通常スクリプトで読む）を使う。
// glb がある物だけ置き換える。GLTFLoader が無い・glb が読めない・島の署名が合わない時は null を返し、呼ぶ側は今のコード製の模型を使う。
// 一覧と three を使わない計算は glb.js（テストは tests/glb.test.js）。作り方は tools/blender/。
import { GLB, islandSig, ownerTile } from './glb.js';
import { BAKED } from './models.js';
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
  if (!bldP) bldP = Promise.all(Object.entries(GLB.blds).map(async ([t, url]) => {
    const m = firstMesh(await load(url)); if (!m) return;
    m.material.dispose(); m.material = BAKED; // 今の模型（bake）と同じ材質：頂点の色・共有（捨てない）
    BLD.set(t, m);
  })).then(() => BLD.size > 0);
  return bldP;
}
// 建物の glb の複製（形と材質を共有するので userData.shared：捨てない。game.js の drop と同じ約束）。無ければ null
export function glbBuilding(t) {
  const src = BLD.get(t); if (!src) return null;
  const m = new T.Mesh(src.geometry, src.material); m.castShadow = m.receiveShadow = true; m.userData.shared = 1;
  return m;
}

/* ---------- 島の地形 ---------- */
// 種 seed の島の地形の glb を読む。地形の配列 TT と署名が合う時だけ { mesh, paint(dim), drop() }、それ以外は null。
// paint(dim)：dim(k) が真のマス（霧の外）を、models.js の paintTiles と同じ式で暗くする
export async function loadIsland(seed, TT) {
  const url = GLB.islands[seed]; if (!url) return null;
  const root = await load(url), src = firstMesh(root); if (!src) return null;
  if (src.userData.sig !== islandSig(TT)) { console.warn('島の glb の形が今の島と違うので使いません', url); src.geometry.dispose(); src.material.dispose(); return null; }
  const geo = src.geometry.toNonIndexed(); src.geometry.dispose(); src.material.dispose(); // 三角形ごとに色を塗り替えるので点を分ける
  // 色は 16bit の正規化（0〜65535）で届く。r128 の getX は正規化を戻さないので、ここで 0〜1 の浮動小数（3成分）に作り直す
  const raw = geo.attributes.color, p = geo.attributes.position, sc = raw.normalized ? (raw.array instanceof Uint8Array ? 255 : 65535) : 1;
  const base = new Float32Array(raw.count * 3);
  for (let i = 0; i < raw.count; i++) for (let j = 0; j < 3; j++) base[i * 3 + j] = raw.array[i * raw.itemSize + j] / sc;
  const c = new T.Float32BufferAttribute(base.slice(), 3); geo.setAttribute('color', c);
  const owner = new Int32Array(p.count / 3);
  for (let t = 0; t < owner.length; t++) { const i = t * 3; owner[t] = ownerTile((p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3, TT); }
  const mat = new T.MeshLambertMaterial({ vertexColors: true });
  const mesh = new T.Mesh(geo, mat); mesh.receiveShadow = true;
  const fog = new T.Color(0x6c7f8c).convertSRGBToLinear(), col = new T.Color();
  const paint = dim => {
    for (let t = 0; t < owner.length; t++) {
      const d = owner[t] >= 0 && dim(owner[t]);
      for (let i = t * 3; i < t * 3 + 3; i++) {
        col.setRGB(base[i * 3], base[i * 3 + 1], base[i * 3 + 2]); if (d) col.multiplyScalar(.5).lerp(fog, .35);
        c.setXYZ(i, col.r, col.g, col.b);
      }
    }
    c.needsUpdate = true;
  };
  return { mesh, paint, drop: () => { geo.dispose(); mat.dispose(); } };
}
