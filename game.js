// まっさら島 画面側。判定はすべてサーバー（Supabase Edge Function）が行い、ここは表示と操作だけ。
import * as G from './rules.js';
const API = 'https://ybotqkapbsfkkrlibkyh.supabase.co/functions/v1/island';
const KEY = 'sb_publishable_YSSWOpuQNVV9-xXUHf8-bw_LpA8jzws';
const CRED = 'massara-cred-v1', SEEN = 'massara-seen-v1';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = G.N, C0 = G.C0;

let cred = null; try { cred = JSON.parse(localStorage.getItem(CRED)); } catch (e) { }
let V0 = null;           // サーバーから来た最新の状態
let T = null;            // 島の地形
let recvAt = 0;          // 受け取った時刻
let busy = false;

/* ---------- 通信 ---------- */
async function call(act, body = {}) {
  let r;
  try {
    r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify({ act, ...(cred || {}), ...body }) });
  } catch (e) { toast('通信できませんでした。電波を確認してね'); throw e; }
  const j = await r.json().catch(() => ({ error: '通信エラー' }));
  if (j.error) { toast(j.error); const e = new Error(j.error); e.shown = 1; throw e; }
  if (j.st) apply(j);
  return j;
}

/* ---------- 3D ---------- */
const cv = $('c');
const R3 = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R3.setPixelRatio(Math.min(devicePixelRatio, 2)); R3.shadowMap.enabled = true; R3.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x9fd3ea); scene.fog = new THREE.Fog(0x9fd3ea, 40, 90);
const cam = new THREE.PerspectiveCamera(42, 1, .1, 300); cam.position.set(10, 13.5, 11.5);
const ctr = new THREE.OrbitControls(cam, cv); ctr.enableDamping = true; ctr.maxPolarAngle = 1.3; ctr.minDistance = 8; ctr.maxDistance = 48;
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x58704a, .72));
const sun = new THREE.DirectionalLight(0xfff0d6, .95); sun.position.set(-14, 26, 12); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 }); scene.add(sun);
const L = c => new THREE.MeshLambertMaterial({ color: c });
const P = k => [k % N - C0, (k / N | 0) - C0];
const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), L(0x3d9cd0)); sea.rotation.x = -Math.PI / 2; sea.position.y = -.42; scene.add(sea);
const tileM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: 0xffffff }), N * N); tileM.receiveShadow = true; scene.add(tileM);
const O = new THREE.Object3D(), col = new THREE.Color(), fogC = new THREE.Color(0x6c7f8c);
const st = () => V0.st;
const open = k => G.isOpen(st(), k);
function paintTiles() {
  for (let k = 0; k < N * N; k++) {
    const [x, z] = P(k), ty = T[k]; let h = .6, y = -.3, c;
    if (ty === 'sea') { h = .05; y = -.6; c = '#3d9cd0'; }
    else if (ty === 'water') { h = .2; y = -.45; c = '#4fb3df'; }
    else { const shore = G.nb(k).some(j => T[j] === 'sea'); c = shore ? '#ead9a3' : ((k % N + (k / N | 0)) % 2 ? '#93cd6c' : '#8ac663'); if (ty === 'rock' || ty === 'ore') c = '#a9b38f'; }
    O.position.set(x, y, z); O.scale.set(1, h, 1); O.updateMatrix(); tileM.setMatrixAt(k, O.matrix);
    col.set(c); if (ty !== 'sea' && !open(k)) col.multiplyScalar(.5).lerp(fogC, .35); tileM.setColorAt(k, col);
  }
  tileM.instanceMatrix.needsUpdate = true; tileM.instanceColor.needsUpdate = true;
}
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = m.receiveShadow = true; return m; };
const cone = (r, h, c, x = 0, y = 0, z = 0, s = 6) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, s), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; };
const cyl = (r, h, c, x = 0, y = 0, z = 0, s = 8) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, s), L(c)); m.position.set(x, y + h / 2, z); m.castShadow = true; return m; };
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const rockG = new THREE.DodecahedronGeometry(.32, 0);
const nodeO = new Array(N * N).fill(null), nodeKey = new Array(N * N).fill('');
const amtNow = k => G.amt(st(), T, k, Date.now());
const occupied = k => st().blds.some(b => b.k === k);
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
      if (ty === 'ore' && a > 0) { const o = new THREE.Mesh(new THREE.OctahedronGeometry(.09), new THREE.MeshLambertMaterial({ color: 0xe88a3a, emissive: 0x552200 })); o.position.set(m.position.x, .3 * s, m.position.z); g.add(o); }
    }
  }
  const [x, z] = P(k); g.position.set(x, 0, z); g.userData.k = k; return g;
}
function refreshNode(k, force) {
  const ty = T[k]; if (ty !== 'forest' && ty !== 'rock' && ty !== 'ore') return;
  const a = occupied(k) ? -1 : amtNow(k), key = a + ':' + JSON.stringify(st().t[k] || '');
  if (!force && key === nodeKey[k]) return; nodeKey[k] = key;
  if (nodeO[k]) { scene.remove(nodeO[k]); nodeO[k] = null; }
  if (a >= 0) { nodeO[k] = nodeModel(k, a); scene.add(nodeO[k]); }
}
function bModel(b) {
  const g = new THREE.Group(), t = b.t;
  const roof = (r, h, c, y) => { const m = cone(r, h, c, 0, y, 0, 4); m.rotation.y = Math.PI / 4; return m; };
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
const bO = []; let bKey = '';
function refreshB() { const key = JSON.stringify(st().blds); if (key === bKey) return; bKey = key; bO.forEach(o => scene.remove(o)); bO.length = 0; st().blds.forEach(b => { const o = bModel(b); bO.push(o); scene.add(o); }); }
const fogRing = new THREE.Mesh(new THREE.RingGeometry(1, 1.06, 64), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55 })); fogRing.rotation.x = -Math.PI / 2; fogRing.position.y = .04; scene.add(fogRing);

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
  const n = Math.min(12, st().army || 0);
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
function peopleUpdate(dt) {
  const now = performance.now();
  VM.forEach((v, i) => {
    const m = v.m;
    const walk = (tx, tz, sp) => { const dx = tx - m.position.x, dz = tz - m.position.z, d = Math.hypot(dx, dz); if (d < .05) return true; const s = Math.min(d, sp * dt); m.position.x += dx / d * s; m.position.z += dz / d * s; m.rotation.y = Math.atan2(dx, dz); m.position.y = Math.abs(Math.sin(now / 90 + i)) * .05; return false; };
    const b = v.job >= 0 ? st().blds[v.job] : null;
    if (!b) { v.t -= dt; if (!v.home || v.t < 0) { const [x, z] = P(G.HOME); v.home = [x + (Math.random() - .5) * 2.4, z + (Math.random() - .5) * 2.4]; v.t = 2 + Math.random() * 4; } walk(v.home[0], v.home[1], .6); m.userData.carry.visible = false; return; }
    const d = G.BD[b.t], [bx, bz] = P(b.k);
    if (v.st === 'go') { if (v.target == null) v.target = findSource(b.k, d); const [tx, tz] = P(v.target); if (walk(tx * .85 + bx * .15, tz * .85 + bz * .15, 1.1)) { v.st = 'work'; v.t = d.job === 'army' || (d.job === 'f' && !d.shore) ? 4 : 2.2; } }
    else if (v.st === 'work') { v.t -= dt; m.position.y = Math.abs(Math.sin(now / 120)) * .08; if (v.t <= 0) { m.userData.carry.visible = d.job !== 'army'; m.userData.carry.material.color.set(d.job === 'w' ? '#c08a55' : d.job === 's' ? '#9a9e9f' : d.job === 'i' ? '#e88a3a' : '#7fc4e8'); v.st = 'back'; } }
    else if (v.st === 'back') { if (walk(bx, bz + .45, 1.1)) { m.userData.carry.visible = false; v.st = 'go'; v.target = null; } }
  });
  SOL.forEach((m, i) => { m.position.y = Math.abs(Math.sin(now / 400 + i)) * .03; });
}

