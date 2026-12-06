// 戦闘画面。相手の島を描き、兵を置き、隊長に指示し、結果を見せる。
// 勝ち負けの計算は battle.js（サーバーと同じもの）。ここは描画と操作の記録だけで、状態には触らない。
// three は index.html が CDN の通常スクリプトで読む（グローバルの THREE）。Node のテストからは読み込まない。
import { UNIT, summary } from './battle.js';
import { N, C0, isLand, TROOPS, CAPTAINS, RES, ENERGY } from './rules.js';
import { unitModel, wallModel, extraModel, bldModel, paintTiles, makeSea, bake } from './models.js';
import { shoreField, burn, fxBudget, countUp } from './gfx.js';
import { glbBuilding, buildIsland } from './assets3d.js';
import { createFlow, put, go, quit, advance, ext, decline, clockLabel, deployTiles, QUIPS, energyAt, resultKind } from './battle-flow.js';

const T3 = globalThis.THREE;
const LAYER = 1;            // 戦闘の物はこの層だけに置き、カメラもこの層だけを見る（自分の島は層0のまま隠れる）
const EXT_WAIT = 8000;      // 時計0で延長の返事を待つ長さ（ミリ秒）
const TAP_PX = 10;          // これより動いたらカメラを回す操作。タップとして扱わない
const TROOP = ['mars', 'diana', 'inf'];
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const W = v => (v - 50) / 100 - C0;                  // 戦闘の座標（1/100タイル）→ 画面の座標
const P = k => [k % N - C0, (k / N | 0) - C0];
const capName = c => CAPTAINS[c].n.split('・')[0];
const uName = u => TROOPS[u] ? TROOPS[u].n : capName(u);

// 手持ちの札の絵（一つの線の太さでそろえる）
const ICON = {
  mars: '<path d="M8 20c0-6 3.5-10 8-10s8 4 8 10v3H8z" fill="#c9a75c" stroke="#7a5a22" stroke-width="1.4"/><path d="M10 11c2-6 10-6 12 0" fill="#b83a3a" stroke="#8e2a2a" stroke-width="1.2"/><path d="M12 19h8v4h-8z" fill="#1f2d52"/>',
  diana: '<path d="M10 5c9 4 9 18 0 22" fill="none" stroke="#7a5233" stroke-width="2.4" stroke-linecap="round"/><path d="M10 5v22" stroke="#e9dcbc" stroke-width="1"/><path d="M6 16h20" stroke="#3e6e2e" stroke-width="2" stroke-linecap="round"/><path d="M26 16l-4-3v6z" fill="#9a9e9f"/>',
  inf: '<path d="M9 25L20 12" stroke="#7a5233" stroke-width="2.6" stroke-linecap="round"/><path d="M18 9l7-2-2 7-3 2-4-4z" fill="#9a9e9f" stroke="#5a5f66" stroke-width="1.2" stroke-linejoin="round"/>',
  jupiter: '<path d="M18 3L8 18h7l-3 11 12-16h-7l3-10z" fill="#f0d98c" stroke="#a9883f" stroke-width="1.4" stroke-linejoin="round"/>',
  neptune: '<path d="M16 29V9M10 6v6c0 3 3 4 6 4s6-1 6-4V6M16 4v5" fill="none" stroke="#c9a75c" stroke-width="2.4" stroke-linecap="round"/>',
  hayabusa: '<path d="M4 18c6-1 9-6 12-6s7 2 12 1c-3 4-8 6-12 6-5 0-8-1-12-1z" fill="#9a9e9f" stroke="#5a5f66" stroke-width="1.2"/><circle cx="17" cy="15" r="3" fill="#bfefff" stroke="#5a5f66"/><path d="M24 13l3-3" stroke="#b83a3a" stroke-width="2" stroke-linecap="round"/>'
};

let active = false;

// 相手の島で戦う。結果（battle_end の out）を返す。始められない・通信できなかった時は null
export async function openBattle({ call, scene, cam, ctr, to, name }) {
  if (active) return null;
  active = true;
  const ui = { root: $('bt'), load: $('btLoad') };
  const toast = m => { const t = $('toast'); if (!t) return; t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); };
  const block = e => e.preventDefault();
  const pinch = e => { if (e.touches && e.touches.length > 1 && e.target !== ctr.domElement) e.preventDefault(); };
  document.body.classList.add('battle');
  ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart'].forEach(t => document.addEventListener(t, block));
  document.addEventListener('touchmove', pinch, { passive: false });
  ui.root.hidden = false; $('btRes').hidden = true; $('btExt').hidden = true;
  $('btName').textContent = '「' + name + '」に攻め込む';
  $('btTime').textContent = ''; $('btHint').hidden = true; $('btHand').innerHTML = '';
  ui.load.hidden = false; $('btLoadT').textContent = '「' + name + '」へ向かっています…';

  const unhook = () => {
    ['gesturestart', 'gesturechange', 'contextmenu', 'selectstart'].forEach(t => document.removeEventListener(t, block));
    document.removeEventListener('touchmove', pinch);
    clearTimeout(toast.t); const tt = $('toast'); if (tt) tt.classList.remove('on'); // 戦闘中の知らせをホームに持ち越さない
    document.body.classList.remove('battle'); ui.root.hidden = true; ui.load.hidden = true; active = false;
  };

  let st;
  try { st = await call('battle_start', { to }); }
  catch (e) { unhook(); toast(e && e.message ? e.message : '通信できませんでした'); return null; }
  ui.load.hidden = true;

  const f = createFlow(st.snap, st.seed, st.army);
  openBattle.last = { flow: f, start: st, out: null };
  // 延長ボタンを出すかの目安。battle_start の後の自分の島のエネルギーに、戦闘中にフルメンでたまる分を足していく
  // （支払いはサーバーが締めた時点で判定）。frame ごとに energyAt で計算し直す
  f.base = null;
  call('state').then(j => { if (j && j.st && j.st.r) f.base = { e: Number(j.st.r.e) || 0, rate: Number(j.rates && j.rates.e) || 0, cap: Number(j.ecap) || Infinity, at: Date.now() }; }).catch(() => { });
  return new Promise(done => run({ f, st, call, scene, cam, ctr, name, toast, unhook, done }));
}

