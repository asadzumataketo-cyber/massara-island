// レギオニス・アイランド 画面側。判定はすべてサーバー（Supabase Edge Function）が行い、ここは表示と操作だけ。
// 島の3D・タップ・建物の配置・起動の流れはここ。画面の板（Board 01〜10）は ui.js、決まりごとは screens.js。
import * as G from './rules.js';
import * as S from './screens.js';
import { L, cone, cyl, paintTiles as paintTerrain, bldModel, wallModel, setupLook, makeSky, makeSea, makeClouds, bake, SKY } from './models.js';
import { shoreField, homeCam, sway } from './gfx.js';
import { openBattle } from './battle-view.js';
import { initUI } from './ui.js';
import { loadBuildings, glbBuilding, loadKit, buildIsland } from './assets3d.js';
import { fixedOn, placeCheck, buildable } from './fixed.js';
import { createFixedView } from './fixed-view.js';
const API = 'https://ybotqkapbsfkkrlibkyh.supabase.co/functions/v1/island';
const KEY = 'sb_publishable_YSSWOpuQNVV9-xXUHf8-bw_LpA8jzws';
const CRED = 'massara-cred-v1', SEEN = 'massara-seen-v1';
const $ = id => document.getElementById(id);
const N = G.N, C0 = G.C0;

let cred = null; try { cred = JSON.parse(localStorage.getItem(CRED)); } catch (e) { }
let V0 = null;           // サーバーから来た最新の状態
let T = null;            // 島の地形
let recvAt = 0;          // 受け取った時刻
let busy = false;

/* ---------- 通信 ---------- */
// 失敗は toast で知らせて投げる（quiet なら知らせない）。e.net：つながらなかった（サーバーの返事が無い）
async function call(act, body = {}, quiet) {
  let r;
  try {
    r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ act, ...(cred || {}), ...body }) });
  } catch (e) { if (!quiet) toast('通信できませんでした。電波を確認してください'); e.net = 1; throw e; }
  const j = await r.json().catch(() => ({ error: '通信エラー' }));
  if (j.error) { if (!quiet) toast(j.error); const e = new Error(j.error); e.shown = 1; throw e; }
  if (j.st) apply(j);
  return j;
}