/* ---------- 状態の反映 ---------- */
let first = true;
function apply(j) {
  const prevLv = V0 ? V0.st.lv : -1;
  V0 = j; recvAt = Date.now();
  if (!T) T = G.genIsland(j.st.seed);
  if (first || prevLv !== j.st.lv) { paintTiles(); fogRing.scale.setScalar(G.LV[j.st.lv].r); fogRing.visible = j.st.lv < G.LV.length - 1; }
  refreshB();
  for (let k = 0; k < N * N; k++) refreshNode(k, first);
  syncPeople(); syncSoldiers(); showLogs(); ui();
  first = false;
}
function disp() { // サーバー値＋経過時間ぶんの見込み
  const s = st(), m = (Date.now() - recvAt) / 60000, r = {};
  for (const k of ['w', 's', 'f', 'i']) r[k] = Math.max(0, Math.min(V0.cap, s.r[k] + (V0.rates[k] || 0) * Math.min(m, 2)));
  return r;
}
function ui() {
  if (!V0) return; const r = disp(), c = V0.cap;
  for (const k of ['w', 's', 'f', 'i']) { $(k).textContent = Math.floor(r[k]) + '/' + c; $('r' + k).classList.toggle('full', r[k] >= c); }
  $('p').textContent = st().v.length + '/' + V0.homes; $('a').textContent = st().army || 0;
  const g = G.GOALS[st().g]; $('goal').innerHTML = g ? '<b>目標</b> ' + esc(g[0]) : '<b>目標</b> 全部クリア！ 島を守りながら略奪しまくろう';
  const sh = V0.shield - (Date.now() - recvAt); $('shield').textContent = sh > 0 ? '保護中 ' + fmtMin(sh) : '';
}
const fmtMin = ms => { const m = Math.ceil(ms / 60000); return m >= 60 ? Math.floor(m / 60) + '時間' + (m % 60 ? m % 60 + '分' : '') : m + '分'; };

