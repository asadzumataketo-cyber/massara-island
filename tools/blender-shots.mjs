// Blender 製の glb（建物15種・岸の部品から組み立てた島）と、今のコード製の模型を、同じ画面（390×844）で撮って並べ、動きも確かめる。
// 本番のサーバーにはつながない（tools/fake-island.mjs）。使い方：node tools/blender-shots.mjs <出力フォルダ>
//   「今」：GLTFLoader の読み込みを止める（assets3d.js が null を返し、今の模型に戻る道も同時に確かめる）
//   「glb」：そのまま（glb を読む）。地形が組み立てた物の時に、建物の置き場所のタップが効くことも確かめる
//   「遅い」：glb の返事を止めておき、建設メニューの絵ができてから流して、先に開いた建設メニューの絵が、glb が届いた後に新しい模型へ描き直されることを確かめる
// 出力：compare-lineup.png（全15種）・compare-home.png・compare-coast.png・compare-battle.png と元の画像。結果は標準出力。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { api, me, setFoe } from './fake-island.mjs';
import { N, C0, BD, genIsland, isOpen, HOME } from '../rules.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || path.join(ROOT, '.blender-shots');
fs.mkdirSync(outDir, { recursive: true });
setFoe('みかん畑');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?view=3d`; // 3D のホームを確かめる道具（標準は固定の絵）
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const fails = [], shot = n => path.join(outDir, n);
const ok = (c, m) => { console.log((c ? '合格 ' : '不合格 ') + m); if (!c) fails.push(m); };

// 置き場所のタップに使う、自分の島の空いた草のマス（霧の中・建物も資源も無い・家の近く）
const myT = genIsland(me.st.seed), used = new Set(me.st.blds.map(b => b.k));
const dH = k => Math.hypot(k % N - HOME % N, (k / N | 0) - (HOME / N | 0));
const empty = [...Array(N * N).keys()].filter(k => myT[k] === 'grass' && isOpen(me.st, k) && !used.has(k) && dH(k) > 1.5).sort((a, b) => dH(a) - dH(b))[0];

const held = [];
const release = () => { held.splice(0).forEach(r => r.continue()); };
async function open(mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/functions/v1/island', r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.route('**/game.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + ';window.__r = R3;' }); });
  if (mode === 'code') await page.route('**/GLTFLoader.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* 止めた */' }));
  if (mode === 'late') await page.route('**/assets/models/*.glb', r => { held.push(r); }); // 流すまで止めておく（release）
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); });
  await page.goto(base);
  await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
  return { ctx, page, errs };
}
const state = page => page.evaluate(async () => {
  const g = await import('/game.js'), tile = g.scene.children.find(o => o.isInstancedMesh && o.count > 600);
  let shared = 0; g.scene.traverse(o => { if (o.userData && o.userData.shared && o.geometry && o.geometry.attributes.color) shared++; });
  return { loader: !!THREE.GLTFLoader, tileVisible: tile.visible, glbBlds: shared, calls: window.__r.info.render.calls, tris: window.__r.info.render.triangles };
});
const screenAt = (page, k) => page.evaluate(async ([x, z]) => { const g = await import('/game.js'); const v = new THREE.Vector3(x, 0, z).project(g.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, [k % N - C0, (k / N | 0) - C0]);

async function run(mode) {
  const { ctx, page, errs } = await open(mode);
  await page.waitForTimeout(3500);
  const info = await state(page);
  console.log(`[${mode}]`, JSON.stringify(info));
  const glb = mode === 'glb';
  ok(info.loader === glb && info.tileVisible === !glb && (glb ? info.glbBlds === me.st.blds.length : info.glbBlds === 0), `${mode}：${glb ? '建物すべてと地形が glb に置き換わる' : '今の模型と格子に戻る'}（glb の建物 ${info.glbBlds}/${me.st.blds.length}）`);
  await page.screenshot({ path: shot(`${mode}-home.png`) });
  if (glb) { // 地形が組み立てた物の時に、置き場所のタップが効くか（Board 04：置く場所をタップ → 「置く」が押せる）
    await page.click('[data-go="build"]'); await page.waitForTimeout(600);
    await page.click('[data-act="pick"][data-v="farm"]'); await page.waitForTimeout(600);
    const p = await screenAt(page, empty);
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(600);
    const go = await page.evaluate(() => { const b = document.getElementById('pbGo'); return b && !b.disabled; });
    ok(go, `地形 glb の時、空いた草のマス ${empty} のタップで置き場所が決まり「置く」が押せる`);
    await page.screenshot({ path: shot('glb-place.png') });
    await page.click('#pbNo'); await page.waitForTimeout(400);
  }
  // 岸が見える低い角度（この島「北の砦」は右（+x）側に崖が続く）
  await page.evaluate(async () => { const g = await import('/game.js'); g.ctr.target.set(8, -.3, 1); g.cam.position.set(16, 4, 8); g.ctr.update(); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot(`${mode}-coast.png`) });
  if (glb) await lineup(page);
  // 戦闘（偵察の画面）
  await page.evaluate(async () => { const g = await import('/game.js'), v = await import('/battle-view.js'); window.__bv = v; window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to: 'b07b07b0-0000-4000-8000-000000000002', name: '撮影' }); });
  await page.waitForFunction(() => window.__bv.openBattle.last, null, { timeout: 20000 });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: shot(`${mode}-battle.png`) });
  ok(!errs.length, `${mode}：画面のエラー0件 ${errs.join(' | ')}`);
  await ctx.close();
}

// 全15種：左に今の模型、右に glb（200px の絵を作って並べる）
async function lineup(page) {
  const cells = await page.evaluate(async types => {
    const M = await import('/models.js'), A = await import('/assets3d.js');
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(200, 200, false); r.setPixelRatio(1);
    const sc = new THREE.Scene(); M.setupLook(r, sc).sun.position.set(-4, 10, 7);
    const c = new THREE.PerspectiveCamera(30, 1, .1, 50); c.position.set(2.4, 2.4, 2.9); c.lookAt(0, .4, 0);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.06, .16, 1.06), M.L('#9bd06e')); base.position.y = -.08; sc.add(base);
    const old = t => { // game.js の bModel の、glb が無い時の道と同じ
      if (t === 'wall') { const m = M.wallModel(); m.scale.setScalar(.95); return m; }
      const g = M.bldModel({ t, k: 0 });
      if (g.children.length <= 1) { const BX = (w, h, d, col, y) => { const x = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.L(col)); x.position.y = y + h / 2; g.add(x); }; BX(.6, .4, .6, '#a9a398', 0); BX(.42, .25, .42, '#c9a75c', .4); BX(.12, .3, .12, '#f0d98c', .65); }
      const m = M.bake(g); m.rotation.set(0, 0, 0); return m;
    };
    const pic = m => { m.position.set(0, 0, 0); sc.add(m); r.render(sc, c); const u = r.domElement.toDataURL('image/png'); sc.remove(m); return u; };
    const out = types.map(t => ({ t, a: pic(old(t)), b: pic(A.glbBuilding(t)) }));
    r.dispose(); return out;
  }, Object.keys(BD));
  const p2 = await browser.newPage({ viewport: { width: 1300, height: 800 }, deviceScaleFactor: 1 });
  await p2.setContent(`<body style="margin:0;background:#1f2d52;color:#f1e6cf;font:14px sans-serif"><div style="padding:8px 12px;font-size:16px">建物15種（各マスの左＝今のコード製、右＝Blender の glb）</div>
    <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:6px">${cells.map(x => `<div style="background:#2c4277;border:1px solid #d9b76b;border-radius:8px;padding:4px;text-align:center">
    <img src="${x.a}" width="120"><img src="${x.b}" width="120"><div>${BD[x.t].n}（${x.t}）</div></div>`).join('')}</div></body>`);
  await p2.screenshot({ path: shot('compare-lineup.png'), fullPage: true }); await p2.close();
}