/* ---------- 3D ---------- */
const cv = $('c');
const R3 = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R3.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene(); scene.background = new THREE.Color(SKY.horizon);
// 色は sRGB で出す（setupLook）。霧の色は描画の途中で変換されるので、空の地平線と同じに見えるよう線形に直して渡す
scene.fog = new THREE.Fog(new THREE.Color(SKY.fog).convertSRGBToLinear(), 46, 120);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// 空と雲は戦闘の層（1）からも見える（戦闘画面の島の上にも同じ空）
const sky = makeSky(); sky.layers.enable(1); scene.add(sky);
const clouds = makeClouds(); clouds.children.forEach(c => c.layers.enable(1)); scene.add(clouds);
const cam = new THREE.PerspectiveCamera(42, 1, .1, 300); cam.position.set(10, 13.5, 11.5);
const ctr = new THREE.OrbitControls(cam, cv); ctr.enableDamping = true; ctr.maxPolarAngle = 1.3; ctr.minDistance = 8; ctr.maxDistance = 48;
const { sun } = setupLook(R3, scene);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 }); sun.position.set(-14, 20, 15); sun.shadow.camera.updateProjectionMatrix();
const P = k => [k % N - C0, (k / N | 0) - C0];
let sea = null; // 海は島の形（岸）に合わせて作る（apply）
const tileM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), N * N); tileM.receiveShadow = true; scene.add(tileM);
const st = () => V0.st;
const open = k => G.isOpen(st(), k);
let terr = null; // Blender 製の岸の部品から組み立てた地形（assets3d.js）。部品が読めなければ今の格子（tileM）で描く（タップの判定はどちらでも tileM）
const paintTiles = () => terr ? terr.paint(k => !open(k)) : paintTerrain(tileM, T, k => !open(k)); // 霧の外は暗く
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rockG = new THREE.DodecahedronGeometry(.32, 0); rockG.userData.keep = 1;
const nodeO = new Array(N * N).fill(null), nodeKey = new Array(N * N).fill('');
const amtNow = k => G.amt(st(), T, k, Date.now());
const occupied = k => st().blds.some(b => b.k === k);
const oreM = new THREE.MeshLambertMaterial({ color: new THREE.Color(0xe88a3a).convertSRGBToLinear(), emissive: new THREE.Color(0x552200).convertSRGBToLinear() }); oreM.userData.keep = 1;
function nodeModel(k, a) {
  const ty = T[k], g = new THREE.Group(), f = hash(k);
  if (ty === 'forest') {
    if (a <= 0) { g.add(cyl(.12, .12, '#7a5233')); const o = st().t[k]; if (o && o[1]) g.add(cone(.12, .25, '#5cb85c', .15, 0, .1)); }
    else { const s = .55 + a * .09; g.add(cyl(.07, .3, '#7a5233')); g.add(cone(.34 * s, .7 * s, '#2f8a46', 0, .25)); g.add(cone(.25 * s, .55 * s, '#3aa257', 0, .25 + .45 * s)); g.rotation.y = f * 6; }
  } else {
    const n = a <= 0 ? 1 : Math.min(3, 1 + (a / 3 | 0));
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(rockG, L(ty === 'ore' ? '#6d6460' : '#9a9e9f')); const s = a <= 0 ? .4 : .8 + hash(k + i) * .5;
      m.scale.set(s, s * .8, s); m.position.set((i - 1) * .25, .12 * s, (hash(k * 3 + i) - .5) * .4); m.rotation.set(f * 3, i, f); m.castShadow = true; g.add(m);
      if (ty === 'ore' && a > 0) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(.09), oreM); o.position.set(m.position.x, .3 * s, m.position.z); g.add(o); }
    }
  }
  const [x, z] = P(k); g.position.set(x, 0, z); g.userData.k = k; return bake(g); // 1つの Mesh にまとめて描画回数を減らす
}
function refreshNode(k, force) {
  const ty = T[k]; if (ty !== 'forest' && ty !== 'rock' && ty !== 'ore') return;
  const a = occupied(k) ? -1 : amtNow(k), key = a + ':' + JSON.stringify(st().t[k] || '');
  if (!force && key === nodeKey[k]) return; nodeKey[k] = key;
  if (nodeO[k]) { scene.remove(nodeO[k]); nodeO[k].geometry.dispose(); nodeO[k] = null; }
  if (a >= 0) { nodeO[k] = nodeModel(k, a); scene.add(nodeO[k]); }
}
// 建物の模型。ムールスは wallModel（形と材質を共有する複製なので捨てない）、島の描き方に無い物（フルメン）は真鍮の帽子の石の台
const isWallAt = (blds, k) => blds.some(o => o.t === 'wall' && o.k === k);
const wallTurn = (blds, k) => (isWallAt(blds, k - N) || isWallAt(blds, k + N)) && !(isWallAt(blds, k - 1) || isWallAt(blds, k + 1)); // 縦に並ぶ壁は90度回す
function bModel(b, blds = []) {
  const gm = glbBuilding(b.t); // Blender 製の glb がある建物はそれを使う（形と材質は共有）
  if (gm) { const [x, z] = P(b.k); gm.position.set(x, 0, z); gm.rotation.y = b.t === 'wall' ? (wallTurn(blds, b.k) ? Math.PI / 2 : 0) : (hash(b.k) * 4 | 0) * Math.PI / 2; gm.userData.k = b.k; return gm; }
  if (b.t === 'wall') {
    const m = wallModel(); m.scale.setScalar(.95); const [x, z] = P(b.k); m.position.set(x, 0, z); m.userData.k = b.k; m.userData.shared = 1;
    if (wallTurn(blds, b.k)) m.rotation.y = Math.PI / 2;
    return m;
  }
  const g = bldModel(b);
  if (g.children.length <= 1) { const BX = (w, h, d, c, y) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(c)); x.position.y = y + h / 2; x.castShadow = x.receiveShadow = true; g.add(x); }; BX(.6, .4, .6, '#a9a398', 0); BX(.42, .25, .42, '#c9a75c', .4); BX(.12, .3, .12, '#f0d98c', .65); }
  return bake(g); // 部品を1つの Mesh に（角の立った面と接地の陰り）
}
const drop = o => { if (o.userData.shared) return; o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); if (!m.material.userData.keep) m.material.dispose(); } }); };
const bO = []; let bKey = '';
function refreshB() { const key = JSON.stringify(st().blds); if (key === bKey) return; bKey = key; bO.forEach(o => { scene.remove(o); drop(o); }); bO.length = 0; st().blds.forEach(b => { const o = bModel(b, st().blds); bO.push(o); scene.add(o); }); if (terr) terr.setRoads(st().blds); }
const fogRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); fogRing.rotation.x = -Math.PI / 2; fogRing.position.set(P(G.HOME)[0], .04, P(G.HOME)[1]); scene.add(fogRing); // 開放範囲は HOME（絵の中心）からの距離