/* ---------- 演出 ---------- */
let tt; function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2200); }
const evQ = []; let evOn = false;
function event(m, bad) { evQ.push([m, bad]); if (!evOn) nextEv(); }
function nextEv() { const x = evQ.shift(); if (!x) { evOn = false; return; } evOn = true; const e = $('ev'); e.textContent = x[0]; e.className = 'ev on' + (x[1] ? ' bad' : ''); setTimeout(() => { e.className = 'ev'; setTimeout(nextEv, 350); }, 3800); }
function showLogs() {
  let seen = 0; try { seen = +localStorage.getItem(SEEN) || 0; } catch (e) { }
  const fresh = st().log.filter(l => l.at > seen);
  if (seen === 0 && fresh.length > 3) fresh.splice(0, fresh.length - 3);
  fresh.forEach(l => event(l.m, l.bad));
  const last = st().log.length ? st().log[st().log.length - 1].at : seen;
  try { localStorage.setItem(SEEN, String(Math.max(seen, last))); } catch (e) { }
}
const v3 = new THREE.Vector3();
function floatText(k, txt, bad) { const [x, z] = P(k); v3.set(x, .8, z).project(cam); const el = document.createElement('div'); el.className = 'pop'; el.textContent = txt; if (bad) el.style.color = '#ffd0c8'; el.style.left = ((v3.x + 1) / 2 * innerWidth - 30) + 'px'; el.style.top = ((1 - v3.y) / 2 * innerHeight - 10) + 'px'; document.body.appendChild(el); setTimeout(() => el.remove(), 1000); }
function card(t, p) { $('ct').textContent = t; $('cp').textContent = p; $('card').classList.add('on'); clearTimeout(card.t); card.t = setTimeout(() => $('card').classList.remove('on'), 4000); }
function dlg(t, p, btns, extraHTML = '') {
  $('dT').textContent = t; $('dP').textContent = p; $('dX').innerHTML = extraHTML;
  $('dB').innerHTML = btns.map((b, i) => `<button data-i="${i}" class="${i === btns.length - 1 && btns.length > 1 ? 'go' : ''}">${esc(b[0])}</button>`).join('');
  $('dlg').classList.add('on');
  $('dB').onclick = e => { const b = e.target.closest('button'); if (!b) return; const f = btns[b.dataset.i][1]; if (f && f() === false) return; $('dlg').classList.remove('on'); };
}
function bump(k) { const o = nodeO[k]; if (!o) return; o.scale.set(1.15, .85, 1.15); setTimeout(() => o.scale.set(1, 1, 1), 110); }

