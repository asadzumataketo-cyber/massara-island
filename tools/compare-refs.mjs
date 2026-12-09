// 2つの版（git の参照）のホーム画面を撮り、左右に並べた比較画像を作る（AI を使わず毎回同じ撮り方）。
// 使い方：node tools/compare-refs.mjs <前の参照> <後の参照> <出力フォルダ> [前のクエリ] [後のクエリ]
//   例：node tools/compare-refs.mjs e8c784c HEAD /tmp/cmp "?view=3d" ""
//   出力：before.png after.png compare.png（390×844、倍率2。偽のサーバー tools/fake-island.mjs を使い、本番にはつながない）
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { api as apiHere } from './fake-island.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [refA, refB, outArg, qA = '', qB = ''] = process.argv.slice(2);
if (!refA || !refB || !outArg) { console.error('使い方: node tools/compare-refs.mjs <前> <後> <出力フォルダ> [前のクエリ] [後のクエリ]'); process.exit(2); }
const out = path.resolve(outArg); fs.mkdirSync(out, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { encoding: 'utf8' }).trim();
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function shoot(ref, query, file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmp-'));
  git('worktree', 'add', '-q', '--detach', dir, ref);
  // 偽のサーバーはその版のもの（その版の島の形・ボット島の置き方で撮る）。無い版は今のものを使う
  const fake = path.join(dir, 'tools/fake-island.mjs'), api = fs.existsSync(fake) ? (await import(pathToFileURL(fake).href + '?' + ref)).api : apiHere;
  const server = http.createServer((req, res) => {
    const p = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(dir) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/functions/v1/island', async r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(1)); });
  await page.goto(`http://127.0.0.1:${server.address().port}/index.html${query}`);
  await page.waitForFunction(() => document.getElementById('boot')?.hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg')?.classList.remove('on'));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(out, file) });
  await ctx.close(); server.close(); git('worktree', 'remove', '--force', dir);
  return errs;
}
const eA = await shoot(refA, qA, 'before.png'), eB = await shoot(refB, qB, 'after.png');
// 左右に並べて、見出しを付ける
const ctx = await browser.newContext({ viewport: { width: 800, height: 900 } }), pg = await ctx.newPage();
const img = f => 'data:image/png;base64,' + fs.readFileSync(path.join(out, f)).toString('base64');
await pg.setContent(`<body style="margin:0;background:#1c2540;color:#fff;font:14px sans-serif;display:flex;gap:10px;padding:5px"><div><img src="${img('before.png')}" width=390 height=844><div>前：${refA} ${qA}</div></div><div><img src="${img('after.png')}" width=390 height=844><div>後：${refB} ${qB}</div></div></body>`);
await pg.screenshot({ path: path.join(out, 'compare.png') });
await browser.close();
console.log(`出力：${out}/compare.png（前のエラー ${eA.length} 件、後のエラー ${eB.length} 件）`);
if (eA.length || eB.length) console.log([...eA, ...eB].slice(0, 5).join('\n'));
