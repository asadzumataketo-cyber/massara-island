// 模型の確認（ブラウザで動かす）。使い方：node tools/models-check.mjs
// models.js は three を CDN の通常スクリプトから使うので、Node の npm test では読み込まず、Playwright で確かめる。
// CDN に届かない時だけ、環境変数 THREE_LOCAL に three.min.js（r128）の場所を入れると、それを代わりに渡す（テストの中だけ）。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.superpowers/sdd/2026-12-04-battle-foundation');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp' };

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/tools/models-preview.html`;

const browser = await chromium.launch();
const fails = [];
const ok = (cond, msg) => { if (!cond) fails.push(msg); console.log((cond ? '合格 ' : '不合格 ') + msg); };

async function open(q) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 820 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  if (process.env.THREE_LOCAL) await page.route('**/three.min.js', r => r.fulfill({ path: process.env.THREE_LOCAL, contentType: 'text/javascript' }));
  await page.goto(base + q);
  await page.waitForFunction(() => window.__frames > 3, null, { timeout: 30000 }).catch(() => {});
  return { page, errs };
}

try {
  // 1) 横一列：形の決まりごと
  const { page, errs } = await open('?mode=row&still');
  ok(errs.length === 0, 'ページにエラーがない ' + errs.join(' / '));
  const r = await page.evaluate(() => {
    const M = window.M; if (!M) return null;
    const out = {};
    const keys = { mars: () => M.unitModel('mars'), diana: () => M.unitModel('diana'), inf: () => M.unitModel('inf'), jupiter: () => M.unitModel('jupiter'), neptune: () => M.unitModel('neptune'), hayabusa: () => M.unitModel('hayabusa'), murus: () => M.wallModel(), scorpio: () => M.extraModel('scorpio'), aquila: () => M.extraModel('aquila'), testudo: () => M.extraModel('testudo'), tower: () => M.extraModel('tower') };
    for (const [k, f] of Object.entries(keys)) {
      const g = f(); const b = new THREE.Box3().setFromObject(g); const s = b.getSize(new THREE.Vector3());
      let meshes = 0, shadow = true, standard = true;
      g.traverse(o => { if (o.isMesh) { meshes++; if (!o.castShadow && !o.material.transparent) shadow = false; if (!o.material.isMeshStandardMaterial) standard = false; } });
      out[k] = { group: g.isGroup === true, parts: g.userData.parts, fly: g.userData.fly || 0, minY: b.min.y, h: s.y, w: s.x, d: s.z, meshes, shadow, standard, flat: (() => { let f = false; g.traverse(o => { if (o.isMesh && o.material.flatShading) f = true; }); return f; })() };
    }
    const sh = ['box', 'cone', 'cyl', 'L'].every(n => typeof M[n] === 'function');
    const lamb = M.L('#ff0000').isMeshLambertMaterial === true;
    const rr = new THREE.WebGLRenderer(); const sc = new THREE.Scene(); M.setupLook(rr, sc);
    const lights = { dir: sc.children.some(o => o.isDirectionalLight && o.castShadow), hemi: sc.children.some(o => o.isHemisphereLight) };
    return { out, sh, lamb, look: { tone: rr.toneMapping === THREE.ACESFilmicToneMapping, enc: rr.outputEncoding === THREE.sRGBEncoding, shadow: rr.shadowMap.enabled && rr.shadowMap.type === THREE.PCFSoftShadowMap, ...lights } };
  });
  ok(r !== null, 'models.js を読み込めた');
  if (r) {
    ok(r.sh && r.lamb, 'box・cone・cyl・L を export し、L は Lambert のまま');
    ok(Object.values(r.look).every(Boolean), 'setupLook：ACES・sRGB・PCFSoft の影・影ありの太陽・空と地面の光 ' + JSON.stringify(r.look));
    for (const [k, v] of Object.entries(r.out)) {
      ok(v.group, `${k}：Group を返す`);
      ok(v.parts >= 8 && v.parts <= 60, `${k}：部品数 ${v.parts}（作り込み型として8以上・60以下）`);
      ok(Math.abs(v.minY) < 0.02, `${k}：足元が原点（最下点 ${v.minY.toFixed(3)}）`);
      ok(v.h <= 1.15 && v.w <= 1.15 && v.d <= 1.15, `${k}：1タイル程度に収まる（幅${v.w.toFixed(2)} 高${v.h.toFixed(2)} 奥${v.d.toFixed(2)}）`);
      ok(v.shadow, `${k}：Mesh は影を落とす`);
      ok(v.standard && !v.flat, `${k}：MeshStandardMaterial、flatShading なし`);
      ok(v.meshes <= 3, `${k}：材質ごとにまとめて Mesh ${v.meshes} 個`);
      ok((v.fly === 1) === (k === 'hayabusa' || k === 'aquila'), `${k}：空の兵だけ userData.fly = 1（${v.fly}）`);
    }
    const hs = Object.values(r.out).map(v => v.h); const ws = Object.values(r.out).map(v => v.w);
    ok(new Set(Object.values(r.out).map(v => `${v.w.toFixed(2)}x${v.h.toFixed(2)}x${v.d.toFixed(2)}`)).size === 11, '11種とも外形の大きさが違う（シルエットで見分けやすい）' + hs.length + ws.length);
  }
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, 'task-6-models.png') });
  await page.close();

  // 2) 60体＋設備40：描画回数
  const a = await open('?mode=army&still');
  ok(a.errs.length === 0, '大量表示のページにエラーがない ' + a.errs.join(' / '));
  const calls = await a.page.evaluate(() => window.__calls);
  ok(typeof calls === 'number' && calls < 300, `60体＋設備40 の描画回数 ${calls}（300 未満）`);
  await a.page.screenshot({ path: path.join(OUT, 'task-6-army.png') });
  console.log('描画回数=' + calls);
} finally {
  await browser.close(); server.close();
}
console.log(fails.length ? `不合格 ${fails.length} 件` : '全部合格');
process.exit(fails.length ? 1 : 0);