/* ---------- 道具 ---------- */
let tool = 'hand', pick = null;
const TOOLS = {
  hand: ['採取', '<path d="M9 16V8a2 2 0 0 1 4 0v6V6a2 2 0 0 1 4 0v8V8a2 2 0 0 1 4 0v10c0 5-3 8-7 8s-6-2-8-5l-3-5a2 2 0 0 1 3-2l3 3" fill="#f5d2b0" stroke="#7a5233" stroke-width="1.5"/>'],
  build: ['建てる', '<path d="M4 15 16 6l12 9" fill="#c8553a"/><rect x="7" y="15" width="18" height="11" fill="#f1e6cf" stroke="#bba"/><rect x="14" y="19" width="4" height="7" fill="#7a4b2a"/>'],
  expand: ['開拓', '<path d="M16 4v24M4 16h24" stroke="#ee7a2f" stroke-width="3" stroke-linecap="round"/><circle cx="16" cy="16" r="10" fill="none" stroke="#3d9cd0" stroke-width="2.5" stroke-dasharray="4 3"/>'],
  bull: ['壊す', '<path d="M8 8l16 16M24 8 8 24" stroke="#d9443a" stroke-width="4" stroke-linecap="round"/>'],
  war: ['対戦', '<path d="M6 6l14 14M26 6 12 20" stroke="#8e2f2f" stroke-width="3.5" stroke-linecap="round"/><path d="M5 22l5 5M27 22l-5 5" stroke="#7a5233" stroke-width="3.5" stroke-linecap="round"/>']
};
$('tray').innerHTML = Object.entries(TOOLS).map(([k, [n, s]]) => `<button class="tool${k === 'war' ? ' war' : ''}" data-k="${k}" aria-pressed="${k === tool}"><svg viewBox="0 0 32 32">${s}</svg><span>${n}</span></button>`).join('');
function setTool(k) { tool = k; document.querySelectorAll('.tool').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k || (k === 'place' && b.dataset.k === 'build'))); }
$('tray').addEventListener('click', e => {
  const b = e.target.closest('.tool'); if (!b || !V0) return; const k = b.dataset.k; $('card').classList.remove('on');
  if (k === 'build') return openBuild(); if (k === 'expand') return expand(); if (k === 'war') return openWar();
  setTool(k); toast(k === 'hand' ? '木・岩・水辺をタップして素材を集めよう' : '壊す建物をタップ（素材が半分戻る）');
});
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('.sheet').classList.remove('on'));
const costTxt = c => Object.entries(c).map(([r, n]) => `<span class="${disp()[r] >= n ? '' : 'no'}">${G.RES[r]}${n}</span>`).join(' ') || '無料';
function openBuild() {
  $('list').innerHTML = Object.entries(G.BD).filter(([, d]) => !d.hide).map(([k, d]) => { const lock = d.lv && st().lv < d.lv; return `<button class="rc" data-k="${k}" ${lock ? 'disabled' : ''}><b>${d.n}</b><i>${lock ? '開拓レベル' + d.lv + 'で解放' : esc(d.d)}</i><div class="cost">${costTxt(d.cost)}</div></button>`; }).join('');
  $('bsheet').classList.add('on');
}
$('list').addEventListener('click', e => {
  const b = e.target.closest('.rc'); if (!b || b.disabled) return; const d = G.BD[b.dataset.k];
  if (!Object.entries(d.cost).every(([r, n]) => disp()[r] >= n)) return toast('素材が足りません');
  pick = b.dataset.k; setTool('place'); $('bsheet').classList.remove('on'); toast(d.n + 'を建てる場所をタップ' + (d.shore ? '（水辺のとなり）' : ''));
});
function expand() {
  const nx = G.LV[st().lv + 1]; if (!nx) return toast('島はすべて開拓済みです');
  dlg('島を開拓する？', '霧が晴れて、外側の土地が使えるようになります。' + (st().lv === 0 ? '\n外側には鉄鉱石があり、鉱山と兵舎が解放されます。' : ''), [['やめる'], ['開拓する（' + Object.entries(nx.c).map(([r, n]) => G.RES[r] + n).join(' ') + '）', () => { call('expand').then(() => toast('開拓しました！')).catch(() => { }); }]]);
}