// 固定の絵のホーム画面（標準。?view=3d で今の3D、?grid=1 で較正用の格子）。背景の絵が読めたら（ok）こちらで描き、読めなければ今の3Dのまま
const FX = fixedOn(location.search) ? createFixedView({ tap: e => tap(e), debug: new URLSearchParams(location.search).get('grid') === '1' }) : null;
const fx = () => FX && FX.ok ? FX : null;
if (FX) FX.ready.then(ok => ok, e => { console.warn(e); return false; }).then(ok => { if (!ok) { console.warn('島の絵を読めませんでした（今の3Dのまま）'); FX.ok = false; FX.dispose(); } });

/* ---------- 村人と兵 ---------- */
const VM = []; const bodyC = ['#e8574a', '#3f7fd0', '#f2b632', '#6cbf5a', '#a35fc9', '#f08bb0'];
function person(c, soldier) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(.09, .12, .26, 8), L(c)); b.position.y = .13; b.castShadow = true; g.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), L('#f5d2b0')); h.position.y = .34; h.castShadow = true; g.add(h);
  if (soldier) { const hm = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), L('#7a7f86')); hm.position.y = .36; g.add(hm); const sp = cyl(.015, .55, '#7a5233', .14, 0, 0); g.add(sp); }
  else { const cr = new THREE.Mesh(new THREE.BoxGeometry(.12, .1, .12), L('#c08a55')); cr.position.set(0, .2, -.12); cr.visible = false; g.add(cr); g.userData.carry = cr; }
  return g;
}
function syncPeople() {
  const n = st().v.length;
  while (VM.length < n) { const i = VM.length, m = person(bodyC[i % bodyC.length]); const [x, z] = P(G.HOME); m.position.set(x + (Math.random() - .5), 0, z + .6); scene.add(m); VM.push({ m, st: 'idle', t: 0 }); }
  while (VM.length > n) scene.remove(VM.pop().m);
  const ws = V0.workers; VM.forEach((v, i) => { const j = ws[i] ?? -1; if (v.job !== j) { v.job = j; v.st = 'go'; v.target = null; } });
}
const SOL = [];
function syncSoldiers() {
  const n = Math.min(12, G.army(st()));
  while (SOL.length < n) { const m = person('#8e2f2f', 1); scene.add(m); SOL.push(m); }
  while (SOL.length > n) scene.remove(SOL.pop());
  const bar = st().blds.find(b => b.t === 'barracks') || st().blds[0]; const [bx, bz] = P(bar.k);
  SOL.forEach((m, i) => m.position.set(bx - .5 + (i % 4) * .28, 0, bz + .7 + (i / 4 | 0) * .28));
}
function findSource(bk, d) {
  if (d.job === 'f' && !d.shore) return bk; if (d.job === 'army') return bk;
  const want = d.job === 'w' ? 'forest' : d.job === 's' ? 'rock' : d.job === 'i' ? 'ore' : 'water';
  let best = -1, bd = 9; const x0 = bk % N, z0 = bk / N | 0;
  for (let dz = -3; dz <= 3; dz++) for (let dx = -3; dx <= 3; dx++) {
    const X = x0 + dx, Z = z0 + dz; if (X < 0 || Z < 0 || X >= N || Z >= N) continue; const k = Z * N + X;
    const ok = want === 'water' ? G.fishable(st(), T, k) : (T[k] === want && open(k) && !occupied(k));
    const d2 = Math.hypot(dx, dz); if (ok && d2 < bd) { bd = d2; best = k; }
  }
  return best < 0 ? bk : best;
}
const carryC = { w: '#c08a55', s: '#9a9e9f', i: '#e88a3a', f: '#7fc4e8' };
function peopleUpdate(dt) {
  const now = performance.now();
  VM.forEach((v, i) => {
    const m = v.m;
    const walk = (tx, tz, sp) => { const dx = tx - m.position.x, dz = tz - m.position.z, d = Math.hypot(dx, dz); if (d < .05) return true; const s = Math.min(d, sp * dt); m.position.x += dx / d * s; m.position.z += dz / d * s; m.rotation.y = Math.atan2(dx, dz); m.position.y = Math.abs(Math.sin(now / 90 + i)) * .05; return false; };
    const b = v.job >= 0 ? st().blds[v.job] : null;
    if (!b) { v.t -= dt; if (!v.home || v.t < 0) { const [x, z] = P(G.HOME); v.home = [x + (Math.random() - .5) * 2.4, z + (Math.random() - .5) * 2.4]; v.t = 2 + Math.random() * 4; } walk(v.home[0], v.home[1], .6); m.userData.carry.visible = false; return; }
    const d = G.BD[b.t], [bx, bz] = P(b.k);
    if (v.st === 'go') { if (v.target == null) v.target = findSource(b.k, d); const [tx, tz] = P(v.target); if (walk(tx * .85 + bx * .15, tz * .85 + bz * .15, 1.1)) { v.st = 'work'; v.t = d.job === 'army' || (d.job === 'f' && !d.shore) ? 4 : 2.2; } }
    else if (v.st === 'work') { v.t -= dt; m.position.y = Math.abs(Math.sin(now / 120)) * .08; if (v.t <= 0) { m.userData.carry.visible = d.job !== 'army'; m.userData.carry.material.color.set(carryC[d.job] || carryC.f).convertSRGBToLinear(); v.st = 'back'; } }
    else if (v.st === 'back') { if (walk(bx, bz + .45, 1.1)) { m.userData.carry.visible = false; v.st = 'go'; v.target = null; } }
  });
  SOL.forEach((m, i) => { m.position.y = Math.abs(Math.sin(now / 400 + i)) * .03; });
}