function run({ f, st, call, scene, cam, ctr, name, toast, unhook, done }) {
  const b = f.b, T = st.snap.T;
  const own = [];                                   // ここで作った物（終わったら捨てる）。模型の複製は形と材質を共有するので捨てない
  const mine = x => (own.push(x), x);
  const world = new T3.Group();
  const add = (o, parent = world) => { o.traverse(c => c.layers.set(LAYER)); parent.add(o); return o; };
  const O = new T3.Object3D(), col = new T3.Color();
  const lin = c => new T3.Color(c).convertSRGBToLinear(); // 描画器は sRGB 出力（setupLook）。書いた色のまま見えるよう線形で渡す

  /* ---------- カメラと光 ---------- */
  const keep = { pos: cam.position.clone(), tgt: ctr.target.clone(), mask: cam.layers.mask, lights: [] };
  scene.traverse(o => { if (o.isLight && !o.layers.test({ mask: 1 << LAYER })) { o.layers.enable(LAYER); keep.lights.push(o); } });
  cam.layers.set(LAYER);
  cam.position.set(0, 19, 16.5); ctr.target.set(0, 0, 1.5); ctr.update();
  scene.add(world);

  /* ---------- 地形・海・木と岩 ---------- */
  const budget = fxBudget(matchMedia('(prefers-reduced-motion: reduce)').matches);
  const sea = add(makeSea(shoreField(T, N))); own.push({ dispose: sea.userData.drop });
  const tiles = add(new T3.InstancedMesh(mine(new T3.BoxGeometry(1, 1, 1)), mine(new T3.MeshLambertMaterial({ color: lin(0xffffff) })), N * N));
  tiles.receiveShadow = true; paintTiles(tiles, T);
  const isl = buildIsland(T, true); // 岸の部品が読めていれば、組み立てた地形に差し替える（タップの判定は tiles のまま）
  if (isl) { add(isl.mesh); own.push({ dispose: isl.drop }); tiles.visible = false; isl.setRoads(b.blds); }
  const hasB = new Set(b.blds.map(o => o.k));
  const inst = (geo, mat, list, fn) => {
    const m = add(new T3.InstancedMesh(mine(geo), mine(mat), Math.max(1, list.length)));
    m.count = list.length; m.castShadow = true; m.receiveShadow = true;
    list.forEach((k, i) => { fn(k, i); O.updateMatrix(); m.setMatrixAt(i, O.matrix); });
    return m;
  };
  const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const forest = [], rocks = [];
  for (let k = 0; k < N * N; k++) { if (hasB.has(k)) continue; if (T[k] === 'forest') forest.push(k); else if (T[k] === 'rock' || T[k] === 'ore') rocks.push(k); }
  const tree = (h, y) => k => { const [x, z] = P(k), s = .8 + rnd(k) * .3; O.position.set(x + (rnd(k + 9) - .5) * .2, y * s, z + (rnd(k + 3) - .5) * .2); O.scale.set(s, s, s); O.rotation.set(0, rnd(k) * 6, 0); };
  inst(new T3.CylinderGeometry(.07, .07, .3, 6).translate(0, .15, 0), new T3.MeshLambertMaterial({ color: lin(0x7a5233) }), forest, tree(0, 0));
  inst(new T3.ConeGeometry(.3, .62, 7).translate(0, .31, 0), new T3.MeshLambertMaterial({ color: lin(0x2f8a46) }), forest, tree(0, .22));
  inst(new T3.ConeGeometry(.22, .5, 7).translate(0, .25, 0), new T3.MeshLambertMaterial({ color: lin(0x3aa257) }), forest, tree(0, .6));
  const rockM = inst(new T3.DodecahedronGeometry(.3, 0), new T3.MeshLambertMaterial({ color: lin(0xffffff) }), rocks, k => { const [x, z] = P(k), s = .8 + rnd(k) * .5; O.position.set(x, .1 * s, z); O.scale.set(s, s * .75, s); O.rotation.set(rnd(k) * 3, rnd(k + 1) * 6, 0); });
  rocks.forEach((k, i) => rockM.setColorAt(i, col.set(T[k] === 'ore' ? '#6d6460' : '#9a9e9f').convertSRGBToLinear()));
  if (rocks.length) rockM.instanceColor.needsUpdate = true;

  /* ---------- 建物：島の描き方をそのまま使い、部品を1つにまとめて描画回数を減らす（bake。材質は共有、形はここで捨てる） ---------- */
  const isWall = k => b.blds.some(o => o.t === 'wall' && o.k === k);
  const BV = b.blds.map(o => {
    let m;
    if ((m = glbBuilding(o.t))) { // Blender 製の glb（形と材質は共有。捨てない）
      const [x, z] = P(o.k); m.position.set(x, 0, z);
      m.rotation.y = o.t === 'wall' ? ((isWall(o.k - N) || isWall(o.k + N)) && !(isWall(o.k - 1) || isWall(o.k + 1)) ? Math.PI / 2 : 0) : (rnd(o.k) * 4 | 0) * Math.PI / 2;
    }
    else if (o.t === 'wall') { m = wallModel(); m.scale.setScalar(.95); if ((isWall(o.k - N) || isWall(o.k + N)) && !(isWall(o.k - 1) || isWall(o.k + 1))) m.rotation.y = Math.PI / 2; }
    else if (o.t === 'tower') { m = extraModel('tower'); m.scale.setScalar(1.05); }
    else {
      const g = bldModel({ t: o.t, k: o.k });
      if (g.children.length <= 1) { // 島の描き方に無い建物（石の土台だけ）（フルメンなど）：真鍮の帽子をかぶった石の台
        const BX = (w, h, d, c, y) => { const x = new T3.Mesh(new T3.BoxGeometry(w, h, d), new T3.MeshLambertMaterial({ color: lin(c) })); x.position.y = y + h / 2; g.add(x); };
        BX(.6, .4, .6, '#a9a398', 0); BX(.42, .25, .42, '#c9a75c', .4); BX(.12, .3, .12, '#f0d98c', .65);
      }
      m = bake(g); own.push(m.geometry);
    }
    if (o.t === 'wall' || o.t === 'tower') { const [x, z] = P(o.k); m.position.set(x, 0, z); }
    m.userData.k = o.k;
    add(m);
    const bb = new T3.Box3().setFromObject(m);
    return { m, y: m.scale.y, shake: 0, dead: false, fall: 0, h: Math.max(.3, bb.max.y), x0: m.position.x, z0: m.position.z, rx: m.rotation.x, rz: m.rotation.z, fire: 0, ember: 0, tilt: Math.random() * 6 };
  });
  const rubble = add(new T3.InstancedMesh(mine(new T3.DodecahedronGeometry(.16, 0)), mine(new T3.MeshLambertMaterial({ color: lin(0x6f675e) })), Math.max(1, b.blds.length * 3)));
  rubble.count = 0; rubble.castShadow = true;

  /* ---------- 兵：模型の複製。足元に味方（赤い布）と守り（紺）の輪 ---------- */
  const UV = new Map();
  const ring = add(new T3.InstancedMesh(mine(new T3.RingGeometry(.2, .27, 20).rotateX(-Math.PI / 2)), mine(new T3.MeshBasicMaterial({ color: lin(0xffffff), transparent: true, opacity: .85, depthWrite: false })), 100));
  ring.frustumCulled = false; ring.count = 0;
  const BAR = 160;
  const barBg = add(new T3.InstancedMesh(mine(new T3.PlaneGeometry(1, .07).translate(.5, 0, 0)), mine(new T3.MeshBasicMaterial({ color: lin(0x1f2d52), depthTest: false, transparent: true })), BAR));
  const barFg = add(new T3.InstancedMesh(mine(new T3.PlaneGeometry(1, .07).translate(.5, 0, 0)), mine(new T3.MeshBasicMaterial({ color: lin(0xffffff), depthTest: false, transparent: true })), BAR));
  barBg.frustumCulled = barFg.frustumCulled = false; barBg.renderOrder = 10; barFg.renderOrder = 11; barBg.count = barFg.count = 0;
  const groundY = (x, z) => { const k = Math.min(N - 1, Math.max(0, z / 100 | 0)) * N + Math.min(N - 1, Math.max(0, x / 100 | 0)); return isLand(T[k]) ? 0 : -.36; };
  function unitView(u) {
    const cap = !TROOP.includes(u.u), m = unitModel(u.u);
    m.scale.setScalar(cap ? 1.3 : 1.05);
    m.rotation.y = u.side === 'atk' ? Math.PI : 0;
    add(m);
    return { m, px: u.x, pz: u.z, x: u.x, z: u.z, hit: 0, punch: 0, mat: null, cap, ph: Math.random() * 6 };
  }
  function flash(v) { // 被弾で白く光らせる。材質は種類ごとに共有なので、この1体のぶんだけ複製してから変える
    if (!v.mat) {
      v.m.traverse(o => { if (o.isMesh && !o.material.transparent) { const base = o.material, c = base.clone(); c.onBeforeCompile = base.onBeforeCompile; c.customProgramCacheKey = base.customProgramCacheKey; o.material = c; v.mat = c; } });
    }
    v.hit = .14;
  }

  /* ---------- 見せ場：火花・爆発・炎・煙・土ぼこり・破片・雷・鳥（種類ごとに1回の描画にまとめる） ---------- */
  // 粒子は決まった数の器を使い回す（増やさない）。動きを減らす設定では出す数を減らし、画面を揺らさない
  const pool = (geo, mat, n) => { const m = add(new T3.InstancedMesh(mine(geo), mine(mat), n)); m.frustumCulled = false; m.castShadow = false; const it = []; for (let i = 0; i < n; i++) { it.push({ life: 0 }); O.position.set(0, -50, 0); O.scale.setScalar(0); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, col.setRGB(1, 1, 1)); } return { m, it, i: 0 }; };
  const spawn = (p, o, c) => { const k = p.i, s = p.it[k]; p.i = (p.i + 1) % p.it.length; for (const q in s) delete s[q]; Object.assign(s, { vx: 0, vy: 0, vz: 0, s: 1 }, o, { age: 0 }); if (c) { p.m.setColorAt(k, col.set(c).convertSRGBToLinear()); p.m.instanceColor.needsUpdate = true; } };
  const many = (n, f) => { const m = Math.max(n ? 1 : 0, Math.round(n * budget.mul)); for (let i = 0; i < m; i++) f(i, m); };
  const R = (a = 1) => (Math.random() - .5) * 2 * a;
  const glowMat = c => new T3.MeshBasicMaterial({ color: lin(c), toneMapped: false }); // 昼の明るい島の上でも見えるよう、足し算で光らせずにそのままの色で塗る
  const boltGeo = (() => { const g = new T3.Group(); let x = 0; for (let i = 0; i < 5; i++) { const nx = (Math.random() - .5) * .5, s = new T3.Mesh(new T3.BoxGeometry(.07, .9, .07)); s.position.set((x + nx) / 2, 4 - i * .8 - .4, 0); s.rotation.z = Math.atan2(nx - x, .8) * -1; g.add(s); x = nx; } g.updateMatrixWorld(true); const pos = []; g.traverse(m => { if (m.isMesh) { const q = m.geometry.toNonIndexed(); q.applyMatrix4(m.matrixWorld); pos.push(...q.attributes.position.array); q.dispose(); m.geometry.dispose(); } }); const out = new T3.BufferGeometry(); out.setAttribute('position', new T3.Float32BufferAttribute(pos, 3)); return out; })();
  const FX = {
    spark: pool(new T3.OctahedronGeometry(.05), glowMat(0xffffff), 72),
    boom: pool(new T3.IcosahedronGeometry(.3, 1), glowMat(0xffffff), 16),
    fire: pool(new T3.OctahedronGeometry(.16), glowMat(0xffffff), 56),
    smoke: pool(new T3.IcosahedronGeometry(.25, 1), new T3.MeshLambertMaterial({ color: lin(0xffffff), transparent: true, opacity: .82, depthWrite: false }), 48),
    dust: pool(new T3.IcosahedronGeometry(.2, 0), new T3.MeshLambertMaterial({ color: lin(0xffffff) }), 40),
    debris: pool(new T3.DodecahedronGeometry(.07, 0), new T3.MeshLambertMaterial({ color: lin(0xffffff) }), 32),
    bolt: pool(boltGeo, new T3.MeshBasicMaterial({ color: lin(0xfff8c8) }), 8),
    bird: pool(new T3.SphereGeometry(.07, 8, 6), new T3.MeshLambertMaterial({ color: lin(0x4f8fe0) }), 8)
  };
  // よく使う組み合わせ
  const sparks = (x, y, z, n, c = '#ffd77a', sp = 2.2) => many(n, () => spawn(FX.spark, { x, y, z, vx: R(sp), vy: 1 + Math.random() * sp, vz: R(sp), life: .3 + Math.random() * .25, s: .8 + Math.random() * .6 }, c));
  const dust = (x, z, n, r = .35) => many(n, (i, m) => { const a = i / m * 6.28 + Math.random(); spawn(FX.dust, { x: x + Math.cos(a) * r * .4, y: .05, z: z + Math.sin(a) * r * .4, vx: Math.cos(a) * r * 2, vy: .25, vz: Math.sin(a) * r * 2, life: .6 + Math.random() * .4, s: .7 + Math.random() * .6 }, Math.random() < .5 ? '#d9c39a' : '#c4ab80'); });
  const smoke = (x, y, z, n, dark, life = 1.6) => many(n, () => spawn(FX.smoke, { x: x + R(.15), y, z: z + R(.15), vx: .15 + R(.08), vy: .7 + Math.random() * .4, vz: R(.08), life: life + Math.random() * .6, s: .6 + Math.random() * .5 }, dark ? (Math.random() < .5 ? '#4d4741' : '#6a625a') : (Math.random() < .5 ? '#a39d95' : '#bdb7ae')));
  let shakeT = 0, shakeA = 0;
  const shake = (a, t = .3) => { if (!budget.shake) return; shakeA = Math.max(shakeA * (shakeT > 0 ? 1 : 0), a * budget.shake / .12); shakeT = Math.max(shakeT, t); };
  const marker = add(new T3.Mesh(mine(new T3.RingGeometry(.3, .4, 28).rotateX(-Math.PI / 2)), mine(new T3.MeshBasicMaterial({ color: lin(0xf0d98c), transparent: true, depthWrite: false }))));
  marker.visible = false; let markT = 0;
  const glow = add(new T3.InstancedMesh(mine(new T3.PlaneGeometry(.92, .92).rotateX(-Math.PI / 2)), mine(new T3.MeshBasicMaterial({ color: lin(0xffffff), transparent: true, opacity: .5, depthWrite: false })), N * N));
  glow.count = 0; glow.frustumCulled = false;

  /* ---------- 吹き出し（癖が出た時の一言） ---------- */
  const says = [], v3 = new T3.Vector3();
  function say(text, x, z, id, hot) {
    while (says.length >= 6) says.shift().el.remove();
    const el = document.createElement('div'); el.className = 'say' + (hot ? ' hot' : ''); el.textContent = text;
    $('bt').appendChild(el); says.push({ el, x, z, id, t: 1.6 });
  }

  /* ---------- 手持ちの札 ---------- */
  const capKey = st.army.cap;
  let sel = TROOP.find(u => b.left[u] > 0) || capKey || null;
  const hand = $('btHand');
  hand.innerHTML = [...TROOP, 'cap'].map(u => {
    if (u === 'cap' && !capKey) return '<button class="unit empty" tabindex="-1" aria-hidden="true"></button>';
    const k = u === 'cap' ? capKey : u;
    return `<button class="unit${u === 'cap' ? ' cap' : ''}" data-u="${k}" aria-pressed="false"><svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg><span>${esc(uName(k))}</span><em></em></button>`;
  }).join('');
  const capOn = () => b.units.some(u => u.side === 'atk' && u.u === capKey);
  const capDown = () => b.fallen.some(x => x.side === 'atk' && x.u === capKey);
  let handKey = '';
  function drawHand() {
    const key = [b.left.mars, b.left.diana, b.left.inf, b.left.cap, capOn(), capDown(), sel, f.phase].join();
    if (key === handKey) return; handKey = key;
    hand.querySelectorAll('[data-u]').forEach(el => {
      const u = el.dataset.u, cap = u === capKey, n = cap ? 0 : b.left[u];
      const usable = f.phase === 'run' && (cap ? (b.left.cap === u || capOn()) : n > 0);
      el.disabled = !usable; el.setAttribute('aria-pressed', String(usable && sel === u));
      el.querySelector('em').textContent = cap ? (b.left.cap === u ? '出す' : capOn() ? '指示' : '休み') : n;
      el.setAttribute('aria-label', uName(u) + (cap ? (b.left.cap === u ? '：タップした岸に出す' : capOn() ? '：タップした所へ向かわせる' : '：倒れた') : '：残り' + n + '人'));
    });
  }
  hand.onclick = e => { const el = e.target.closest('[data-u]'); if (!el || el.disabled) return; sel = el.dataset.u; glowKey = ''; drawHand(); hint(); };
  const putMode = () => sel && (TROOP.includes(sel) ? b.left[sel] > 0 : b.left.cap === sel);
  function pickNext() { if (putMode()) return; if (sel === capKey && capOn()) return; sel = TROOP.find(u => b.left[u] > 0) || (b.left.cap ? capKey : capOn() ? capKey : null); }

  let lastHint = '';
  function hint() {
    let h = '';
    if (f.phase === 'run') {
      if (putMode()) h = (b.start < 0 ? '偵察中。' : '') + (UNIT[sel].move === 'sea' ? '光っている海' : UNIT[sel].move === 'air' ? '島の光っている所' : '光っている岸') + 'をタップして' + uName(sel) + 'を出す';
      else if (sel === capKey && capOn()) h = '建物か地面をタップすると、' + capName(capKey) + 'がそこへ向かう';
    }
    if (h === lastHint) return; lastHint = h;
    $('btHint').textContent = h; $('btHint').hidden = !h;
  }
  let glowKey = '';
  function drawGlow() {
    const key = putMode() ? sel + ':' + b.ver + ':' + b.units.length : '';
    if (key === glowKey) return; glowKey = key;
    if (!key) { glow.count = 0; return; }
    const ks = deployTiles(b, sel), mv = UNIT[sel].move;
    glow.material.color.set(mv === 'sea' ? '#bff3ff' : mv === 'air' ? '#fff6d0' : '#ffd34d').convertSRGBToLinear();
    ks.forEach((k, i) => { const [x, z] = P(k); O.position.set(x, isLand(T[k]) ? .012 : -.38, z); O.scale.set(1, 1, 1); O.rotation.set(0, 0, 0); O.updateMatrix(); glow.setMatrixAt(i, O.matrix); });
    glow.count = ks.length; glow.instanceMatrix.needsUpdate = true;
  }

  /* ---------- タップ：カメラを回す操作と分ける ---------- */
  const cv = ctr.domElement, ray = new T3.Raycaster(), mv2 = new T3.Vector2();
  if (ray.layers) ray.layers.set(LAYER);
  const ptr = new Map(); let multi = false;
  const onDown = e => { ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); if (ptr.size > 1) multi = true; };
  const onUp = e => {
    const s = ptr.get(e.pointerId); ptr.delete(e.pointerId);
    const tap = s && !multi && Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP_PX && performance.now() - s.t < 700;
    if (!ptr.size) multi = false;
    if (tap && e.target === cv) onTap(e);
  };
  const onCancel = e => { ptr.delete(e.pointerId); if (!ptr.size) multi = false; };
  // 指を離した場所が画面の板の上でも数え終わるよう、離す・取り消しは window で受ける（受け損ねると以後のタップが2本指扱いになる）
  cv.addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onCancel);
  function pickK(e) {
    const r = cv.getBoundingClientRect();
    mv2.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mv2, cam);
    const live = BV.filter(v => !v.dead).map(v => v.m);
    const h = ray.intersectObjects([tiles, ...live], true)[0];
    if (!h) return -1;
    if (h.object === tiles) return h.instanceId;
    let o = h.object; while (o && o.userData.k == null) o = o.parent;
    return o ? o.userData.k : -1;
  }
  function onTap(e) {
    if (f.phase !== 'run') return;
    const k = pickK(e); if (k < 0) return;
    if (putMode()) {
      const r = put(f, sel, k);
      if (r === 'bad') toast('ここには置けません');
      else if (r === 'full') toast('戦場がいっぱいです');
      else if (r === 'ok') { const [x, z] = P(k); dust(x, z, 6, .4); sparks(x, .15, z, 3, '#fff0c0', 1.2); pickNext(); if (!TROOP.includes(sel || '') && sel === capKey && capOn()) toast(capName(capKey) + 'が上陸した。建物をタップして指示しよう'); }
    } else if (sel === capKey && capOn()) {
      if (go(f, k) === 'ok') { const [x, z] = P(k); marker.position.set(x, isLand(T[k]) ? .03 : -.36, z); marker.visible = true; markT = 1.2; }
    }
    drawHand(); hint();
  }

  /* ---------- 撤退・増援 ---------- */
  let sure = 0;
  $('btQuit').onclick = () => {
    if (f.phase !== 'run') return;
    if (performance.now() < sure) { quit(f); return; }
    sure = performance.now() + 3000; $('btQuit').classList.add('sure'); $('btQuitT').textContent = 'もう一度で撤退';
    setTimeout(() => { if (performance.now() >= sure) { $('btQuit').classList.remove('sure'); $('btQuitT').textContent = '撤退'; } }, 3100);
  };
  let extUntil = 0;
  $('btExtGo').onclick = () => { if (ext(f)) { $('btExt').hidden = true; last = performance.now(); acc = 0; toast('増援が到着。あと30秒！'); } };
  $('btExtNo').onclick = () => decline(f);

  /* ---------- 進行と描画 ---------- */
  let last = performance.now(), acc = 0, raf = 0, ending = false, pctShown = -1, timeShown = '';
  const posPrev = () => { for (const u of b.units) { const v = UV.get(u.id); if (v) { v.px = v.x; v.pz = v.z; } } };
  const posNow = () => { for (const u of b.units) { const v = UV.get(u.id); if (v) { v.x = u.x; v.z = u.z; } } };
  function readFx() {
    for (const x of b.fx) {
      const wx = W(x.x), wz = W(x.z);
      if (x.t === 'hit') {
        sparks(wx, .35, wz, 3);
        const k = Math.min(N - 1, Math.max(0, x.z / 100 | 0)) * N + Math.min(N - 1, Math.max(0, x.x / 100 | 0));
        if (hasB.has(k)) dust(wx, wz, 1, .25); // 建物に当たった：壁の土ぼこり
        for (const u of b.units) if (u.x === x.x && u.z === x.z) { const v = UV.get(u.id); if (v) flash(v); }
      }
      else if (x.t === 'bolt') { spawn(FX.bolt, { x: wx, y: 0, z: wz, life: .18, r: Math.random() * 6 }); sparks(wx, .3, wz, 7, '#fff6c8', 3); spawn(FX.boom, { x: wx, y: .15, z: wz, life: .25, s: .6 }, '#bfe4ff'); shake(.06, .15); }
      else if (x.t === 'boom') { spawn(FX.boom, { x: wx, y: .3, z: wz, life: .55 }, '#ffb04a'); spawn(FX.boom, { x: wx, y: .35, z: wz, life: .3, s: .6 }, '#fff2b0'); sparks(wx, .4, wz, 6, '#ffc24a', 3); smoke(wx, .3, wz, 4, true); dust(wx, wz, 4, .5); shake(.1, .3); }
      else if (x.t === 'bird') {
        spawn(FX.bird, { x: wx, y: .9, z: wz, life: .9, r: Math.random() * 6 });
        let best = null, bd = 1e12; // 鳥を見た弓兵（このコマに撃った弓兵のうち、いちばん近い者）
        for (const u of b.units) if (u.side === 'atk' && u.u === 'diana' && u.cd === UNIT.diana.cd) { const d = (u.x - x.x) ** 2 + (u.z - x.z) ** 2; if (d < bd) { bd = d; best = u; } }
        if (best) say(QUIPS.bird, best.x, best.z, best.id);
      }
      else if (x.t === 'bolt_self') { spawn(FX.bolt, { x: wx, y: 0, z: wz, life: .3, r: 0 }); const u = b.units.find(o => o.u === 'jupiter' && o.x === x.x && o.z === x.z); say(QUIPS.bolt_self, x.x, x.z, u ? u.id : 0, true); const fl = $('btFlash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
      else if (x.t === 'fuel_out') { say(QUIPS.fuel_out, x.x, x.z, 0); smoke(wx, .8, wz, 3, true, 1.2); }
    }
    for (const u of b.units) if (u.cd === UNIT[u.u].cd) { const v = UV.get(u.id); if (v) v.punch = .16; } // 撃った兵は少し跳ねる
  }
  function syncUnits() {
    const alive = new Set();
    for (const u of b.units) {
      alive.add(u.id);
      if (!UV.has(u.id)) { const v = unitView(u); UV.set(u.id, v); if (u.side === 'atk') dust(W(u.x), W(u.z), 3, .3); }
    }
    for (const [id, v] of UV) if (!alive.has(id)) {
      smoke(W(v.x), .3, W(v.z), 2, false, .8); sparks(W(v.x), .3, W(v.z), 2, '#ffe9a8', 1.2);
      world.remove(v.m); if (v.mat) v.mat.dispose(); // 捨てるのはこの1体のために複製した材質だけ
      UV.delete(id);
    }
  }
  function syncBlds() {
    let r = 0;
    b.blds.forEach((o, j) => {
      const v = BV[j];
      if (o.hp <= 0) {
        if (!v.dead) { // 崩れ始め：沈みながら傾き、土ぼこりと破片と火の粉
          v.dead = true; v.fall = .7; const [x, z] = P(o.k);
          dust(x, z, 10, .7); smoke(x, .3, z, 5, true, 1.8); spawn(FX.boom, { x, y: .3, z, life: .45, s: 1.2 }, '#ff9a3a');
          many(8, () => spawn(FX.debris, { x: x + R(.25), y: .3 + Math.random() * v.h * .6, z: z + R(.25), vx: R(1.6), vy: 1.5 + Math.random() * 1.5, vz: R(1.6), life: 1 + Math.random() * .4, s: .8 + Math.random() * .8 }, Math.random() < .5 ? '#8f8578' : '#6b5d4c'));
          shake(.14, .4);
        }
        const [x, z] = P(o.k);
        for (let i = 0; i < 3; i++) { O.position.set(x + (rnd(o.k * 3 + i) - .5) * .6, .06, z + (rnd(o.k * 7 + i) - .5) * .6); O.scale.setScalar(.8 + rnd(o.k + i) * .8); O.rotation.set(i, i * 2, 0); O.updateMatrix(); rubble.setMatrixAt(r++, O.matrix); }
      }
    });
    rubble.count = r; rubble.instanceMatrix.needsUpdate = true;
  }
  const lastHp = b.blds.map(o => o.hp);
  function frame(now) {
    if (ending) return;
    raf = requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000); last = now;
    // 見えていない間に止まった分も、戻った時にまとめて進める（サーバーの締め切りを過ぎないように）
    if (f.phase === 'run') {
      if (f.base) f.energy = energyAt(f.base, Date.now());
      acc += real;
      while (acc >= .1 && f.phase === 'run') {
        posPrev();
        if (advance(f, 1)) { readFx(); posNow(); }
        acc -= .1;
      }
      if (f.phase === 'ext') { extUntil = now + EXT_WAIT; $('btExt').hidden = false; $('btExtGo').focus({ preventScroll: true }); }
    }
    if (f.phase === 'ext') {
      const left = Math.ceil((extUntil - now) / 1000);
      $('btExtLeft').textContent = Math.max(0, left);
      if (now >= extUntil) decline(f);
    }
    if (f.phase === 'over') { $('btExt').hidden = true; finish(); }
    const dt = Math.min(.1, real), a = f.phase === 'run' ? Math.min(1, acc * 10) : 1;
    syncUnits(); syncBlds();
    // 建物：被弾で揺らす
    b.blds.forEach((o, j) => {
      const v = BV[j]; if (o.hp < lastHp[j]) v.shake = .22; lastHp[j] = o.hp;
      if (v.fall > 0) { // 崩れる：0.7秒で沈みきって消え、瓦礫が残る
        v.fall = Math.max(0, v.fall - dt); const t = 1 - v.fall / .7;
        v.m.position.set(v.x0 + R(.03) * (1 - t), -t * t * v.h * 1.1, v.z0 + R(.03) * (1 - t));
        v.m.rotation.x = v.rx + Math.cos(v.tilt) * t * .45; v.m.rotation.z = v.rz + Math.sin(v.tilt) * t * .45;
        if (!v.fall) v.m.visible = false;
      } else if (!v.dead) {
        if (v.shake > 0) { v.shake -= dt; const k = v.shake / .22; v.m.position.x = v.x0 + Math.sin(v.shake * 90) * .035 * k; v.m.position.z = v.z0 + Math.cos(v.shake * 70) * .025 * k; v.m.scale.y = v.y * (1 - .04 * k); }
        else { v.m.position.x = v.x0; v.m.position.z = v.z0; v.m.scale.y = v.y; }
        const f = burn(o.hp, o.max); // 体力が減ると燃える：火と黒い煙
        if (f > 0) {
          v.fire += dt * f * 16 * budget.mul;
          while (v.fire >= 1) { v.fire--; spawn(FX.fire, { x: v.x0 + R(.28), y: v.h * (.45 + Math.random() * .4), z: v.z0 + R(.28), vx: R(.1), vy: .9 + Math.random() * .6, vz: R(.1), life: .45 + Math.random() * .35, s: .8 + f * .8 }); if (Math.random() < .35) smoke(v.x0, v.h * .9, v.z0, 1, true, 1.6 + f); }
        }
      } else { // 瓦礫がくすぶる
        v.ember += dt * .9 * budget.mul; if (v.ember >= 1) { v.ember--; smoke(v.x0, .15, v.z0, 1, true, 1.4); }
      }
    });
    // 兵：前のコマと今のコマの間をなめらかに
    let ri = 0, bi = 0;
    const camQ = cam.quaternion, right = v3.set(1, 0, 0).applyQuaternion(camQ).clone();
    for (const u of b.units) {
      const v = UV.get(u.id); if (!v) continue;
      const x = v.px + (v.x - v.px) * a, z = v.pz + (v.z - v.pz) * a, dx = v.x - v.px, dz = v.z - v.pz;
      const moving = dx * dx + dz * dz > 0, air = UNIT[u.u].move === 'air';
      v.ph += dt * (moving ? 14 : 3);
      const by = air ? .95 + Math.sin(v.ph * .4) * .06 : groundY(x, z) + (moving ? Math.abs(Math.sin(v.ph)) * .06 : 0);
      if (v.punch > 0) v.punch -= dt;
      v.m.position.set(W(x), by + Math.max(0, v.punch) * .5, W(z));
      if (moving) v.m.rotation.y = Math.atan2(dx, dz);
      if (v.mat) { v.hit = Math.max(0, v.hit - dt); v.mat.emissive.setScalar(v.hit > 0 ? .9 : 0); }
      if (ri < 100) { O.position.set(W(x), (air ? groundY(x, z) : by) + .02, W(z)); O.rotation.set(0, 0, 0); O.scale.setScalar(v.cap ? 1.5 : 1); O.updateMatrix(); ring.setMatrixAt(ri, O.matrix); ring.setColorAt(ri, col.set(u.side === 'atk' ? (v.cap ? '#f0d98c' : '#d8473f') : '#2c4277').convertSRGBToLinear()); ri++; }
      const max = UNIT[u.u].hp;
      if (u.hp < max && bi < BAR) bar(bi++, W(x), by + (v.cap ? .95 : .75), W(z), .5, u.hp / max, u.side === 'atk' ? '#7fd06a' : '#e2574c', right);
    }
    ring.count = ri; ring.instanceMatrix.needsUpdate = true; if (ri) ring.instanceColor.needsUpdate = true;
    b.blds.forEach(o => { if (o.hp > 0 && o.hp < o.max && bi < BAR) { const [x, z] = P(o.k); bar(bi++, x, o.t === 'tower' ? 1.45 : 1.05, z, .7, o.hp / o.max, '#f0d98c', right); } });
    barBg.count = barFg.count = bi; barBg.instanceMatrix.needsUpdate = barFg.instanceMatrix.needsUpdate = true; if (bi) barFg.instanceColor.needsUpdate = true;
    // 見せ場
    tickAll(dt);
    if (markT > 0) { markT -= dt; marker.scale.setScalar(1 + (1.2 - markT) * .5); marker.material.opacity = Math.min(1, markT); if (markT <= 0) marker.visible = false; }
    glow.material.opacity = .45 + Math.sin(now / 260) * .15;
    // 吹き出し
    for (let i = says.length - 1; i >= 0; i--) {
      const s = says[i]; s.t -= dt;
      const u = s.id && b.units.find(o => o.id === s.id); if (u) { const v = UV.get(u.id); if (v) { s.x = v.px + (v.x - v.px) * a; s.z = v.pz + (v.z - v.pz) * a; } }
      v3.set(W(s.x), 1.25, W(s.z)).project(cam);
      s.el.style.left = ((v3.x + 1) / 2 * innerWidth) + 'px'; s.el.style.top = ((1 - v3.y) / 2 * innerHeight) + 'px';
      if (s.t <= 0) { s.el.remove(); says.splice(i, 1); }
    }
    drawHand(); drawGlow(); hint(); top();
  }
  // 体力の棒：カメラに向けた板。左端を基準に縮める
  function bar(i, x, y, z, w, r, c, right) {
    O.rotation.set(0, 0, 0); O.quaternion.copy(cam.quaternion);
    O.position.set(x - right.x * w / 2, y - right.y * w / 2, z - right.z * w / 2);
    O.scale.set(w, 1, 1); O.updateMatrix(); barBg.setMatrixAt(i, O.matrix);
    O.scale.set(Math.max(.001, w * r), 1, 1); O.updateMatrix(); barFg.setMatrixAt(i, O.matrix); barFg.setColorAt(i, col.set(c).convertSRGBToLinear());
  }
  const fireC = new T3.Color(), FIRE0 = lin('#fff3a8'), FIRE1 = lin('#ff8a1e'), FIRE2 = lin('#c0301c');
  // 粒子をすべて進める。戦闘の後（結果の画面の間）も同じ動きで続ける
  function tickAll(dt) {
    const g = 9.8 * .55;
    tickPool(FX.spark, dt, (s, t) => { s.vy -= g * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; O.position.set(s.x, Math.max(.02, s.y), s.z); O.scale.set(s.s * (1 - t), s.s * (1 - t) * 2.2, s.s * (1 - t)); O.rotation.set(0, 0, Math.atan2(s.vx, s.vy)); });
    tickPool(FX.boom, dt, (s, t) => { O.position.set(s.x, s.y + t * .3, s.z); O.scale.setScalar(s.s * (.4 + t * 2.4 * (1 - t * .55)) * (1 - t * t)); O.rotation.set(0, t, 0); });
    tickPool(FX.fire, dt, (s, t, i, p) => { s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; O.position.set(s.x, s.y, s.z); const k = s.s * (1 - t) * (.8 + Math.sin((s.age + i) * 30) * .2); O.scale.set(k, k * 1.6, k); O.rotation.set(0, i, 0); fireC.copy(t < .4 ? FIRE0 : FIRE1).lerp(t < .4 ? FIRE1 : FIRE2, t < .4 ? t / .4 : (t - .4) / .6); p.m.setColorAt(i, fireC); p.dirtyC = 1; });
    tickPool(FX.smoke, dt, (s, t) => { s.x += s.vx * dt; s.y += s.vy * dt * (1 - t * .5); s.z += s.vz * dt; O.position.set(s.x, s.y, s.z); O.scale.setScalar(s.s * (.5 + t * 1.3) * (t > .75 ? 1 - (t - .75) * 4 : 1)); O.rotation.set(t, t * 2, 0); });
    tickPool(FX.dust, dt, (s, t) => { const d = 1 - t * .7; s.x += s.vx * dt * d; s.y += s.vy * dt * d; s.z += s.vz * dt * d; O.position.set(s.x, s.y, s.z); O.scale.set(s.s * (.6 + t * 1.2) * (1 - t * t), s.s * (.4 + t * .5) * (1 - t * t), s.s * (.6 + t * 1.2) * (1 - t * t)); O.rotation.set(0, t * 2, 0); });
    tickPool(FX.debris, dt, (s, t) => { if (s.y > .03) { s.vy -= g * 1.6 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; } else { s.y = .03; s.vx *= .9; s.vz *= .9; } O.position.set(s.x, s.y, s.z); O.scale.setScalar(s.s * (t > .8 ? (1 - t) * 5 : 1)); O.rotation.set(s.age * 7, s.age * 5, 0); });
    tickPool(FX.bolt, dt, (s, t) => { O.position.set(s.x, s.y, s.z); O.scale.set(1, 1, 1); O.rotation.set(0, s.r + (t > .5 ? .6 : 0), 0); });
    tickPool(FX.bird, dt, (s, t) => { O.position.set(s.x + Math.cos(s.r) * t * 1.5, s.y + t * .9 + Math.sin(t * 25) * .05, s.z + Math.sin(s.r) * t * 1.5); O.scale.set(1.3, .8, 1); O.rotation.set(0, -s.r, 0); });
    if (FX.fire.dirtyC) { FX.fire.m.instanceColor.needsUpdate = true; FX.fire.dirtyC = 0; }
    // 画面の揺れ：島ごと（world）を少しずらす。カメラには触らない
    if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); const a = shakeA * (shakeT > 0 ? 1 : 0) * Math.min(1, shakeT / .15); world.position.set(R(a), 0, R(a)); if (!shakeT) world.position.set(0, 0, 0); }
    sea.userData.update(budget.shake ? performance.now() / 1000 : 0);
  }
  function tickPool(p, dt, fn) {
    let any = false;
    p.it.forEach((s, i) => {
      if (s.life <= 0) return; any = true;
      s.age += dt;
      if (s.age >= s.life) { s.life = 0; O.position.set(0, -50, 0); O.scale.setScalar(0); }
      else fn(s, s.age / s.life, i, p);
      O.updateMatrix(); p.m.setMatrixAt(i, O.matrix);
    });
    if (any) p.m.instanceMatrix.needsUpdate = true;
  }
  function top() {
    const t = clockLabel(b);
    if (t !== timeShown) { timeShown = t; $('btTime').textContent = t; $('btClockBox').classList.toggle('low', b.start >= 0 && b.clock <= 100); }
    const p = summary(b).pct;
    if (p !== pctShown) { pctShown = p; $('btPct').textContent = p + '%'; $('btBar').style.width = p + '%'; }
  }

  /* ---------- 終わり：結果を送って見せる ---------- */
  async function finish() {
    if (ending) return; ending = true; cancelAnimationFrame(raf);
    drawHand(); $('btHint').hidden = true;
    requestAnimationFrame(function linger(t) { if (!left) { lingerFx(t); requestAnimationFrame(linger); } });
    $('btLoad').hidden = false; $('btLoadT').textContent = '結果を送っています…';
    const local = summary(b);
    let out = null;
    const send = async () => { try { const j = await call('battle_end', { bid: st.bid, cmds: f.cmds }); out = j && j.out ? j.out : null; } catch (e) { out = null; } };
    await send();
    $('btLoad').hidden = true;
    show(out, local);
    $('btRetry').onclick = async () => { $('btRetry').disabled = true; await send(); $('btRetry').disabled = false; show(out, local); };
    $('btBack').onclick = () => leave(out);
  }
  let left = false, lt = 0;
  let party = 0, partyAcc = 0; // 勝った時の金の花火（結果の画面の後ろで数秒だけ）
  function lingerFx(t) {
    const dt = Math.min(.1, lt ? (t - lt) / 1000 : 0); lt = t;
    if (party > 0) {
      party -= dt; partyAcc += dt;
      if (partyAcc > .6) { partyAcc = 0; const x = R(4), z = R(3) + 1, y = 2.2 + Math.random() * 1.2; many(10, (i, m) => { const a = i / m * 6.28, e = Math.random() * 1.2; spawn(FX.spark, { x, y, z, vx: Math.cos(a) * (1.6 + e), vy: 1.2 + Math.random() * 1.6, vz: Math.sin(a) * (1.6 + e), life: .9 + Math.random() * .4, s: 1.4 }, i % 3 ? '#ffd96a' : '#fff6d8'); }); spawn(FX.boom, { x, y, z, life: .3, s: .5 }, '#ffe08a'); }
    }
    tickAll(dt);
  }
  function show(out, local) {
    openBattle.last.out = out;
    const pct = out ? out.pct : local.pct, kind = resultKind({ quit: b.quit, pct, sent: !!out });
    $('btResT').textContent = kind;
    $('btResBox').className = 'res parch' + (kind === '勝ち' ? '' : kind === '通信エラー' ? ' err' : ' lose');
    const lost = out ? out.lost : local.lost, rows = [];
    const list = (o, f) => Object.entries(o || {}).filter(([, n]) => n > 0).map(f).join('・');
    const row = (img, k, v, cls = '', sub = '') => `<div class="kv"><img src="assets/ui/${img}.webp" alt=""><span>${esc(k)}${sub ? `<small class="sub">${esc(sub)}</small>` : ''}</span><b class="num ${cls}">${esc(v)}</b></div>`;
    rows.push(row('power', '壊した割合', pct + '%'));
    if (out) { const loot = list(out.loot, ([r, n]) => RES[r] + n) || 'なし'; rows.push(row('res-w', '奪った素材', loot, loot.length > 8 ? 'long' : '')); }
    const lostN = Object.values(lost || {}).reduce((a, n) => a + n, 0);
    rows.push(row('troop-mars', '失った兵', lostN + '人', '', (list(lost, ([u, n]) => uName(u) + n) || '') + (local.capDown ? (lostN ? '。' : '') + capName(capKey) + 'は倒れた（しばらく休む）' : '')));
    if (out) rows.push(row('shield', '燃え落ちた建物', out.burnt ? '1棟' : '0棟', '', out.burnt ? '「' + name + '」の' + out.burnt : ''));
    if (out && out.trophies) { const t = out.trophies.att; rows.push(row('trophy', 'トロフィー', (t > 0 ? '+' : t < 0 ? '−' : '±') + Math.abs(t), t > 0 ? 'up' : t < 0 ? 'down' : '')); }
    if (out && out.ext) rows.push(row('res-e', '増援', '30秒延長', '', 'エネルギー' + ENERGY.ext + 'を使った'));
    else if (local.ext && out && !out.ext) rows.push(row('res-e', '増援', 'なし', '', '締めた時にエネルギーが足りず、延長は無しで数えた'));
    $('btResList').innerHTML = rows.join('');
    rollNumbers($('btResList'));
    if (kind === '勝ち' && party <= 0) party = budget.shake ? 2.4 : 1.2; // 金の花火は4回ほど（粒は使い回しの器の中だけ）
    const note = $('btResNote');
    note.hidden = !!out; note.textContent = out ? '' : '戦闘の通信に失敗しました。電波を確かめて「再試行」を押してください。送れないまま時間がたつと、兵を置かなかった戦いとして締められます。';
    $('btRetry').hidden = !!out;
    $('btRes').hidden = false; $('btBack').focus({ preventScroll: true });
  }
  // 結果の数字を0から数え上げる（行は CSS で順に出る）。動きを減らす設定ではそのまま出す
  function rollNumbers(root) {
    root.querySelectorAll('.kv').forEach((r, i) => r.style.setProperty('--i', i));
    if (!budget.shake) return;
    root.querySelectorAll('b.num').forEach((el, i) => {
      const m = /^([+−]?)(\d+)(\D*)$/.exec(el.textContent); if (!m) return;
      const n = +m[2], t0 = performance.now() + 180 + i * 70, dur = 650;
      el.textContent = m[1] + '0' + m[3];
      const step = now => { const t = (now - t0) / dur; el.textContent = m[1] + countUp(n, t) + m[3]; if (t < 1 && el.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function leave(out) {
    left = true;
    cv.removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel);
    hand.onclick = null; $('btQuit').onclick = $('btExtGo').onclick = $('btExtNo').onclick = $('btRetry').onclick = $('btBack').onclick = null;
    $('btQuit').classList.remove('sure'); $('btQuitT').textContent = '撤退';
    says.forEach(s => s.el.remove());
    scene.remove(world);
    for (const v of UV.values()) if (v.mat) v.mat.dispose();
    own.forEach(x => x.dispose());
    keep.lights.forEach(l => l.layers.disable(LAYER));
    cam.layers.mask = keep.mask; cam.position.copy(keep.pos); ctr.target.copy(keep.tgt); ctr.update();
    unhook();
    done(out);
  }

  syncUnits(); drawHand(); hint(); top();
  raf = requestAnimationFrame(frame);
}