/* ---------- タップ ---------- */
const ray = new THREE.Raycaster(), mv = new THREE.Vector2(); let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => { if (!down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (d < 9) tap(e); });
function pickK(e) {
  const r = cv.getBoundingClientRect(); mv.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(mv, cam);
  const h = ray.intersectObjects([tileM, ...bO, ...nodeO.filter(Boolean)], true)[0]; if (!h) return -1;
  if (h.object === tileM) return h.instanceId; let o = h.object; while (o && o.userData.k == null) o = o.parent; return o ? o.userData.k : -1;
}
let gq = [], gTimer = null, gBusy = false;
function queueGather(k) { gq.push(k); clearTimeout(gTimer); gTimer = setTimeout(flushGather, 900); }
async function flushGather() {
  if (gBusy) { gTimer = setTimeout(flushGather, 400); return; }
  if (!gq.length) return; const ks = gq.splice(0, 20); gBusy = true;
  try { const j = await call('gather', { ks }); const o = j.out || {}; if (o.got && o.got.f) toast('魚が釣れた！ 食料+' + o.got.f); else if (o.miss) toast('魚に逃げられた…'); } catch (e) { } finally { gBusy = false; if (gq.length) flushGather(); }
}
function tap(e) {
  if (!V0) return; const k = pickK(e); if (k < 0) return; const ty = T[k], bi = st().blds.findIndex(b => b.k === k);
  if (ty !== 'sea' && !open(k) && !G.fishable(st(), T, k)) return toast('霧の中です。開拓すると使えます');
  if (tool === 'hand') {
    if (bi >= 0) { const b = st().blds[bi], d = G.BD[b.t]; const wi = V0.workers.indexOf(bi); card(d.n, d.d + (d.job ? (wi >= 0 ? '／担当：' + st().v[wi] : '／人手不足（家を建てて村人を増やそう）') : '')); return; }
    const res = ty === 'forest' ? 'w' : ty === 'rock' ? 's' : ty === 'ore' ? 'i' : null;
    if (res) {
      const a = amtNow(k); if (a <= 0) return toast(ty === 'forest' ? '苗木が育つのを待とう' : '掘りつくした。しばらく待とう');
      if (disp()[res] >= V0.cap) return floatText(k, '倉庫がいっぱい', 1);
      // 先に見た目だけ反映して、まとめてサーバーへ
      st().t[k] = [a - 1, a - 1 <= 0 ? Date.now() + G.REGROW_MS[ty] : 0]; st().r[res] += 1; refreshNode(k); bump(k); floatText(k, '+1' + G.RES[res]); ui(); queueGather(k); return;
    }
    if (G.fishable(st(), T, k)) { floatText(k, '釣り糸をたらした…'); queueGather(k); return; }
    return toast('ここには何もありません');
  }
  if (tool === 'place' && pick) {
    const d = G.BD[pick];
    if (bi >= 0) return toast('もう建物があります');
    if (!G.isLand(ty)) return toast('水の上には建てられません');
    if (ty !== 'grass' && amtNow(k) > 0) return toast(ty === 'forest' ? '木を全部切ってから建てよう' : '岩を割ってからにしよう');
    if (busy) return; busy = true;
    const kind = pick;
    flushGather().then(() => call('build', { t: kind, k })).then(() => { toast(d.n + 'を建てました'); if (!Object.entries(d.cost).every(([r, n]) => st().r[r] >= n)) { pick = null; setTool('hand'); } }).catch(() => { }).finally(() => busy = false);
    return;
  }
  if (tool === 'bull') {
    if (bi < 0) return toast('建物をタップしてください'); const d = G.BD[st().blds[bi].t];
    if (st().blds[bi].t === 'hut') return toast('はじまりの小屋は壊せません');
    dlg(d.n + 'を壊す？', '素材が半分だけ戻ります。', [['やめる'], ['壊す', () => { call('demolish', { k }).then(() => toast(d.n + 'を壊しました')).catch(() => { }); }]]);
  }
}