/* ---------- 状態の反映 ---------- */
let first = true, ui = null;
function apply(j) {
  const prevLv = V0 ? V0.st.lv : -1;
  if (S.islandSwitched(V0, j)) { // データ連携で別の島になった：地形と資源の模型を作り直す
    T = null; first = true;
    if (terr) { scene.remove(terr.mesh); terr.drop(); terr = null; tileM.visible = true; }
    for (let k = 0; k < N * N; k++) { if (nodeO[k]) { scene.remove(nodeO[k]); nodeO[k].geometry.dispose(); nodeO[k] = null; } nodeKey[k] = ''; }
  }
  V0 = j; recvAt = Date.now();
  if (!T) {
    T = G.genIsland(j.st.seed); if (sea) { scene.remove(sea); sea.userData.drop(); } sea = makeSea(shoreField(T, N)); scene.add(sea);
    const TT = T; loadKit().then(ok => { // 岸の部品が読めたら、この島の格子から地形を組み立てて差し替える（別の島に変わっていたら作らない）
      if (!ok || T !== TT || terr) return;
      const r = buildIsland(TT); if (!r) return;
      terr = r; scene.add(r.mesh); tileM.visible = false; paintTiles(); r.setRoads(st().blds);
    }).catch(e => console.warn('島の地形の glb を使えませんでした（今の格子のまま）', e));
  }
  if (first) frameIsland(j.st.lv);
  if (first || prevLv !== j.st.lv) { paintTiles(); fogRing.scale.setScalar(G.LV[j.st.lv].r); fogRing.visible = j.st.lv < G.LV.length - 1; }
  refreshB();
  for (let k = 0; k < N * N; k++) refreshNode(k, first);
  syncPeople(); syncSoldiers(); if (started) showLogs();
  if (ui) ui.onState();
  first = false;
}
const serverNow = () => V0 ? V0.now + (Date.now() - recvAt) : Date.now();
function disp() { // サーバー値＋経過時間ぶんの見込み
  const s = st(), m = Math.min(2, (Date.now() - recvAt) / 60000), r = {};
  for (const k of ['w', 's', 'f', 'i']) r[k] = Math.max(0, Math.min(V0.cap, s.r[k] + (V0.rates[k] || 0) * m));
  r.e = Math.max(0, Math.min(V0.ecap || 60, (s.r.e || 0) + (V0.rates.e || 0) * m));
  return r;
}

