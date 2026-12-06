// 質感タイルの「前/後」比較用の撮影。ホーム・岸・戦闘を 390×844 で撮る。本番のサーバーにはつながない（tools/fake-island.mjs）。
// 使い方：node tools/tex-shots.mjs <出力フォルダ> <名前（before / after）> [notex]   → <出力フォルダ>/<名前>-home.png / -coast.png / -battle.png
//   notex：質感タイルの読み込みを失敗させ、今の色に戻る道（.catch）を確かめる
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { api, me, setFoe } from './fake-island.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = process.argv[2] || path.join(ROOT, '.tex-shots'), name = process.argv[3] || 'after';
fs.mkdirSync(outDir, { recursive: true });
setFoe('みかん畑');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?view=3d`; // 3D のホームを確かめる道具（標準は固定の絵）
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage(), errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text()); });
await page.route('**/functions/v1/island', r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
if (process.argv[4] === 'notex') await page.route('**/assets/tex/*', r => r.abort());
await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); });
await page.goto(base);
await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
await page.waitForTimeout(4500);
const shot = n => path.join(outDir, `${name}-${n}.png`);
await page.screenshot({ path: shot('home') });
await page.evaluate(async () => { const g = await import('/game.js'); g.ctr.target.set(8, -.3, 1); g.cam.position.set(16, 4, 8); g.ctr.update(); });
await page.waitForTimeout(1500);
await page.screenshot({ path: shot('coast') });
await page.evaluate(async () => { const g = await import('/game.js'), v = await import('/battle-view.js'); window.__bv = v; v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to: 'b07b07b0-0000-4000-8000-000000000002', name: '撮影' }); });
await page.waitForFunction(() => window.__bv.openBattle.last, null, { timeout: 20000 });
await page.waitForTimeout(3000);
await page.screenshot({ path: shot('battle') });
console.log(name, 'エラー/警告', errs.length ? errs.join(' | ') : 'なし');
await browser.close(); server.close();
