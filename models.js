// まっさら島 3Dの模型。兵・隊長・設備の見た目をここで作る。
// three.js r128 は index.html が CDN の通常スクリプトで読み込む（グローバルの THREE）。ここはそれを使うだけ。
// Node のテスト（npm test）からは読み込まない。確認は tools/models-check.mjs（Playwright）で行う。
import { N, C0, nb } from './rules.js';
import { seaTexture } from './tex.js';
const T = globalThis.THREE;

/* ---------- 島の建物用（game.js から移した。見た目は変えない） ---------- */
// 色は sRGB で書き、線形に直して材質へ渡す（描画器は setupLook で sRGB 出力。こうすると書いた色のまま見える）
export const L = c => new T.MeshLambertMaterial({ color: new T.Color(c).convertSRGBToLinear() });
export const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
export const cone = (r, h, c, x = 0, y = 0, z = 0, s = 6) => { const m = new T.Mesh(new T.ConeGeometry(r, h, s), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; };
export const cyl = (r, h, c, x = 0, y = 0, z = 0, s = 8) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, h, s), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; };


/* ---------- 島の地形と建物（ホームと戦闘画面で同じ描き方を使う） ---------- */
const P = k => [k % N - C0, (k / N | 0) - C0];
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const O = new T.Object3D(), col = new T.Color(), fogC = new T.Color(0x6c7f8c).convertSRGBToLinear();
// mesh：N*N 個の InstancedMesh、TT：地形の配列、dim(k)：暗くするタイル（自分の島の霧の外）
export function paintTiles(mesh, TT, dim = () => false) {
  for (let k = 0; k < N * N; k++) {
    const [x, z] = P(k), ty = TT[k]; let h = .6, y = -.3, c;
    if (ty === 'sea') { h = .05; y = -.6; c = '#3d9cd0'; }
    else if (ty === 'water') { h = .2; y = -.45; c = '#4fb3df'; }
    else { const shore = nb(k).some(j => TT[j] === 'sea'); c = shore ? '#efd9a0' : ((k % N + (k / N | 0)) % 2 ? '#74b84c' : '#70b349'); if (ty === 'rock' || ty === 'ore') c = '#a7ad86'; }
    O.position.set(x, y, z); O.scale.set(1, h, 1); O.updateMatrix(); mesh.setMatrixAt(k, O.matrix);
    col.set(c).convertSRGBToLinear(); if (ty !== 'sea' && ty !== 'water') col.multiplyScalar(.94 + hash(k * 7.3) * .1); // 草や砂の色を1マスずつ少し揺らす（方眼紙に見せない）
    if (ty !== 'sea' && dim(k)) col.multiplyScalar(.5).lerp(fogC, .35); mesh.setColorAt(k, col);
  }
  mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true;
}

export function bldModel(b) {
  const g = new T.Group(), t = b.t;
  const roof = (r, h, c, y) => { const m = cone(r, h, c, 0, y, 0, 4); m.rotation.y = Math.PI / 4; return m; };
  // 石の土台（建物を地面に据える。畑・石切り場・温泉・井戸は地面そのものなので付けない）
  if (!['farm', 'quarry', 'onsen', 'well'].includes(t)) g.add(box(.86, .05, .76, '#cdbf9c'));
  if (t === 'hut') { g.add(box(.7, .42, .6, '#b07a4a')); g.add(roof(.62, .38, '#7a4a2a', .42)); g.add(cyl(.12, .06, '#ee7a2f', .45, 0, .35)); }
  if (t === 'house') { g.add(box(.72, .5, .62, '#f1e6cf')); g.add(roof(.62, .38, '#c8553a', .5)); g.add(box(.14, .24, .02, '#7a4b2a', 0, 0, .32)); }
  if (t === 'lumber') { g.add(box(.7, .38, .55, '#8a5a32')); g.add(box(.78, .06, .62, '#5d3a20', 0, .38)); [-.25, 0, .25].forEach(z => { const l = cyl(.07, .5, '#c08a55'); l.rotation.z = Math.PI / 2; l.position.set(.5, .08, z); g.add(l); }); }
  if (t === 'quarry') { g.add(box(.8, .12, .8, '#b9bcbd')); g.add(box(.3, .3, .3, '#9a9e9f', -.2, .12, .1)); g.add(box(.22, .22, .22, '#8d9192', .2, .12, -.15)); }
  if (t === 'farm') { g.add(box(.9, .06, .9, '#7a5233')); for (let i = -1; i <= 1; i++) g.add(box(.85, .08, .12, '#9bd35a', 0, .06, i * .28)); }
  if (t === 'fisher') { g.add(box(.6, .36, .5, '#5c8fb0')); g.add(roof(.5, .3, '#2f5d7a', .36)); g.add(box(.5, .04, .2, '#a07040', 0, .05, .4)); }
  if (t === 'store') { g.add(box(.85, .55, .7, '#a8743f')); g.add(box(.9, .08, .75, '#6b4a2a', 0, .55)); g.add(box(.3, .35, .02, '#5a3a1a', 0, 0, .36)); }
  if (t === 'mine') { g.add(box(.8, .35, .6, '#6d6460')); g.add(box(.36, .3, .05, '#1a1a1a', 0, 0, .31)); g.add(box(.5, .05, .05, '#7a5233', 0, .32, .32)); }
  if (t === 'well') { g.add(cyl(.25, .3, '#9a9e9f', 0, 0, 0, 10)); g.add(cyl(.2, .02, '#3d9cd0', 0, .3, 0, 10)); g.add(box(.04, .5, .04, '#7a5233', -.22, .3)); g.add(box(.04, .5, .04, '#7a5233', .22, .3)); g.add(box(.55, .06, .3, '#c8553a', 0, .78)); }
  if (t === 'onsen') { g.add(cyl(.42, .12, '#9a9e9f', 0, 0, 0, 12)); g.add(cyl(.36, .02, '#9ee0f0', 0, .12, 0, 12)); }
  if (t === 'tower') { [-.22, .22].forEach(x => [-.22, .22].forEach(z => g.add(box(.06, 1.1, .06, '#7a5233', x, 0, z)))); g.add(box(.6, .08, .6, '#8a5a32', 0, 1.1)); g.add(roof(.48, .35, '#8e2f2f', 1.18)); }
  if (t === 'hideout') { g.add(box(.62, .34, .52, '#3b3f46')); g.add(roof(.52, .3, '#22252a', .34)); g.add(box(.12, .1, .02, '#ffd36b', .15, .18, .27)); }
  if (t === 'barracks') { g.add(box(.85, .45, .65, '#b9a48a')); g.add(box(.9, .07, .7, '#8e2f2f', 0, .45)); g.add(cyl(.02, .8, '#555', .38, .45, .28)); g.add(box(.25, .14, .02, '#d9443a', .51, 1.05, .28)); }
  const [x, z] = P(b.k); g.position.set(x, 0, z); g.rotation.y = (hash(b.k) * 4 | 0) * Math.PI / 2; g.userData.k = b.k; return g;
}
/* ---------- 光と影（game.js が島の描画器に使う） ---------- */
// 昼下がりの地中海：暖かい太陽を少し低めから当てて影を長く、空の光は青く・地面の照り返しは草色にして、面の向きで明暗がつくように
export const SKY = { top: '#2f6fc0', mid: '#7fb6e6', horizon: '#dcebf0', fog: '#c9e2ee' };
export function setupLook(renderer, scene) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = .98;
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const hemi = new T.HemisphereLight(0xB9DBFF, 0x5E7A3A, 0.62);
  const sun = new T.DirectionalLight(0xFFDDB0, 2.1);
  sun.position.set(-6, 9, 8); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 1, far: 40 });
  scene.add(hemi, sun);
  return { hemi, sun };
}