/* ---------- 演出 ---------- */
let tt; function toast(m, icon, ms = 2400) { const t = $('toast'); t.innerHTML = (icon ? `<img src="assets/ui/${icon}.webp" alt="">` : '') + '<span></span>'; t.lastChild.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }
const evQ = []; let evOn = false;
function event(m, bad) { evQ.push([m, bad]); if (!evOn) nextEv(); }
function nextEv() { const x = evQ.shift(); if (!x) { evOn = false; return; } evOn = true; const e = $('ev'); e.textContent = x[0]; e.className = 'ev parch on' + (x[1] ? ' bad' : ''); setTimeout(() => { e.className = 'ev parch'; setTimeout(nextEv, 350); }, 3800); }
function showLogs() {
  let seen = 0; try { seen = +localStorage.getItem(SEEN) || 0; } catch (e) { }
  const fresh = st().log.filter(l => l.at > seen);
  if (seen === 0 && fresh.length > 3) fresh.splice(0, fresh.length - 3);
  fresh.forEach(l => event(l.m, l.bad));
  const last = st().log.length ? st().log[st().log.length - 1].at : seen;
  try { localStorage.setItem(SEEN, String(Math.max(seen, last))); } catch (e) { }
}
const v3 = new THREE.Vector3();
function floatText(k, txt, bad) { const [x, z] = P(k); v3.set(x, .8, z).project(cam); const q = fx() ? fx().screenOf(k) : { x: (v3.x + 1) / 2 * innerWidth, y: (1 - v3.y) / 2 * innerHeight }; const el = document.createElement('div'); el.className = 'pop'; el.textContent = txt; if (bad) el.style.color = '#ffd0c8'; el.style.left = (q.x - 30) + 'px'; el.style.top = (q.y - 10) + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 1000); }
// 確認の小窓（Board 10）。btns：[[文字, 押した時の関数]]。2つ以上なら最後が主のボタン。関数が false を返すと閉じない
const escH = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
function dlg(t, p, btns, extraHTML = '') {
  $('dT').textContent = t; $('dP').textContent = p; $('dP').hidden = !p; $('dX').innerHTML = extraHTML;
  $('dB').innerHTML = btns.map((b, i) => `<button data-i="${i}" class="btn sm ${i === btns.length - 1 && btns.length > 1 ? 'navy' : 'cream'}">${escH(b[0])}</button>`).join('');
  $('dlg').classList.add('on'); $('dB').lastChild.focus({ preventScroll: true });
  $('dB').onclick = e => { const b = e.target.closest('button'); if (!b) return; const f = btns[b.dataset.i][1]; if (f && f() === false) return; $('dlg').classList.remove('on'); };
}
function bump(k) { const o = nodeO[k]; if (!o) return; o.scale.set(1.15, .85, 1.15); setTimeout(() => o.scale.set(1, 1, 1), 110); }

