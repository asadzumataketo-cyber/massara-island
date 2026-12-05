// Blender 製の glb（兵舎・島の地形）と、今のコード製の模型を、同じ画面（390×844）で撮って並べる。本番のサーバーにはつながない（tools/fake-island.mjs）。
// 使い方：node tools/blender-shots.mjs <出力フォルダ>
//   「今」：GLTFLoader の読み込みを止める（assets3d.js が null を返し、今の模型に戻る道も同時に確かめる）
//   「glb」：そのまま（glb を読む）
// 出力：compare-home.png（島全体）・compare-barracks.png（兵舎の寄り）・compare-coast.png（岸）と、それぞれの元画像。画面のエラーと描画回数を標準出力に書く。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { api, me } from './fake-island.mjs';
import { N, C0 } from '../rules.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || path.join(ROOT, '.blender-shots');
fs.mkdirSync(outDir, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bk = me.st.blds.find(b => b.t === 'barracks').k, bx = bk % N - C0, bz = (bk / N | 0) - C0;
const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const ry = (hash(bk) * 4 | 0) * Math.PI / 2, fx = Math.sin(ry), fz = Math.cos(ry); // 兵舎の正面の向き（game.js と同じ回し方）
const fails = [];

async function run(mode) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/functions/v1/island', r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.route('**/game.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + ';window.__r = R3;' }); });
  if (mode === 'code') await page.route('**/GLTFLoader.js', r => r.fulfill({ status: 200, contentType: 'text/javascript', body: '/* 止めた */' }));
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); });
  await page.goto(base);
  await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
  await page.waitForTimeout(3000);
  const info = await page.evaluate(async () => {
    const g = await import('/game.js'), tile = g.scene.children.find(o => o.isInstancedMesh && o.count > 600);
    let shared = 0; g.scene.traverse(o => { if (o.userData && o.userData.shared && o.geometry && o.geometry.attributes.color) shared++; });
    return { loader: !!THREE.GLTFLoader, tileVisible: tile.visible, glbBlds: shared, calls: window.__r.info.render.calls, tris: window.__r.info.render.triangles };
  });
  console.log(`[${mode}]`, JSON.stringify(info), 'エラー', errs.length ? errs.join(' | ') : 'なし');
  if (errs.length) fails.push(`${mode}: 画面のエラー`);
  const expect = mode === 'glb' ? { loader: true, tileVisible: false, glb: 1 } : { loader: false, tileVisible: true, glb: 0 };
  if (info.loader !== expect.loader || info.tileVisible !== expect.tileVisible || info.glbBlds !== expect.glb) fails.push(`${mode}: 置き換えの状態が想定と違う ${JSON.stringify(info)}`);
  const home = path.join(outDir, `${mode}-home.png`);
  await page.screenshot({ path: home });
  // 兵舎に寄る
  await page.evaluate(async ([x, z, fx, fz]) => { const g = await import('/game.js'); g.ctr.minDistance = 1; g.ctr.target.set(x, .4, z); g.cam.position.set(x + fx * 1.7 + fz * .9, 1.5, z + fz * 1.7 - fx * .9); g.ctr.update(); }, [bx, bz, fx, fz]);
  await page.waitForTimeout(1200);
  const close = path.join(outDir, `${mode}-barracks.png`);
  await page.screenshot({ path: close });
  // 岸が見える低い角度（崖と砂浜）
  await page.evaluate(async () => { const g = await import('/game.js'); g.ctr.target.set(2, 0, 2); g.cam.position.set(15, 5, 13); g.ctr.update(); });
  await page.waitForTimeout(1200);
  const coast = path.join(outDir, `${mode}-coast.png`);
  await page.screenshot({ path: coast });
  await ctx.close();
  return { home, close, coast };
}

const a = await run('code'), b = await run('glb');
// 2枚を左右に並べた比較画像（左＝今のコード製、右＝Blender の glb）
async function pair(l, r, out, title) {
  const page = await browser.newPage({ viewport: { width: 800, height: 900 }, deviceScaleFactor: 1 });
  const img = f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
  await page.setContent(`<body style="margin:0;background:#1f2d52;color:#f1e6cf;font:16px sans-serif">
    <div style="padding:6px 10px">${title}</div><div style="display:flex;gap:10px;padding:0 5px">
    <figure style="margin:0"><img src="${img(l)}" width="390"><figcaption>今（コード製の模型・格子）</figcaption></figure>
    <figure style="margin:0"><img src="${img(r)}" width="390"><figcaption>Blender の glb</figcaption></figure></div></body>`);
  await page.screenshot({ path: out, fullPage: true }); await page.close();
}
await pair(a.home, b.home, path.join(outDir, 'compare-home.png'), '島全体（390×844）');
await pair(a.close, b.close, path.join(outDir, 'compare-barracks.png'), '兵舎の寄り（390×844）');
await pair(a.coast, b.coast, path.join(outDir, 'compare-coast.png'), '岸の低い角度（390×844）');
await browser.close(); server.close();
console.log(fails.length ? '不合格 ' + fails.join(' / ') : '合格 両方ともエラーなし・glb ありは置き換わり、止めた時は今の模型に戻った');
process.exit(fails.length ? 1 : 0);