/* ---------- 空：上は濃い青、地平線は白っぽい靄（球の内側に色の段々を描くだけ。描画1回） ---------- */
export function makeSky() {
  const u = { top: { value: lin(SKY.top) }, mid: { value: lin(SKY.mid) }, hor: { value: lin(SKY.horizon) } };
  const m = new T.ShaderMaterial({
    uniforms: u, side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top, mid, hor; varying vec3 vP;
      void main(){ float h = vP.y; vec3 c = h > .12 ? mix(mid, top, smoothstep(.12, .7, h)) : mix(hor, mid, smoothstep(-.02, .12, h));
        gl_FragColor = linearToOutputTexel(vec4(c, 1.0)); }`
  });
  const s = new T.Mesh(new T.SphereGeometry(190, 24, 12), m); s.renderOrder = -10; s.frustumCulled = false;
  return s;
}

/* ---------- 海：岸の近くは浅い青緑、沖は深い青。さざ波のきらめきと、岸に寄せる白波（描画1回） ---------- */
// field：gfx.js の shoreField（N×N、陸までの近さ 0〜255）。update(秒) で波を進める
export function makeSea(field) {
  const tex = new T.DataTexture(field, N, N, T.LuminanceFormat, T.UnsignedByteType);
  tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
  const u = T.UniformsUtils.merge([T.UniformsLib.fog, { t: { value: 0 }, deep: { value: lin('#1b5c9a') }, shal: { value: lin('#33b8cf') }, foam: { value: lin('#f4fbff') }, sunDir: { value: new T.Vector3(-6, 9, 8).normalize() } }]);
  u.shore = { value: tex };
  Object.assign(u, { wt: { value: null }, wa: { value: new T.Vector3(1, 1, 1) }, wk: { value: 0 } }); // 浅瀬のタイル（tex.js の seaTexture が読めたら入れる。読めなければ今のまま）
  const m = new T.ShaderMaterial({
    uniforms: u, fog: true,
    vertexShader: `varying vec2 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float t; uniform vec3 deep, shal, foam, sunDir; uniform sampler2D shore, wt; uniform vec3 wa; uniform float wk; varying vec2 vW;
      #include <fog_pars_fragment>
      void main(){
        vec2 uv = (vW + vec2(${(C0 + .5).toFixed(2)})) / ${N.toFixed(1)};
        float s = (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) ? 0. : texture2D(shore, uv).r;
        // さざ波：向きの違う波を重ね、その傾きで光る所を作る
        float a = sin(vW.x * 1.7 + t * 1.3) + sin(vW.y * 2.1 - t * 1.1) + .6 * sin((vW.x + vW.y) * 3.3 + t * 2.0);
        float gx = 1.7 * cos(vW.x * 1.7 + t * 1.3) + 2. * cos((vW.x + vW.y) * 3.3 + t * 2.0);
        float gz = 2.1 * cos(vW.y * 2.1 - t * 1.1) + 2. * cos((vW.x + vW.y) * 3.3 + t * 2.0);
        vec3 n = normalize(vec3(-gx * .06, 1., -gz * .06));
        vec3 c = mix(deep, shal, smoothstep(.0, .75, s));
        c *= .93 + .07 * a / 2.6;
        // 浅瀬のタイル：波とは別にゆっくり流す。大きさの違う2枚を重ねて繰り返しを隠し、岸に近いほど濃く出す
        if (wk > 0.) {
          vec3 w1 = pow(texture2D(wt, vW * .13 + vec2(t * .010, t * .007)).rgb, vec3(2.2)) / wa, w2 = pow(texture2D(wt, vW * .047 - vec2(t * .004, t * .006)).rgb, vec3(2.2)) / wa;
          c *= mix(vec3(1.), clamp(w1 * pow(w2, vec3(.6)), .4, 1.8), wk * (.55 + .45 * smoothstep(0., .6, s)));
        }
        float glint = pow(max(dot(reflect(-sunDir, n), normalize(vec3(.4, .8, .45))), 0.), 40.);
        c += vec3(1., .95, .85) * glint * .55;
        // 白波：岸に向かって寄せる帯
        float band = sin(s * 22. - t * 2.2 + a * .6);
        float f = smoothstep(.55, .86, s) * smoothstep(.55, 1., band);
        c = mix(c, foam, f * .7 + smoothstep(.8, .86, s) * .5);
        gl_FragColor = linearToOutputTexel(vec4(c, 1.0));
        #include <fog_fragment>
      }`
  });
  seaTexture(u);
  const sea = new T.Mesh(new T.PlaneGeometry(400, 400), m); sea.rotation.x = -Math.PI / 2; sea.position.y = -.42;
  sea.userData.update = sec => { u.t.value = sec; };
  sea.userData.drop = () => { tex.dispose(); m.dispose(); sea.geometry.dispose(); };
  return sea;
}

/* ---------- 雲：白い玉を寄せた低い雲を、島のまわりにゆっくり流す（影は落とさない） ---------- */
let CLOUD = null;
export function makeClouds(n = 4) {
  if (!CLOUD) CLOUD = new T.MeshLambertMaterial({ color: lin('#ffffff'), emissive: lin('#8fa6bf') });
  const g = new T.Group(), list = [];
  for (let i = 0; i < n; i++) {
    const parts = [];
    for (let j = 0; j < 5; j++) { const q = new T.IcosahedronGeometry(1, 1); const r = .7 + hash(i * 9 + j) * .7; q.scale(r * 1.4, r * .8, r); q.translate((j - 2) * 1.1, hash(i + j * 3) * .4, (hash(i * 5 + j) - .5) * 1.2); parts.push(q); }
    const geo = joinGeos(parts); parts.forEach(q => q.dispose());
    const m = new T.Mesh(geo, CLOUD); const a = i / n * Math.PI * 2 + hash(i) * .8, d = 34 + hash(i + 7) * 14;
    m.position.set(Math.cos(a) * d, 3 + hash(i + 3) * 3, Math.sin(a) * d); m.scale.setScalar(1.4 + hash(i + 11));
    g.add(m); list.push({ m, a, d, sp: .006 + hash(i + 13) * .006 });
  }
  g.userData.update = dt => list.forEach(c => { c.a += c.sp * dt; c.m.position.x = Math.cos(c.a) * c.d; c.m.position.z = Math.sin(c.a) * c.d; });
  return g;
}
// 位置と法線だけの形をつなげる
function joinGeos(list) {
  const pos = [], nor = [];
  for (const q0 of list) { const q = q0.index ? q0.toNonIndexed() : q0; pos.push(...q.attributes.position.array); nor.push(...q.attributes.normal.array); if (q !== q0) q.dispose(); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  return g;
}

/* ---------- まとめ描き：島の描き方（色ごとの小さな Mesh の集まり）を1つの Mesh に焼き込む ---------- */
// 面ごとの法線にして角を立て（ローポリの立体感）、地面に近いほど少し暗くする（接地の陰り）。
// 材質は全部で1つを共有（userData.keep：捨てない）。元の部品の形と材質はここで捨てる（bldModel などが毎回新しく作る物だけを渡すこと）
export const BAKED = new T.MeshLambertMaterial({ vertexColors: true }); BAKED.userData.keep = 1;
export function bake(g) {
  g.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(g.matrixWorld).invert(), m4 = new T.Matrix4(), pos = [], cs = [];
  g.traverse(m => {
    if (!m.isMesh) return;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.applyMatrix4(m4.multiplyMatrices(inv, m.matrixWorld));
    const c = m.material.color, e = m.material.emissive, p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], p[i + 1], p[i + 2]);
      const f = .72 + .28 * Math.min(1, Math.max(0, p[i + 1]) / .3);
      cs.push(Math.min(1, c.r * f + (e ? e.r : 0)), Math.min(1, c.g * f + (e ? e.g : 0)), Math.min(1, c.b * f + (e ? e.b : 0)));
    }
    geo.dispose();
  });
  g.traverse(m => { if (m.isMesh) { if (!m.geometry.userData.keep) m.geometry.dispose(); if (!m.material.userData.keep) m.material.dispose(); } });
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(cs, 3));
  geo.computeVertexNormals(); // つないでいない三角形なので、面ごとの法線になる
  const out = new T.Mesh(geo, BAKED);
  out.castShadow = out.receiveShadow = true;
  out.position.copy(g.position); out.rotation.copy(g.rotation); out.scale.copy(g.scale); out.userData = { ...g.userData };
  return out;
}

/* ---------- 材質：全部品を1つの Mesh にまとめ、真鍮などの金属だけ頂点ごとに光らせる ---------- */
// 色は頂点の色、金属かどうかは頂点の属性 metal（0か1）。描画回数は模型1つにつき1回（風防のガラスだけ別に1回）。
const BODY = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, side: T.DoubleSide });
BODY.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float metal;\nvarying float vMetal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
  s.fragmentShader = s.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vMetal;')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.45, vMetal);')
    .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mix(metalness, 0.4, vMetal);');
};
BODY.customProgramCacheKey = () => 'massara-body';
const GLASS = new T.MeshStandardMaterial({ color: new T.Color('#BFEFFF').convertSRGBToLinear(), roughness: 0.1, metalness: 0, transparent: true, opacity: 0.42, depthWrite: false });

/* ---------- 形（同じ形は使い回す） ---------- */
const GC = new Map();
const memo = (k, f) => { if (!GC.has(k)) GC.set(k, f()); return GC.get(k); };
// 角を丸めた箱。3分割の箱の外周の頂点を、内側の箱から半径 r の位置へ押し出す。
function roundBox(w, h, d, r) {
  const g = new T.BoxGeometry(1, 1, 1, 3, 3, 3), H = [w / 2, h / 2, d / 2];
  r = Math.min(r, H[0] * .9, H[1] * .9, H[2] * .9);
  const p = g.attributes.position.array, n = g.attributes.normal.array, v = [0, 0, 0], inn = [0, 0, 0], df = [0, 0, 0];
  for (let i = 0; i < p.length; i += 3) {
    for (let a = 0; a < 3; a++) {
      const u = p[i + a], au = Math.abs(u);
      v[a] = Math.sign(u) * (au > .4 ? H[a] : H[a] - r);
      inn[a] = Math.max(-(H[a] - r), Math.min(H[a] - r, v[a])); df[a] = v[a] - inn[a];
    }
    const len = Math.hypot(df[0], df[1], df[2]);
    for (let a = 0; a < 3; a++) {
      if (len > 1e-6) { p[i + a] = inn[a] + df[a] / len * r; n[i + a] = df[a] / len; } else p[i + a] = v[a];
    }
  }
  return g;
}
const RB = (w, h, d, r = .03) => memo(`rb${w},${h},${d},${r}`, () => roundBox(w, h, d, r));
const CY = (rt, rb, h, s = 12, open = false) => memo(`cy${rt},${rb},${h},${s},${open}`, () => new T.CylinderGeometry(rt, rb, h, s, 1, open));
const SP = (r, ws = 14, hs = 10, th = Math.PI, ps = 0, pl = Math.PI * 2) => memo(`sp${r},${ws},${hs},${th},${ps},${pl}`, () => new T.SphereGeometry(r, ws, hs, ps, pl, 0, th));
const TO = (R, t, rs = 6, ts = 20, arc = Math.PI * 2) => memo(`to${R},${t},${rs},${ts},${arc}`, () => new T.TorusGeometry(R, t, rs, ts, arc));
const CO = (r, h, s = 8) => memo(`co${r},${h},${s}`, () => new T.ConeGeometry(r, h, s));
const DO = r => memo(`do${r}`, () => new T.DodecahedronGeometry(r, 0));
// 平たい板（XY の輪郭を Z 方向に厚み d で押し出し、厚みの中心を 0 にする）
const EX = (key, pts, d) => memo(`ex${key}${d}`, () => {
  const sh = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
  const g = new T.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g;
});
// 下が V 字に切れたたれ幕（上端が y=0）
const banner = (w, h, n) => [[-w / 2, 0], [w / 2, 0], [w / 2, -h], [0, -h + n], [-w / 2, -h]];
// 下がぎざぎざの布
const rag = (w, h, k) => { const pts = [[-w / 2, 0], [w / 2, 0]]; for (let i = k; i >= 0; i--) pts.push([-w / 2 + w * i / k, -h + (i % 2 ? .035 : 0) - (i * 7 % 3) * .008]); return pts; };

/* ---------- 色 ---------- */
const CC = new Map();
const lin = c => { if (!CC.has(c)) CC.set(c, new T.Color(c).convertSRGBToLinear()); return CC.get(c); };
// 石などの色のばらつき（決まった種で毎回同じ）
const jit = (c, i, a = .07) => { const x = Math.sin(i * 91.7 + 13.1) * 43758.5; const f = 1 + ((x - Math.floor(x)) - .5) * 2 * a; return new T.Color(c).multiplyScalar(f).getStyle(); };

/* ---------- 組み立て道具 ---------- */
// p(形, 色, x, y, z, {rx, ry, rz, s, sx, sy, sz, m:金属, g:ガラス})。回転は Z→X→Y の順（YXZ）。
// sub(位置と向き, 中身) は小さな組（盾・武器など）をまとめて置く。many(中身) は小部品の集まりを1部品と数える。
const _e = new T.Euler(), _q = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
const mat = o => { _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); _q.setFromEuler(_e); const s = o.s || 1; _s.set(o.sx || s, o.sy || s, o.sz || s); return new T.Matrix4().compose(_v.set(o.x || 0, o.y || 0, o.z || 0), _q, _s); };
class Kit {
  constructor() { this.list = []; this.n = 0; this.stack = [new T.Matrix4()]; this.grp = 0; }
  p(geo, col, x = 0, y = 0, z = 0, o = {}) {
    const m = this.stack[this.stack.length - 1].clone().multiply(mat({ ...o, x, y, z }));
    this.list.push({ geo, col, m, metal: o.m ? 1 : 0, glass: !!o.g }); if (!this.grp) this.n++; return this;
  }
  sub(o, f) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(mat(o))); f(); this.stack.pop(); return this; }
  many(f) { this.grp++; f(); this.grp--; if (!this.grp) this.n++; return this; }
}
// 部品を1つの BufferGeometry にまとめる（BufferGeometryUtils を使わない）
function merge(list) {
  let nv = 0, ni = 0;
  for (const q of list) { const c = q.geo.attributes.position.count; nv += c; ni += q.geo.index ? q.geo.index.count : c; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), met = new Float32Array(nv);
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), nm = new T.Matrix3(), v = new T.Vector3();
  let vo = 0, io = 0;
  for (const q of list) {
    const P = q.geo.attributes.position, N = q.geo.attributes.normal, c = lin(q.col);
    nm.getNormalMatrix(q.m);
    for (let i = 0; i < P.count; i++) {
      const j = (vo + i) * 3;
      v.fromBufferAttribute(P, i).applyMatrix4(q.m); pos[j] = v.x; pos[j + 1] = v.y; pos[j + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[j] = v.x; nor[j + 1] = v.y; nor[j + 2] = v.z;
      col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b; met[vo + i] = q.metal;
    }
    if (q.geo.index) { const a = q.geo.index.array; for (let i = 0; i < a.length; i++) idx[io + i] = a[i] + vo; io += a.length; }
    else { for (let i = 0; i < P.count; i++) idx[io + i] = vo + i; io += P.count; }
    vo += P.count;
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3));
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('metal', new T.BufferAttribute(met, 1));
  g.setIndex(new T.BufferAttribute(idx, 1)); return g;
}
// 仕上げ：足元を原点にそろえ、地面に近いほど少し暗くして（簡易の陰り）、Group にする
function finish(k, fly = 0) {
  const solid = k.list.filter(q => !q.glass), glass = k.list.filter(q => q.glass);
  const gs = merge(solid), gg = glass.length ? merge(glass) : null;
  gs.computeBoundingBox(); let minY = gs.boundingBox.min.y;
  if (gg) { gg.computeBoundingBox(); minY = Math.min(minY, gg.boundingBox.min.y); gg.translate(0, -minY, 0); }
  gs.translate(0, -minY, 0);
  const P = gs.attributes.position.array, C = gs.attributes.color.array;
  for (let i = 0; i < P.length; i += 3) { const f = .7 + .3 * Math.min(1, P[i + 1] / .22); C[i] *= f; C[i + 1] *= f; C[i + 2] *= f; }
  const g = new T.Group();
  for (const [geo, m] of [[gs, BODY], [gg, GLASS]]) if (geo) { const me = new T.Mesh(geo, m); me.castShadow = me.receiveShadow = true; g.add(me); }
  g.userData.parts = k.n; g.userData.prims = k.list.length; if (fly) g.userData.fly = 1;
  return g;
}

const PI = Math.PI, H = PI / 2;
const eyes = (k, col, x, y, z, w = .032, h = .055) => k.p(RB(w, h, .02, .009), col, -x, y, z).p(RB(w, h, .02, .009), col, x, y, z);

/* ---------- マルス兵：赤い羽根飾りの兜・こん棒・丸い盾 ---------- */
function mars() {
  const k = new Kit(), SK = '#FFD6B3', ME = '#C9A75C', RD = '#D32F2F', BR = '#8B5A3C', DK = '#4A2E1F';
  for (const s of [-1, 1]) k.p(RB(.12, .08, .16, .03), BR, s * .07, .04, .015).p(CY(.045, .045, .08, 10), SK, s * .07, .11, 0);
  k.p(CY(.15, .19, .13, 14), RD, 0, .21, 0).p(CY(.158, .158, .035, 14), DK, 0, .285, 0).p(CY(.14, .152, .15, 14), RD, 0, .375, 0);
  for (const s of [-1, 1]) k.p(SP(.075, 12, 8, H), ME, s * .15, .425, 0, { rz: -s * .5, m: 1 }).p(CY(.04, .04, .13, 10), SK, s * .19, .345, .02, { rz: s * .25 }).p(SP(.05, 10, 8), SK, s * .215, .275, .05);
  k.p(RB(.34, .36, .035, .015), '#A32626', 0, .3, -.15, { rx: .16 }).p(RB(.36, .06, .2, .025), '#A32626', 0, .455, -.04);
  k.p(RB(.035, .2, .02, .008), BR, .07, .37, .145, { rz: .5 });
  k.p(SP(.17, 16, 12), SK, 0, .6, 0);
  eyes(k, DK, .06, .62, .158);
  k.p(RB(.065, .02, .02, .008), DK, -.065, .675, .155, { rz: -.35 }).p(RB(.065, .02, .02, .008), DK, .065, .675, .155, { rz: .35 });
  k.p(RB(.075, .045, .02, .018), '#8E2420', 0, .538, .155);
  k.p(SP(.187, 16, 8, H), ME, 0, .625, -.01, { m: 1 }).p(CY(.197, .197, .03, 16), ME, 0, .63, -.01, { m: 1 });
  for (const s of [-1, 1]) k.p(RB(.05, .15, .13, .02), ME, s * .168, .555, .005, { m: 1 });
  k.p(RB(.2, .06, .06, .02), ME, 0, .575, -.16, { m: 1 });
  k.p(RB(.05, .05, .14, .02), ME, 0, .815, -.01, { m: 1 });
  k.p(EX('plume', [[-.1, 0], [-.12, .08], [-.05, .15], [.08, .15], [.2, .07], [.12, .0]], .05), RD, 0, .83, .01, { ry: H });
  // こん棒（右手）
  k.sub({ x: -.22, y: .27, z: .06, rx: .3, rz: .3 }, () => { k.p(CY(.024, .03, .24, 8), BR, 0, .09, 0).p(CY(.062, .055, .12, 7), BR, 0, .24, 0); });
  // 盾（左手）。正面は +z
  k.sub({ x: .255, y: .32, z: .06, ry: .95 }, () => {
    k.p(CY(.16, .16, .03, 22), '#A8442E', 0, 0, 0, { rx: H }).p(TO(.16, .022, 8, 28), ME, 0, 0, 0, { m: 1 }).p(SP(.045, 12, 8), ME, 0, 0, .02, { m: 1 });
    k.many(() => { for (let i = 0; i < 8; i++) k.p(SP(.012, 6, 4), ME, Math.cos(i * PI / 4) * .12, Math.sin(i * PI / 4) * .12, .018, { m: 1 }); });
  });
  return finish(k);
}

/* ---------- ディアナ弓兵：緑のフードと外套・弓・肩の鳥 ---------- */
function diana() {
  const k = new Kit(), G = '#3E8E3E', Y = '#D9A84A', W = '#FFF3D6', B = '#7A4A2E', S = '#FFD9B3';
  for (const s of [-1, 1]) k.p(RB(.11, .09, .15, .03), B, s * .065, .045, .01).p(CY(.042, .042, .08, 10), S, s * .065, .12, 0);
  k.p(CY(.13, .17, .14, 14), W, 0, .215, 0).p(CY(.14, .14, .03, 14), B, 0, .285, 0).p(CY(.125, .14, .13, 14), W, 0, .35, 0);
  k.p(RB(.32, .4, .035, .015), G, 0, .27, -.13, { rx: .14 });
  k.p(SP(.16, 14, 8, H), G, 0, .385, -.005, { sy: .55 });
  k.p(RB(.06, .05, .03, .012), Y, 0, .42, .13, { m: 1 });
  for (const s of [-1, 1]) k.p(CY(.038, .038, .12, 10), S, s * .17, .35, .02, { rz: s * .2 }).p(CY(.044, .044, .04, 10), B, s * .182, .31, .025, { rz: s * .2 }).p(SP(.045, 10, 8), S, s * .19, .27, .04);
  k.p(SP(.165, 16, 12), S, 0, .6, 0);
  eyes(k, '#2B1E14', .055, .6, .158, .03, .06);
  k.p(SP(.175, 16, 8, H), Y, 0, .605, -.005).p(RB(.25, .07, .07, .025), Y, 0, .705, .12);
  for (const s of [-1, 1]) k.p(RB(.06, .17, .09, .025), Y, s * .15, .57, .045);
  k.p(SP(.205, 16, 10, PI * .62, H + .95, 2 * PI - 1.9), G, 0, .6, -.015);
  k.p(CO(.1, .18, 7), G, 0, .76, -.16, { rx: -1.1 });
  // 肩の鳥
  k.p(SP(.05, 10, 8), '#4F8FD8', .03, .86, -.04, { sy: .85 }).p(SP(.034, 10, 8), '#4F8FD8', .05, .91, -.01).p(SP(.03, 8, 6), '#FFFFFF', .035, .845, .0).p(CO(.012, .035, 6), '#F08A24', .055, .91, .035, { rx: H });
  k.p(CY(.05, .045, .26, 10), '#7A4A2E', .09, .42, -.17, { rz: -.35 });
  k.many(() => { for (const x of [-.02, .02]) k.p(CY(.006, .006, .12, 4), '#FFF3D6', .17 + x, .6, -.17, { rz: -.35 }); });
  // 弓（右手側 -x）
  k.sub({ x: -.25, y: .37, z: .06, rz: .08 }, () => {
    k.p(TO(.27, .018, 6, 18, 1.9), B, .2, 0, 0, { rz: PI - .95 }).p(CY(.005, .005, .44, 4), W, .2 - .27 * Math.cos(.95), 0, 0).p(RB(.045, .08, .045, .015), B, -.07, 0, 0);
  });
  return finish(k);
}

/* ---------- 歩兵：灰色の作業着・平たい鉄かぶと・スコップ ---------- */
function inf() {
  const k = new Kit(), S = '#FFD6A5', G = '#8C8C8C', D = '#333333', SH = '#555555', W = '#8B5A2B';
  for (const s of [-1, 1]) k.p(RB(.12, .07, .15, .03), D, s * .068, .035, .012).p(RB(.1, .13, .11, .03), G, s * .062, .13, 0);
  k.p(RB(.27, .04, .19, .015), SH, 0, .215, 0).p(RB(.26, .19, .18, .05), G, 0, .325, 0);
  for (const s of [-1, 1]) k.p(RB(.08, .035, .03, .01), G, s * .04, .41, .08, { rz: s * .45 }).p(RB(.075, .16, .085, .028), G, s * .165, .32, 0, { rz: s * .12 }).p(RB(.07, .065, .07, .022), S, s * .18, .215, .01);
  k.p(RB(.035, .09, .02, .008), SH, 0, .33, .092);
  k.p(SP(.155, 16, 12), S, 0, .56, 0);
  eyes(k, '#222222', .05, .56, .145, .028, .06);
  k.p(SP(.18, 16, 8, H), G, 0, .6, -.005, { sy: 1.05, m: 1 }).p(CY(.215, .215, .02, 20), G, 0, .6, -.005, { m: 1 }).p(TO(.215, .012, 6, 28), '#7A7A7A', 0, .6, -.005, { rx: H, m: 1 });
  k.p(RB(.04, .24, .02, .008), '#7A4A2E', -.06, .32, .092, { rz: -.55 }).p(RB(.06, .05, .05, .012), '#7A4A2E', .09, .2, .09);
  // スコップ（-x）
  k.sub({ x: -.22, y: .16, z: .12, rz: -.85, ry: .2 }, () => {
    k.p(CY(.018, .018, .46, 8), W, 0, .2, 0).p(CY(.026, .026, .05, 8), SH, 0, .44, 0, { m: 1 });
    k.p(EX('spade', [[-.065, 0], [.065, 0], [.065, .1], [0, .17], [-.065, .1]], .02), SH, 0, .465, 0, { m: 1 });
  });
  return finish(k);
}

/* ---------- 雷の隊長ユピテル：白いひげ・金の冠・雷の杖 ---------- */
function jupiter() {
  const k = new Kit(), S = '#FFD3A6', W = '#FFFFFF', GD = '#FFD700', BR = '#8B4513', SC = '#5A3A2A';
  for (const s of [-1, 1]) k.p(RB(.12, .06, .16, .025), BR, s * .075, .03, .015).p(CY(.045, .045, .08, 10), S, s * .075, .1, 0);
  k.p(CY(.165, .205, .18, 14), W, 0, .22, 0).p(CY(.17, .17, .035, 14), BR, 0, .31, 0).p(CY(.152, .168, .15, 14), W, 0, .395, 0);
  k.p(RB(.31, .44, .03, .015), W, 0, .3, -.145, { rx: .1 });
  for (const s of [-1, 1]) k.p(CY(.045, .045, .14, 10), S, s * .2, .37, .02, { rz: s * .2 }).p(CY(.052, .052, .05, 12), GD, s * .213, .315, .025, { rz: s * .2, m: 1 }).p(SP(.05, 10, 8), S, s * .222, .27, .04);
  k.p(SP(.18, 16, 12), S, 0, .64, 0);
  for (const s of [-1, 1]) k.p(RB(.09, .18, .2, .04), W, s * .168, .63, -.02).p(RB(.11, .045, .05, .015), W, s * .072, .712, .15, { rz: s * .12 });
  k.p(RB(.3, .2, .1, .04), W, 0, .63, -.135);
  eyes(k, '#3A2A1E', .066, .668, .165, .034, .05);
  k.p(SP(.032, 10, 8), '#F2B48A', 0, .628, .18);
  k.p(CO(.15, .3, 4), W, 0, .46, .12, { rx: PI, ry: PI / 4, sz: .55 }).p(RB(.22, .05, .06, .02), W, 0, .582, .162);
  k.p(CY(.172, .172, .07, 8, true), GD, 0, .805, 0, { m: 1 });
  k.many(() => { for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; k.p(CO(.045, .085, 4), GD, Math.sin(a) * .16, .88, Math.cos(a) * .16, { m: 1 }); } });
  k.p(TO(.06, .012, 6, 10, 2.4), W, .02, .87, -.03, { rz: -.4 });
  k.p(CY(.04, .04, .01, 7), SC, .075, .745, .15, { rx: 1.05 });
  k.many(() => { [[.08, .23, .19, .3], [-.09, .4, .145, .5], [.05, .2, .2, .2]].forEach(([x, y, z, a]) => k.p(CY(.032, .032, .006, 7), SC, x, y, z, { rx: H - .25, rz: a })); });
  // 雷の杖（-x）
  k.sub({ x: -.255, y: .27, z: .05 }, () => {
    k.p(CY(.02, .02, .52, 8), BR, 0, .2, 0);
    k.p(EX('bolt', [[-.02, 0], [.1, .15], [.035, .15], [.11, .3], [-.07, .12], [-.005, .12], [-.08, 0]], .035), GD, 0, .42, 0, { m: 1 });
  });
  return finish(k);
}

/* ---------- 海の隊長ネプトゥヌス：青い体・浮き輪・三叉の槍 ---------- */
function neptune() {
  const k = new Kit(), B = '#55C3FF', W = '#FFFFFF', Y = '#FFD93B', R = '#FF6B6B', N = '#1E2A4D';
  for (const s of [-1, 1]) k.p(RB(.14, .04, .22, .015), Y, s * .085, .02, .06, { ry: -s * .18 }).p(RB(.09, .12, .1, .03), B, s * .075, .1, 0);
  k.p(CY(.17, .185, .24, 16), B, 0, .28, 0);
  k.many(() => { for (let i = 0; i < 8; i++) k.p(TO(.2, .068, 8, 5, PI / 4), i % 2 ? W : R, 0, .245, 0, { rz: i * PI / 4, rx: H }); });
  for (const s of [-1, 1]) k.p(RB(.08, .16, .09, .03), B, s * .205, .38, 0, { rz: s * .15 }).p(RB(.09, .08, .09, .03), B, s * .222, .29, .03);
  k.p(SP(.17, 16, 12), B, 0, .58, 0);
  k.p(SP(.21, 16, 10, PI * .68, H + .85, 2 * PI - 1.7), W, 0, .6, -.01, { sy: .9 });
  eyes(k, N, .058, .6, .162, .032, .062);
  for (const s of [-1, 1]) k.p(RB(.1, .04, .05, .018), W, s * .07, .66, .15, { rz: s * .28 }).p(RB(.12, .06, .06, .025), W, s * .065, .525, .15, { rz: -s * .3 });
  k.p(RB(.06, .05, .06, .02), W, 0, .535, .162);
  k.p(TO(.19, .014, 6, 24), '#5A3A2A', 0, .72, -.01, { rx: H - .25 });
  for (const s of [-1, 1]) k.p(TO(.045, .014, 8, 16), '#C9A75C', s * .055, .76, .14, { rx: -.5, m: 1 }).p(CY(.04, .04, .01, 14), '#7FD0E8', s * .055, .76, .14, { rx: H - .5 });
  // 三叉の槍（-x）
  k.sub({ x: -.26, y: .29, z: .04 }, () => {
    k.p(CY(.018, .018, .56, 8), Y, 0, .2, 0).p(RB(.17, .03, .03, .01), Y, 0, .47, 0);
    for (const x of [-.07, .07]) k.p(RB(.026, .08, .026, .008), Y, x, .52, 0);
    for (const x of [-.07, 0, .07]) k.p(CO(.026, .08, 4), Y, x, x ? .6 : .52, 0);
  });
  return finish(k);
}

/* ---------- 空の隊長ハヤブサもどき：灰色の小さな架空の戦闘機・燃料計・とめ ---------- */
function hayabusa() {
  const k = new Kit(), G = '#9E9E9E', Y = '#FFD200', P = '#A060D0', S = '#FFD6B3', D = '#3A3A3A';
  k.p(SP(.2, 16, 12), G, 0, .26, 0, { sz: 1.45, m: 1 }).p(CO(.13, .16, 16), '#D9B76B', 0, .26, .33, { rx: H, m: 1 }).p(CY(.135, .135, .03, 16), '#B8BCC2', 0, .26, .245, { rx: H, m: 1 });
  // 胴体の横の燃料計（両側）
  for (const s of [-1, 1]) k.sub({ x: s * .19, y: .25, z: .03, ry: s * H }, () => {
    k.p(TO(.075, .014, 6, 20), '#C9A75C', 0, 0, 0, { m: 1 }).p(CY(.07, .07, .01, 18), '#F5F0E0', 0, 0, 0, { rx: H });
    k.many(() => { for (let i = 0; i < 5; i++) { const a = -1 + i * .5; k.p(RB(.006, .018, .005, .002), D, Math.sin(a) * .05, Math.cos(a) * .05, .007, { rz: -a }); } });
    k.p(RB(.009, .05, .005, .002), '#E03030', -s * .015, -.01, .009, { rz: s * .9 }).p(CY(.01, .01, .01, 8), D, 0, 0, .01, { rx: H });
  });
  k.p(RB(.16, .02, .09, .008), Y, 0, .39, .2, { rx: .25 });
  k.p(RB(.82, .045, .2, .018), G, 0, .23, -.03, { m: 1 });
  for (const s of [-1, 1]) k.p(RB(.1, .05, .2, .018), Y, s * .37, .23, -.03);
  k.p(EX('hfin', [[0, 0], [.2, 0], [.13, .22], [.06, .22]], .03), '#B83A3A', 0, .34, -.12, { ry: H }).p(RB(.034, .05, .08, .01), Y, 0, .55, -.26);
  k.p(RB(.32, .03, .1, .012), G, 0, .3, -.27, { m: 1 });
  k.p(CY(.075, .075, .08, 12), '#555555', 0, .26, -.31, { rx: H, m: 1 });
  for (const s of [-1, 1]) k.p(RB(.025, .12, .025, .008), G, s * .13, .1, .13, { rz: s * .3 }).p(CY(.048, .048, .045, 12), D, s * .16, .048, .13, { rz: H });
  k.p(RB(.025, .1, .025, .008), G, 0, .1, -.18).p(CY(.04, .04, .04, 12), D, 0, .04, -.18, { rz: H });
  // とめ
  k.p(CY(.075, .095, .1, 12), P, 0, .4, .01).p(SP(.07, 14, 10), S, 0, .49, .03);
  k.p(SP(.076, 14, 8, H * 1.15), '#BDBDBD', 0, .495, .02);
  k.p(SP(.035, 10, 8), '#BDBDBD', 0, .555, -.04).p(RB(.12, .03, .03, .012), '#6B4A2A', 0, .53, .06);
  for (const s of [-1, 1]) k.p(RB(.025, .008, .01, .003), D, s * .025, .49, .097).p(RB(.03, .03, .03, .01), S, s * .045, .43, .09);
  k.p(SP(.15, 16, 8, H), '#000000', 0, .4, .03, { sx: .95, sy: 1.15, sz: 1.35, g: 1 });
  return finish(k, 1);
}

/* ---------- ムールス（城壁）：積み石・木の柱・金具・赤いたれ幕・苔 ---------- */
export function wallModel() { return get('murus', murus); }
function murus() {
  const k = new Kit(), ST = '#D9D2C5', MS = '#7A9A3A';
  let n = 0;
  // 本体の積み石（3段、大きさを少しずつ変える）
  const rows = [[.3, .27, .27], [.22, .32, .3], [.28, .28, .28]];
  rows.forEach((ws, r) => { let x = -.42; ws.forEach(w => { k.p(RB(w - .014, .155, .36, .035), jit(r === 1 && w > .3 ? '#CBC4B6' : ST, n++), x + w / 2, .105 + r * .165, 0); x += w; }); });
  // 足元の控え石（台形）
  for (const s of [-1, 1]) k.p(CY(.09, .145, .27, 4), jit(ST, n++), s * .4, .135, .16, { ry: PI / 4 });
  // つた（緑の葉の小さな塊を石の面に）
  k.many(() => { [[-.3, .42], [-.26, .33], [-.22, .25], [.25, .5], [.3, .4], [.05, .15]].forEach(([x, y], i) => k.p(SP(.026 + (i % 3) * .006, 8, 6), jit('#5E8F2E', i, .12), x, y, .182, { sx: 1.4, sz: .35 })); });
  // 笠石と狭間（上の大きな石）
  [-.34, 0, .34].forEach(x => k.p(RB(.335, .14, .52, .04), jit(ST, n++), x, .6, .01));
  [-.34, 0, .34].forEach(x => k.p(RB(.22, .19, .3, .045), jit(ST, n++), x, .765, 0));
  // 苔・草・小石
  k.p(RB(.36, .025, .08, .012), MS, -.1, .012, .2);
  for (const s of [-1, 1]) k.p(RB(.12, .02, .12, .01), MS, s * .4, .27, .16);
  k.many(() => { [[-.45, .26], [-.36, .28], [.08, .25], [.46, .24], [.3, .27]].forEach(([x, z], i) => { for (let j = 0; j < 3; j++) k.p(CO(.016, .08 + j * .015, 4), '#6E9A2E', x + (j - 1) * .02, .045, z, { rz: (j - 1) * .3 }); }); });
  k.many(() => { [[-.2, .3], [.12, .32], [.48, .1], [-.5, .05]].forEach(([x, z], i) => k.p(DO(.028 + i * .004), jit('#A8A398', i), x, .02, z)); });
  return finish(k);
}

/* ---------- スコルピオ（対空ミサイル台）：石の台座・木の柵・3本の筒・赤い布・ロープ・はしご ---------- */
function scorpio() {
  const k = new Kit(), ST = '#B7A88A', WD = '#8B5A2B', MT = '#5A5F66', RD = '#C1433F', RP = '#E6D2A7';
  let n = 0;
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.p(RB(.4, .2, .4, .045), jit('#9C9488', n++), x * .21, .1, z * .21);
  k.p(RB(.86, .05, .86, .015), WD, 0, .225, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.p(RB(.065, .24, .065, .015), WD, x * .4, .36, z * .4);
  for (const z of [-1, 1]) k.p(RB(.86, .045, .04, .012), WD, 0, .41, z * .4);
  for (const x of [-1, 1]) k.p(RB(.04, .045, .86, .012), WD, x * .4, .41, 0);
  k.many(() => { for (const x of [-1, 1]) { k.p(TO(.05, .016, 6, 14), RP, x * .4, .37, .4, { rx: H }); k.p(TO(.05, .016, 6, 14), RP, x * .4, .4, .4, { rx: H }); } });
  k.p(EX('cloth', rag(.42, .2, 6), .012), RD, 0, .41, .43, { rx: .08 });
  // はしご（右前）
  k.sub({ x: .3, y: 0, z: .5, rx: -.35 }, () => { for (const s of [-1, 1]) k.p(RB(.03, .44, .03, .008), WD, s * .08, .22, 0); k.many(() => { for (let i = 0; i < 3; i++) k.p(RB(.16, .025, .03, .008), WD, 0, .1 + i * .12, 0); }); });
  // 回る台・支え・軸
  k.p(CY(.22, .26, .08, 16), MT, 0, .29, -.04, { m: 1 });
  for (const s of [-1, 1]) k.p(RB(.05, .26, .26, .02), MT, s * .31, .44, -.04, { m: 1 }).p(CY(.07, .07, .03, 14), '#C9A75C', s * .34, .5, -.04, { rz: H, m: 1 });
  k.p(CY(.04, .04, .64, 10), MT, 0, .5, -.04, { rz: H, m: 1 });
  // 3本のミサイル筒（前に向けて上へ傾ける）
  k.sub({ y: .52, z: -.04, rx: -.7 }, () => {
    for (const x of [-.19, 0, .19]) {
      k.p(CY(.09, .09, .55, 16), ST, x, 0, .08, { rx: H, m: 1 });
      for (const z of [-.12, .2]) k.p(CY(.097, .097, .04, 16), MT, x, 0, z, { rx: H, m: 1 });
      k.p(CO(.088, .16, 16), RD, x, 0, .435, { rx: H }).p(CY(.075, .075, .02, 14), '#3A3D42', x, 0, -.2, { rx: H });
    }
  });
  // たいまつ（左奥）
  k.p(RB(.045, .3, .045, .012), WD, -.44, .38, -.44).p(CY(.06, .035, .05, 10), MT, -.44, .55, -.44, { m: 1 }).p(CO(.04, .1, 7), '#FFB347', -.44, .62, -.44);
  return finish(k);
}

/* ---------- アクィラ（量産戦闘機）：赤い機首・羽の形の翼・金の帯・旗つきの尾翼 ---------- */
function aquila() {
  const k = new Kit(), MG = '#6B6F78', RD = '#B83A3A', GD = '#D9B76B', LT = '#E8E1D6', BR = '#3B2B1E';
  k.p(CY(.11, .13, .5, 12), MG, 0, .18, -.02, { rx: H, m: 1 }).p(CO(.11, .22, 12), RD, 0, .18, .34, { rx: H });
  for (const z of [.22, -.06]) k.p(CY(.118, .118, .04, 12), GD, 0, .18, z, { rx: H, m: 1 });
  k.p(RB(.11, .02, .16, .01), LT, 0, .29, .1, { rx: .12 });
  for (const s of [-1, 1]) k.p(RB(.1, .11, .22, .03), MG, s * .15, .14, .04, { m: 1 }).p(RB(.07, .07, .01, .01), '#2A2A2A', s * .15, .14, .152).p(RB(.1, .02, .06, .008), LT, s * .15, .2, .12);
  // 翼：羽を4枚ずつ、外ほど後ろへ反らせ、先を赤く
  for (const s of [-1, 1]) {
    k.p(RB(.06, .035, .14, .012), GD, s * .14, .17, -.01, { m: 1 });
    for (let j = 0; j < 4; j++) {
      const len = .3 - j * .045;
      k.sub({ x: s * .12, y: .165 - j * .003, z: .04 - j * .055, ry: s * (.12 + j * .16) }, () => {
        k.p(RB(len, .022, .07, .01), j % 2 ? LT : MG, s * len / 2, 0, 0, { m: j % 2 ? 0 : 1 }).p(RB(.09, .024, .072, .012), j < 2 ? GD : RD, s * (len + .035), 0, 0, { m: j < 2 ? 1 : 0 });
      });
    }
  }
  k.p(EX('afin', [[0, 0], [.18, 0], [.12, .17], [.05, .17]], .025), MG, 0, .22, -.12, { ry: H, m: 1 });
  k.p(EX('aflag', [[0, 0], [.06, -.01], [.12, .02], [.2, -.02], [.16, .03], [.1, .055], [.04, .045], [0, .05]], .008), RD, 0, .345, -.23, { ry: H });
  k.p(RB(.34, .02, .09, .008), MG, 0, .18, -.24, { m: 1 }).p(CY(.075, .06, .06, 12), '#3A3D42', 0, .18, -.29, { rx: H, m: 1 });
  // 操縦士
  k.p(CY(.045, .045, .025, 12), BR, 0, .265, .05).p(SP(.06, 14, 10), LT, 0, .315, .05).p(RB(.022, .04, .12, .01), RD, 0, .37, .05).p(RB(.095, .03, .03, .012), '#3E8E3E', 0, .313, .1);
  k.p(SP(.1, 16, 8, H), '#000000', 0, .27, .06, { sz: 1.6, g: 1 }).p(TO(.1, .011, 6, 16, PI), GD, 0, .27, .06, { m: 1 });
  k.many(() => { for (const z of [.17, .0, -.14]) for (let i = 0; i < 6; i++) { const a = i * PI / 5 - H; k.p(SP(.008, 6, 4), GD, Math.cos(a) * .128, .18 + Math.sin(a) * .128, z, { m: 1 }); } });
  k.p(RB(.02, .08, .02, .006), MG, 0, .07, -.04).p(CY(.03, .03, .025, 10), '#2A2A2A', 0, .03, -.04, { rz: H });
  return finish(k, 1);
}

/* ---------- テストゥード（亀の戦車）：丸い装甲・真鍮の帯と鋲・キャタピラ・砲・乗員・布と荷物 ---------- */
function testudo() {
  const k = new Kit(), AR = '#6B6F5E', GD = '#C9A75C', RD = '#A83B3B', CL = '#D9C7A3', TR = '#3B3A37', SK = '#E9A97E';
  for (const s of [-1, 1]) {
    k.p(RB(.18, .2, .9, .07), TR, s * .36, .1, 0);
    k.many(() => { for (let i = 0; i < 9; i++) k.p(RB(.186, .205, .012, .004), '#2A2927', s * .36, .1, -.4 + i * .1); });
    k.many(() => { for (const z of [-.28, -.09, .1, .29]) k.p(CY(.07, .07, .03, 14), AR, s * .455, .1, z, { rz: H, m: 1 }).p(CY(.03, .03, .02, 10), GD, s * .475, .1, z, { rz: H, m: 1 }); });
    k.p(RB(.22, .04, .92, .02), AR, s * .36, .22, 0, { m: 1 });
  }
  k.p(RB(.56, .18, .84, .05), AR, 0, .2, 0, { m: 1 }).p(RB(.56, .05, .22, .025), AR, 0, .28, .38, { rx: .45, m: 1 }).p(RB(.62, .16, .24, .04), AR, 0, .33, -.3, { m: 1 });
  k.p(RB(.6, .03, .035, .01), GD, 0, .245, .44, { m: 1 });
  k.many(() => { for (const s of [-1, 1]) k.p(TO(.035, .012, 6, 12), GD, s * .2, .16, .44, { m: 1 }); });
  // 丸い装甲（半球）と真鍮の帯・縁・鋲
  k.sub({ y: .3, z: .02, sy: .75 }, () => {
    k.p(SP(.32, 22, 12, H), AR, 0, 0, 0, { m: 1 });
    k.many(() => { for (let i = 0; i < 4; i++) k.p(TO(.322, .02, 6, 22, PI), GD, 0, 0, 0, { ry: i * PI / 4, m: 1 }); });
    k.p(TO(.325, .026, 6, 28), GD, 0, 0, 0, { rx: H, m: 1 });
    k.many(() => { for (let i = 0; i < 16; i++) { const a = i * PI / 8 + PI / 16, e = i % 2 ? .35 : .8; k.p(SP(.014, 6, 4), GD, Math.sin(a) * Math.cos(e) * .322, Math.sin(e) * .322, Math.cos(a) * Math.cos(e) * .322, { m: 1 }); } });
  });
  // 砲
  k.p(SP(.1, 12, 8), AR, 0, .37, .24, { m: 1 }).p(CY(.055, .065, .36, 14), '#55594D', 0, .37, .42, { rx: H, m: 1 }).p(CY(.072, .072, .05, 14), AR, 0, .37, .6, { rx: H, m: 1 });
  // ハッチ（開いたふた）と乗員のおじさん
  k.p(CY(.11, .11, .03, 18), GD, 0, .54, -.02, { m: 1 });
  k.p(CY(.15, .15, .035, 20), AR, 0, .66, -.2, { rx: H - .35, m: 1 }).p(TO(.15, .018, 6, 24), GD, 0, .66, -.2, { rx: -.35, m: 1 });
  k.p(SP(.09, 14, 10), SK, 0, .6, 0).p(SP(.092, 14, 6, PI * .38), '#3B2B1E', 0, .603, -.005).p(TO(.089, .016, 6, 18), '#F4F1EA', 0, .635, 0, { rx: H });
  k.p(RB(.04, .025, .02, .006), '#F4F1EA', .02, .64, -.095, { rz: .5 });
  for (const s of [-1, 1]) k.p(RB(.06, .025, .025, .01), '#3B2B1E', s * .028, .575, .083, { rz: -s * .3 }).p(RB(.045, .016, .015, .005), '#3B2B1E', s * .035, .63, .08, { rz: s * .3 }).p(SP(.035, 10, 8), SK, s * .085, .55, .07);
  eyes(k, '#1E1E1E', .032, .605, .083, .016, .025);
  k.many(() => { [[.1, .7, .02], [.13, .66, .04], [-.11, .69, .03]].forEach(([x, y, z]) => k.p(SP(.016, 8, 6), '#8FD3F5', x, y, z, { sy: 1.4 })); });
  // 両わきの赤い布（金の縁）と後ろの荷物
  for (const s of [-1, 1]) k.p(RB(.03, .16, .3, .01), RD, s * .32, .3, -.12, { rz: s * .3 }).p(RB(.032, .025, .31, .008), GD, s * .345, .225, -.12, { rz: s * .3 });
  k.p(CY(.07, .07, .26, 14), CL, .12, .48, -.33, { rz: H });
  k.many(() => { for (const x of [.04, .2]) k.p(TO(.072, .012, 6, 14), '#B8A27A', x, .48, -.33, { ry: H }); });
  return finish(k);
}

/* ---------- ミネルウァの見張り台（既存の tower の見た目）：石の土台・木の物見・瓦屋根・フクロウ ---------- */
function tower() {
  const k = new Kit(), ST = '#C9C2B5', WD = '#8B5A2B', RF = '#B5523B', RD = '#B23A3A', GO = '#D9B76B';
  let n = 0;
  for (let r = 0; r < 3; r++) for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.p(RB(.27, .13, .27, .03), jit(ST, n++), x * .14 + (r % 2 ? .02 : -.02), .065 + r * .135, z * .14);
  for (const x of [-1, 1]) for (const z of [-1, 1]) k.p(RB(.06, .28, .06, .015), WD, x * .26, .54, z * .26);
  k.p(RB(.62, .05, .62, .015), WD, 0, .42, 0);
  for (const z of [-1, 1]) k.p(RB(.6, .035, .035, .01), WD, 0, .6, z * .27).p(RB(.035, .035, .6, .01), WD, z * .27, .6, 0);
  k.p(EX('twb', banner(.16, .2, .05), .008), GO, 0, .4, .3).p(EX('twr', banner(.13, .18, .04), .008), RD, 0, .395, .306);
  k.p(CO(.5, .24, 4), RF, 0, .8, 0, { ry: PI / 4 }).p(RB(.66, .03, .66, .012), '#8E3A2A', 0, .68, 0);
  k.p(SP(.055, 10, 8), '#9A7A55', 0, .965, 0, { sy: 1.2 }).p(SP(.042, 10, 8), '#9A7A55', 0, 1.04, .01);
  for (const s of [-1, 1]) k.p(SP(.014, 6, 4), '#F2D24A', s * .018, 1.045, .045);
  return finish(k);
}

/* ---------- 入口 ---------- */
const MADE = new Map();
// 同じ種類は一度だけ組み立て、あとは複製（形と材質を共有するので軽い）
function get(key, f) { if (!MADE.has(key)) MADE.set(key, f()); return MADE.get(key).clone(); }
const UNITS = { mars, diana, inf, jupiter, neptune, hayabusa };
const EXTRAS = { scorpio, aquila, testudo, tower };
export function unitModel(u) { if (!UNITS[u]) throw new Error('知らない兵の種類: ' + u); return get(u, UNITS[u]); }
export function extraModel(x) { if (!EXTRAS[x]) throw new Error('知らない設備の種類: ' + x); return get(x, EXTRAS[x]); }