// 遅れて届く glb：建設メニューの絵が描き直されるか
async function late() {
  const { ctx, page, errs } = await open('late');
  await page.waitForTimeout(800);
  await page.click('[data-go="build"]');
  await page.waitForFunction(() => { const i = document.querySelector('[data-thumb="house"]'); return i && i.src.startsWith('data:image/png') && i.src.length > 3000; }, null, { timeout: 15000 });
  const before = await page.evaluate(() => document.querySelector('[data-thumb="house"]').src);
  const glbAt = await page.evaluate(async () => { const A = await import('/assets3d.js'); return !!A.glbBuilding('house'); });
  release();
  await page.waitForFunction(b => document.querySelector('[data-thumb="house"]').src !== b, before, { timeout: 20000 }).catch(() => {});
  const after = await page.evaluate(() => document.querySelector('[data-thumb="house"]').src);
  ok(!glbAt && after !== before, `建設メニューを先に開いた後に glb が届くと、絵が新しい模型に描き直される（開いた時は glb ${glbAt ? 'あり' : 'まだ'}）`);
  await page.screenshot({ path: shot('late-build-menu.png') });
  ok(!errs.length, `late：画面のエラー0件 ${errs.join(' | ')}`);
  await ctx.close();
}

async function pair(l, r, out, title) {
  const page = await browser.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 1 });
  const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await page.setContent(`<body style="margin:0;background:#1f2d52;color:#f1e6cf;font:16px sans-serif">
    <div style="padding:6px 10px">${title}</div><div style="display:flex;gap:10px;padding:0 5px">
    <figure style="margin:0"><img src="${img(l)}" width="390"><figcaption>今（コード製の模型・格子）</figcaption></figure>
    <figure style="margin:0"><img src="${img(r)}" width="390"><figcaption>Blender の glb</figcaption></figure></div></body>`);
  await page.screenshot({ path: out, fullPage: true }); await page.close();
}

await run('code'); await run('glb'); await late();
for (const [n, t] of [['home', '島全体（390×844）'], ['coast', '岸の低い角度（390×844）'], ['battle', '戦闘・偵察（攻め先「みかん畑」、390×844）']]) await pair(shot(`code-${n}.png`), shot(`glb-${n}.png`), shot(`compare-${n}.png`), t);
await browser.close(); server.close();
console.log(fails.length ? '不合格 ' + fails.length + '件' : 'すべて合格');
process.exit(fails.length ? 1 : 0);