/* ---------- 建物の配置（Board 04：置く・やめる） ---------- */
let place = null;   // { kind, k, ghost, ok }
const markM = new THREE.MeshBasicMaterial({ color: 0x43c463, transparent: true, opacity: .55, depthWrite: false });
const mark = new THREE.Mesh(new THREE.PlaneGeometry(.96, .96).rotateX(-Math.PI / 2), markM); mark.position.y = .02; mark.visible = false; mark.renderOrder = 2; scene.add(mark);
function ghostOf(kind, k) {
  const g = bModel({ t: kind, k }, st().blds), mats = [];
  g.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = .62; m.material.depthWrite = false; mats.push(m.material); m.castShadow = false; } });
  g.userData.mats = mats; return g;
}
function dropGhost() { if (!place || !place.ghost) return; const g = place.ghost; scene.remove(g); g.userData.mats.forEach(m => m.dispose()); if (!g.userData.shared) g.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); place.ghost = null; }
function startPlace(kind) {
  cancelPlace(); ui.card.hide();
  place = { kind, k: -1, ghost: null, ok: false };
  if (fx()) { const now = Date.now(); place.cells = new Set(); for (let k = 0; k < N * N; k++) if (buildable(k) && placeCheck(S.canPlace(st(), T, k, kind, now), k).ok) place.cells.add(k); } // 固定の絵：置ける草地のマス（緑の薄い光で出す）
  $('nav').hidden = true; $('hud').hidden = true; $('placetop').hidden = false; $('legend').hidden = false;
  const d = G.BD[kind];
  $('placebar').innerHTML = `<div class="pb-a"><img src="${thumb(kind)}" alt=""><div><b>${escH(d.n)}</b><small class="muted" id="pbHint">${d.shore ? '水辺のとなりをタップ' : '置く場所をタップしてください'}</small></div></div>
    <div class="acts"><button class="btn" id="pbGo" disabled>置く</button><button class="btn cream" id="pbNo">やめる</button></div>`;
  $('placebar').hidden = false;
  $('pbNo').onclick = cancelPlace;
  $('pbGo').onclick = commitPlace;
}
function aimPlace(k) {
  if (!place) return;
  const r0 = S.canPlace(st(), T, k, place.kind, Date.now()), r = fx() ? placeCheck(r0, k) : r0; // 固定の絵では草地のマスだけ
  place.k = k; place.ok = r.ok;
  dropGhost();
  if (fx()) { $('pbGo').disabled = !r.ok; $('pbHint').textContent = r.ok ? 'ここに置けます' : r.why; return; } // 置く場所と建物の絵は fixed-view が描く
  place.ghost = ghostOf(place.kind, k); scene.add(place.ghost);
  const [x, z] = P(k); mark.position.set(x, G.isLand(T[k]) ? .02 : -.38, z); mark.visible = true; markM.color.set(r.ok ? 0x43c463 : 0xe2574c).convertSRGBToLinear();
  $('pbGo').disabled = !r.ok; $('pbHint').textContent = r.ok ? 'ここに置けます' : r.why;
}
function cancelPlace() {
  if (!place) return; dropGhost(); place = null; mark.visible = false;
  ['placebar', 'placetop', 'legend'].forEach(id => $(id).hidden = true);
  if (started) { $('nav').hidden = false; $('hud').hidden = false; }
}
async function commitPlace() {
  if (!place || !place.ok || busy) return;
  const { kind, k } = place, d = G.BD[kind]; busy = true; $('pbGo').disabled = true;
  try { await flushGather(); await call('build', { t: kind, k }); toast(d.n + 'を建てました'); cancelPlace(); }
  catch (e) { if (place) $('pbGo').disabled = false; }
  finally { busy = false; }
}

/* ---------- 建物の札の絵（建設・図鑑）。小さな描画器で一度だけ描いて画像にする ---------- */
const TH = {}; let thP = null;
const BLANK = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const thumb = k => TH[k] || BLANK;
function thumbsReady() {
  if (thP) return thP;
  thP = new Promise(res => requestAnimationFrame(() => {
    let r = null;
    try {
      r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(160, 160, false); r.setPixelRatio(1);
      const sc = new THREE.Scene(); setupLook(r, sc).sun.position.set(-4, 10, 7);
      const c = new THREE.PerspectiveCamera(30, 1, .1, 50); c.position.set(2.2, 2.1, 2.6); c.lookAt(0, .35, 0);
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, .16, 1.06), L('#9bd06e')); base.position.y = -.08; base.receiveShadow = true; sc.add(base);
      for (const k of Object.keys(G.BD)) {
        const m = bModel({ t: k, k: G.HOME }); m.position.set(0, 0, 0); m.rotation.y = 0;
        sc.add(m); r.render(sc, c); TH[k] = r.domElement.toDataURL('image/png'); sc.remove(m); drop(m);
      }
      base.geometry.dispose(); base.material.dispose();
    } catch (e) { console.warn('建物の絵を作れませんでした', e); }
    if (r) { r.dispose(); r.forceContextLoss(); }
    res();
  }));
  return thP;
}
// 建物の glb が届いたら、島の建物と、もう作ってあった建設メニューの絵を新しい模型で描き直す（届かなければ今の模型のまま）
loadBuildings().then(ok => {
  if (!ok) return;
  if (V0) { bKey = ''; refreshB(); }
  if (!thP) return;
  thP = null; for (const k of Object.keys(TH)) delete TH[k];
  thumbsReady().then(() => document.querySelectorAll('[data-thumb]').forEach(i => { i.src = thumb(i.dataset.thumb); }));
}).catch(e => console.warn('建物の glb を使えませんでした（今の模型のまま）', e));