/* ---------- 対戦 ---------- */
let tab = 'foes';
function meBox() {
  $('me').innerHTML = `<div><small>兵</small><b>${st().army || 0}</b></div><div><small>防衛</small><b>${V0.def}</b></div><div><small>トロフィー</small><b>${V0.trophies}</b></div><div><small>隠れ家</small><b>${G.count(st(), 'hideout')}</b></div>`;
}
function openWar() { meBox(); $('wsheet').classList.add('on'); showTab(tab); }
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
async function showTab(t) {
  tab = t; document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === t));
  const box = $('wbody'); box.innerHTML = '<div class="empty">読み込み中…</div>';
  try {
    if (t === 'foes') {
      const { list } = await call('targets');
      if (!list.length) { box.innerHTML = '<div class="empty">まだ他の島がありません。友達にこのページを送って、島を作ってもらおう</div>'; return; }
      const army = st().army || 0, hide = G.count(st(), 'hideout');
      box.innerHTML = list.map(p => `<div class="foe"><h4>${esc(p.name)} ${p.revenge ? '<span class="tag rv">仕返し対象</span>' : ''}${p.shield > 0 ? `<span class="tag sh">保護中 ${fmtMin(p.shield)}</span>` : ''}${p.scouted ? '<span class="tag sc">偵察済み</span>' : ''}</h4>
        <p>トロフィー ${p.trophies}・戦力 ${p.power}</p>
        <div class="acts" data-id="${esc(p.id)}" data-name="${esc(p.name)}">
          <button data-a="scout" ${p.shield > 0 ? 'disabled' : ''}>偵察<br><small>食料5</small></button>
          <button data-a="spy" ${p.shield > 0 || !hide ? 'disabled' : ''}>スパイ<br><small>${hide ? '石10・食料10' : '隠れ家が必要'}</small></button>
          <button class="raid" data-a="raid" ${p.shield > 0 || !army ? 'disabled' : ''}>略奪<br><small>${army ? '兵' + army + '人で出撃' : '兵がいない'}</small></button>
        </div></div>`).join('');
    }
    if (t === 'hist') {
      const { list } = await call('history');
      const K = { spy: 'スパイ', raid: '略奪' };
      box.innerHTML = list.length ? list.map(h => {
        const when = new Date(h.created_at).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
        const txt = h.mine ? `「${esc(h.dn)}」に${K[h.kind]}：${h.ok ? '成功' : '失敗'}` : `「${esc(h.an)}」から${K[h.kind]}された：${h.ok ? 'やられた' : '撃退した'}`;
        return `<div class="hist">${txt}<small>${when}</small></div>`;
      }).join('') : '<div class="empty">まだ戦いの記録はありません</div>';
    }
    if (t === 'rank') {
      const { list } = await call('ranking');
      box.innerHTML = list.map((p, i) => `<div class="rank${p.id === V0.id ? ' mine' : ''}"><b>${i + 1}</b><span>${esc(p.name)}</span><span style="flex:none">トロフィー ${p.trophies}</span></div>`).join('') || '<div class="empty">まだ誰もいません</div>';
    }
  } catch (e) { box.innerHTML = '<div class="empty">読み込めませんでした</div>'; }
}
$('wbody').addEventListener('click', async e => {
  const b = e.target.closest('[data-a]'); if (!b || b.disabled || busy) return;
  const row = b.closest('.acts'), to = row.dataset.id, name = row.dataset.name, a = b.dataset.a;
  const go = async () => {
    busy = true;
    try {
      await flushGather();
      const j = await call(a, { to }); const o = j.out; meBox();
      if (a === 'scout') {
        const est = (st().army || 0) * 2, chance = est > o.def + 3 ? '勝てそう' : est >= o.def - 1 ? '五分五分' : '厳しい';
        dlg('偵察報告：' + name, `木${o.r.w}・石${o.r.s}・食料${o.r.f}・鉄${o.r.i}\n村人${o.villagers}人・兵${o.army}人・見張り台${o.towers}基\n防衛力 ${o.def}（こちらの攻撃力 ${est}〜${est + (st().army || 0)}）\n\n略奪の見込み：${chance}`, [['閉じる']]);
      }
      if (a === 'spy') {
        if (o.ok) dlg('スパイ成功！', (o.stole ? `${G.RES[o.stole[0]]}を${o.stole[1]}盗んできた。` : '忍び込んだけど何もなかった。') + (o.burnt ? `\nついでに${o.burnt}に火をつけてきた。` : ''), [['よし']]);
        else dlg('スパイ失敗…', o.traitor ? `${o.traitor}が捕まった。` + (o.joined ? `\nしかも向こうの島が気に入って、そのまま寝返った。` : '') : '捕まって追い返された。', [['くそっ']]);
      }
      if (a === 'raid') {
        if (o.ok) dlg('略奪成功！', (Object.keys(o.loot).length ? Object.entries(o.loot).map(([r, n]) => G.RES[r] + n).join('・') + 'を奪った。' : '奪えるものがなかった…') + (o.burnt ? `\n${o.burnt}を壊してきた。` : '') + `\n兵を${o.lost}人失った。（攻撃${o.pw} 対 防衛${o.dv}）\nトロフィー+10`, [['よし']]);
        else dlg('返り討ちにあった…', `兵を${o.lost}人失った。（攻撃${o.pw} 対 防衛${o.dv}）\n偵察してから攻めよう。`, [['くそっ']]);
      }
      showTab('foes');
    } catch (err) { } finally { busy = false; }
  };
  if (a === 'raid') dlg('「' + name + '」を略奪する？', `兵${st().army}人で出撃します。負けると兵の6割を失います。攻撃すると自分の保護は消えます。`, [['やめる'], ['出撃！', go]]);
  else if (a === 'spy') dlg('スパイを送る？', '成功すると素材を盗み、たまに建物を燃やします。失敗すると村人が捕まり、寝返ることも。攻撃すると自分の保護は消えます。', [['やめる'], ['送る', go]]);
  else go();
});
$('codeBtn').onclick = () => {
  const code = cred ? cred.id + '.' + cred.secret : '';
  dlg('引き継ぎコード', 'このコードを他の機種で入れると、同じ島で遊べます。人には絶対に見せないでください。', [['閉じる'], ['コピー', () => { navigator.clipboard?.writeText(code).then(() => toast('コピーしました')).catch(() => toast('長押しでコピーしてください')); return false; }]], `<input readonly value="${esc(code)}" onclick="this.select()">`);
};

