// 見た目の確認用の撮影（本番のサーバーにはつながない）。
// API（Supabase の island）への通信をブラウザの中で横取りし、rules.js・battle.js とボット島の生成器で作った返事を返す。
// 使い方：node tools/gfx-shots.mjs <出力フォルダ> [接頭辞]
//   390×844（縦）と 844×390（横）でホーム・建物のカード・建設の画面・戦闘（偵察・戦闘中・結果）を撮り、
//   画面のエラー・描画回数・おおよその fps・押す所の大きさを標準出力に書く。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [outDir = path.join(ROOT, '.gfx-shots'), prefix = 'shot'] = process.argv.slice(2);
fs.mkdirSync(outDir, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?view=3d`; // 3D のホームを確かめる道具（標準は固定の絵）

/* ---------- 偽のサーバー（tools/fake-island.mjs） ---------- */
import { api, me, setWin } from './fake-island.mjs';
/* ---------- ブラウザ ---------- */
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = [];
const log = (...a) => { const s = a.join(' '); console.log(s); report.push(s); };

async function run(name, viewport, win, reduced) {
  setWin(!!win);
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/functions/v1/island', async r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.route('**/game.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + ';window.__r = R3;' }); });
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); });
  await page.goto(base);
  await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
  await page.waitForTimeout(2500);
  const shot = n => page.screenshot({ path: path.join(outDir, `${prefix}-${name}-${n}.png`) });
  const fps = () => page.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(Math.round(n / ((performance.now() - t0) / 1000))); }; requestAnimationFrame(f); }));
  const calls = () => page.evaluate(() => window.__r.info.render.calls);
  await shot('home');
  log(`[${name}] 雲が1.5秒で動いた距離`, await page.evaluate(async () => { const g = await import('/game.js'); const c = g.scene.children.find(o => o.isGroup && o.userData.update && o.children.length === 4).children[0], p = c.position.clone(); await new Promise(r => setTimeout(r, 1500)); return c.position.distanceTo(p).toFixed(3); }));
  // 素材がまとまって増えた時の光（木+30・アウルム+50）
  me.st.r.w += 30; me.st.c += 50;
  await page.evaluate(async () => { const g = await import('/game.js'); await g.call('state', {}, true); });
  log(`[${name}] 素材が増えた欄が光る`, await page.evaluate(() => ['hrw', 'hrs'].map(id => id + ':' + document.getElementById(id).classList.contains('gain')).join(' ') + ' coin:' + document.getElementById('hC').parentNode.classList.contains('gain')));
  await shot('gain');
  log(`[${name}] ホーム 描画回数`, await calls(), 'fps(参考・ソフト描画)', await fps());

  // 建物のカード：小屋（島の真ん中）をタップ
  const hx = await page.evaluate(async () => { const g = await import('/game.js'); const v = new THREE.Vector3(0, .3, 0).project(g.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; });
  await page.touchscreen.tap(hx.x, hx.y); await page.waitForTimeout(600);
  await shot('card');
  await page.evaluate(() => document.getElementById('card').hidden = true);

  // 建設の画面
  await page.click('[data-go="build"]'); await page.waitForTimeout(900);
  await shot('build');
  await page.evaluate(() => document.getElementById('scrBack').click()); await page.waitForTimeout(500);

  // 戦闘
  await page.evaluate(async () => {
    const g = await import('/game.js'), v = await import('/battle-view.js');
    window.__bv = v; window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to: 'b07b07b0-0000-4000-8000-000000000002', name: '上位の島' });
  });
  await page.waitForFunction(() => window.__bv.openBattle.last, null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  await shot('scout');
  log(`[${name}] 偵察 描画回数`, await calls());
  // 兵を置く（画面の操作と同じ put を通す）
  await page.evaluate(async () => {
    const { put, deployTiles } = await import('/battle-flow.js'), f = window.__bv.openBattle.last.flow;
    for (const u of ['mars', 'mars', 'mars', 'inf', 'inf', 'diana', 'diana', 'mars', 'mars']) { const ks = deployTiles(f.b, u); put(f, u, ks[(ks.length / 2 | 0) + (Math.random() * 3 | 0)]); }
  });
  await page.waitForTimeout(6000);
  await shot('fight');
  log(`[${name}] 戦闘中 描画回数`, await calls(), 'fps(参考・ソフト描画)', await fps());
  await page.waitForTimeout(5000);
  await shot('fight2');
  // 演出の見本：画面の真ん中に近い建物を、撮影の時だけ傷つけて（燃える）1棟は壊す（崩れる）。戦闘の結果には使わない
  await page.evaluate(async () => {
    const g = await import('/game.js'), b = window.__bv.openBattle.last.flow.b, N = 26, C0 = 12.5;
    const near = b.blds.map((o, i) => { const v = new THREE.Vector3(o.k % N - C0, 0, (o.k / N | 0) - C0).project(g.cam); return { i, d: Math.hypot(v.x, v.y + .1) }; }).sort((a, c) => a.d - c.d);
    near.slice(0, 4).forEach(({ i }, j) => { const o = b.blds[i]; o.hp = j === 0 ? 0 : Math.max(1, Math.round(o.max * (.1 + j * .1))); });
  });
  await page.waitForTimeout(450);
  await shot('fx-collapse');
  await page.waitForTimeout(1500);
  await shot('fx-burn');
  // 撤退で結果へ
  await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
  await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 });
  await page.waitForTimeout(1200);
  await shot('result');
  if (reduced) log(`[${name}] 動きを減らす設定：結果の行のアニメーション`, await page.evaluate(() => getComputedStyle(document.querySelector('.res-list .kv')).animationName), '島の揺れ', await page.evaluate(async () => { const g = await import('/game.js'); const w = g.scene.children.find(o => o.isGroup && o.children.some(c => c.layers.mask === 2)); return w ? w.position.toArray().join(',') : 'なし'; }));
  const small = await page.evaluate(() => [...document.querySelectorAll('button')].filter(b => b.offsetParent && getComputedStyle(b).visibility !== 'hidden').map(b => { const r = b.getBoundingClientRect(); return { id: b.id || b.dataset.u || b.dataset.go || b.textContent.trim().slice(0, 8), w: r.width, h: r.height }; }).filter(s => s.w < 44 || s.h < 44));
  log(`[${name}] 44px 未満のボタン`, JSON.stringify(small));
  await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(1200);
  await shot('back');
  log(`[${name}] 画面のエラー`, errs.length, errs.slice(0, 5).join(' / '));
  await ctx.close();
  return errs.length;
}

let errTotal = 0;
errTotal += await run('390x844', { width: 390, height: 844 });
errTotal += await run('844x390', { width: 844, height: 390 }, true);
errTotal += await run('390x844-reduced', { width: 390, height: 844 }, true, true); // 動きを減らす設定
await browser.close(); server.close();
fs.writeFileSync(path.join(outDir, `${prefix}-log.txt`), report.join('\n') + '\n');
process.exit(errTotal ? 1 : 0);