/* ---------- タップ ---------- */
const ray = new THREE.Raycaster(), mv = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => { if (!down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (d < 9) tap(e); });
function pickK(e) {
  if (fx()) return fx().pick(e.clientX, e.clientY);
  const r = cv.getBoundingClientRect(); mv.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mv, cam);
  const h = ray.intersectObjects([tileM, ...bO, ...nodeO.filter(Boolean)], true)[0]; if (!h) return -1;
  if (h.object === tileM) return h.instanceId; let o = h.object; while (o && o.userData.k == null) o = o.parent; return o ? o.userData.k : -1;
}
let gq = [], gTimer = null, gBusy = false;
function queueGather(k) { gq.push(k); clearTimeout(gTimer); gTimer = setTimeout(flushGather, 900); }
async function flushGather() {
  if (gBusy) { gTimer = setTimeout(flushGather, 400); return; }
  if (!gq.length) return; const ks = gq.splice(0, 20); gBusy = true;
  try { const j = await call('gather', { ks }); const o = j.out || {}; if (o.got && o.got.f) toast('魚が釣れた！ 食料+' + o.got.f, 'res-f'); else if (o.miss) toast('魚に逃げられた…'); } catch (e) { } finally { gBusy = false; if (gq.length) flushGather(); }
}
function tap(e) {
  if (!V0 || !started || document.body.classList.contains('battle') || ui.open()) return; /* 戦闘中のタップは戦闘画面が受ける */
  const k = pickK(e); if (k < 0) return;
  if (place) return aimPlace(k);
  const ty = T[k], bi = st().blds.findIndex(b => b.k === k);
  if (ty !== 'sea' && !open(k) && !G.fishable(st(), T, k)) return ui.card.fog();
  if (bi >= 0) return ui.card.bld(k);
  ui.card.hide();
  const res = ty === 'forest' ? 'w' : ty === 'rock' ? 's' : ty === 'ore' ? 'i' : null;
  if (res) {
    const a = amtNow(k); if (a <= 0) return toast(ty === 'forest' ? '苗木が育つのを待とう' : '掘りつくした。しばらく待とう');
    if (disp()[res] >= V0.cap) return floatText(k, '倉庫がいっぱい', 1);
    // 先に見た目だけ反映して、まとめてサーバーへ
    st().t[k] = [a - 1, a - 1 <= 0 ? Date.now() + G.REGROW_MS[ty] : 0]; st().r[res] += 1; refreshNode(k); bump(k); floatText(k, '+1' + G.RES[res] + (fx() ? '（のこり' + (a - 1) + '）' : '')); ui.hud(); queueGather(k); return; // 固定の絵は木・岩を描かないので、残りの数を文字で出す
  }
  if (G.fishable(st(), T, k)) { floatText(k, '釣り糸をたらした…'); queueGather(k); }
}

/* ---------- 戦闘 ---------- */
async function battle(to, name) {
  ui.close(); ui.card.hide(); cancelPlace();
  await flushGather();
  const out = await openBattle({ call, scene, cam, ctr, to, name, fixed: !!fx() }); // 絵の島のホームなら戦闘も絵の島の上（絵が読めなければ openBattle が3Dに戻す）
  ui.reset();
  call('state', {}, true).catch(() => { });
  if (out === null) ui.show('sortie'); // 始められなかった（理由は toast）。出撃の画面に戻す
  return out;
}