/* ---------- はじめに ---------- */
function joinDlg() {
  const l = $('load'); if (l) l.style.display = 'none';
  dlg('まっさら島へようこそ', '何もない島に、小屋がひとつと村人が2人。素材を集めて街を育て、友達の島を略奪しよう。\n最初の2時間は攻撃されません。', [['引き継ぎコードで復元', () => { restoreDlg(); return false; }], ['島をつくる', () => {
    const name = $('nm').value.trim(); if (!name) { toast('島の名前を入れてね'); return false; }
    call('join', { name }).then(j => { $('dlg').classList.remove('on'); cred = { id: j.id, secret: j.secret }; try { localStorage.setItem(CRED, JSON.stringify(cred)); } catch (e) { } start(); setTimeout(() => dlg('島が生まれた！', '① 木や岩、水辺をタップして素材を集める\n② 家を建てて村人を増やす\n③ 木こり小屋や畑を建てると村人が勝手に働く\n④ 見張り台で守り、兵舎で兵を育てて「対戦」から攻めよう\n\n1本指で回転、2本指で拡大。留守の間も村人は働きます。', [['はじめる']]), 400); }).catch(() => { });
    return false;
  }]], '<input id="nm" maxlength="12" placeholder="島の名前（12文字まで）">');
}
function restoreDlg() {
  dlg('島を復元する', '前の機種の「対戦」画面にある引き継ぎコードを貼り付けてください。', [['もどる', () => { joinDlg(); return false; }], ['復元', () => {
    const v = $('rc').value.trim(), i = v.indexOf('.'); if (i < 0) { toast('コードの形が違います'); return false; }
    cred = { id: v.slice(0, i), secret: v.slice(i + 1) };
    call('state').then(() => { $('dlg').classList.remove('on'); try { localStorage.setItem(CRED, JSON.stringify(cred)); } catch (e) { } start(); toast('おかえりなさい！'); }).catch(() => { cred = null; });
    return false;
  }]], '<input id="rc" placeholder="引き継ぎコード">');
}
let started = false;
function start() {
  if (started) return; started = true; $('load')?.remove(); requestAnimationFrame(loop);
  setInterval(() => { if (!document.hidden && !busy && !gq.length) call('state').catch(() => { }); }, 15000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) call('state').catch(() => { }); });
}

/* ---------- ループ ---------- */
function size() { R3.setSize(innerWidth, innerHeight, false); cam.aspect = innerWidth / innerHeight; cam.fov = innerWidth < 600 ? 55 : 42; cam.updateProjectionMatrix(); }
addEventListener('resize', size); size();
let last = performance.now(), acc = 0;
function loop(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt;
  if (acc > 1) { acc = 0; ui(); for (let k = 0; k < N * N; k++) refreshNode(k); }
  peopleUpdate(dt); ctr.update(); R3.render(scene, cam); requestAnimationFrame(loop);
}
if (cred) call('state').then(start).catch(e => { if (/ログイン|見つかりません/.test(e.message)) { cred = null; $('load').textContent = ''; joinDlg(); } else $('load').textContent = 'サーバーにつながりませんでした。再読み込みしてください'; });
else { $('load').textContent = ''; joinDlg(); }