/* ---------- 起動の流れ（Board 01・02） ---------- */
let started = false, screenOn = false;
function setCred(c, temp) { cred = c; if (temp) return; try { if (c) localStorage.setItem(CRED, JSON.stringify(c)); else localStorage.removeItem(CRED); } catch (e) { } }
const bootEl = $('boot'), bootHTML = bootEl.innerHTML;
function bootView(kind) {
  bootEl.hidden = kind === 'hide';
  if (kind === 'offline') {
    bootEl.innerHTML = `<div class="parch" role="alert"><svg class="ico" style="width:52px;height:52px;color:var(--bad);margin:0 auto" aria-hidden="true"><use href="#i-wifi"/></svg><h2>サーバーに接続できませんでした</h2><p>通信環境を確認のうえ、もう一度お試しください。</p>
      <button class="btn navy sm" id="bRetry"><svg class="ico" aria-hidden="true"><use href="#i-retry"/></svg>再試行</button><button class="btn cream sm" id="bTitle"><svg class="ico" aria-hidden="true"><use href="#i-home"/></svg>タイトルへ戻る</button></div>`;
    $('bRetry').onclick = () => boot(); $('bTitle').onclick = () => { bootView('hide'); ui.title(); };
  } else if (kind === 'loading') bootEl.innerHTML = bootHTML;
}
// j：join の返り値（作ったばかりの島）。無ければ state を読む
async function boot(j) {
  if (!cred) { bootView('hide'); return ui.title(); }
  if (!j) {
    bootView('loading');
    try { await call('state', {}, true); }
    catch (e) {
      if (!e.net && /ログイン|見つかりません/.test(e.message)) { setCred(null); bootView('hide'); ui.title(); return toast('島が見つかりませんでした。島を作り直すか、データ連携で戻してください', '', 4000); }
      return bootView('offline');
    }
  }
  bootView('hide');
  begin();
  if (S.bootRoute({ cred, v: V0 }) === 'onboard') ui.onboard(); else ui.close();
}
function begin() {
  if (started) return; started = true;
  $('hud').hidden = false; $('nav').hidden = false; showLogs(); ui.hud();
  setInterval(() => { if (!document.hidden && !busy && !gq.length && !document.body.classList.contains('battle')) call('state', {}, true).catch(() => { }); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && started) call('state', {}, true).catch(() => { }); });
}

ui = initUI({
  call, V: () => V0, now: serverNow, disp, toast, dlg, cred: () => cred, setCred, boot, started: () => started,
  place: startPlace, cancel: cancelPlace, battle, thumb, thumbsReady,
  shieldLeft: () => V0 ? V0.shield - (Date.now() - recvAt) : 0,
  screenOn: on => { screenOn = on; if (on && ui) ui.card.hide(); }
});

/* ---------- ループ ---------- */
function size() { R3.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < 600 ? 55 : 42; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
// 最初のカメラ：開拓した範囲（半径）が画面の横幅に収まる距離。向きは今までと同じ斜め上から
const camDir = new THREE.Vector3(10, 13.5, 11.5).normalize();
function frameIsland(lv) {
  const a = innerWidth / innerHeight, { dist } = homeCam(a, G.LV[lv].r + .5, cam.fov), off = dist * (a > 1 ? .13 : .05); // 上の表示に隠れない分だけ、見る点を奥へずらす
  ctr.target.set(-camDir.x, 0, -camDir.z).normalize().multiplyScalar(off); cam.position.copy(camDir).multiplyScalar(dist).add(ctr.target); ctr.update();
}
// 放っておくと、カメラが島のまわりをごくゆっくり行き来する（触ったら止まる。動きを減らす設定では動かさない）
let idle = 0, swayed = 0;
const still = () => { idle = 0; swayed = 0; };
['pointerdown', 'wheel'].forEach(t => cv.addEventListener(t, still, { passive: true }));
const yAxis = new THREE.Vector3(0, 1, 0);
function drift(dt) {
  if (reduced.matches || place) { still(); return; }
  idle += dt; if (idle < 6) return;
  const s = sway(idle - 6), d = s - swayed; swayed = s;
  cam.position.sub(ctr.target).applyAxisAngle(yAxis, d).add(ctr.target);
}
let last = performance.now(), acc = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  const war = document.body.classList.contains('battle');   // 戦闘中は戦闘の物（層1）だけをカメラが見る
  if (!war && (screenOn || !V0)) return;                    // 全画面の板が出ている間は描かない（電池の節約）
  const sec = now / 1000; if (!reduced.matches) clouds.userData.update(dt); // 動きを減らす設定では雲も止める
  if (war) { ctr.update(); R3.render(scene, cam); return; }
  if (sea) sea.userData.update(reduced.matches ? 0 : sec);
  acc += dt; if (acc > 1) { acc = 0; ui.hud(); for (let k = 0; k < N * N; k++) refreshNode(k); }
  if (fx()) { fx().draw(st().blds, place, now, reduced.matches); return; } // 固定の絵：3D は描かない（動きを減らす設定では景色も止める）
  peopleUpdate(dt); drift(dt);
  if (place && place.ghost) place.ghost.position.y = .05 + Math.sin(now / 200) * .04;
  ctr.update(); R3.render(scene, cam);
}
requestAnimationFrame(loop);
boot();
// 戦闘画面（battle-view.js の openBattle）に渡すもの
export { call, scene, cam, ctr };
export const terrain = () => T; // 確認用：今の島の地形
