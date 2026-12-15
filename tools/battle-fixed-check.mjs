// 絵の島の上の戦闘（battle-fixed.js）の確認と撮影（ブラウザで動かす）。
// 使い方：node tools/offline.mjs battle-fixed-check.mjs <quit|layout>    （本番につながない。偽のサーバーは tools/fake-island.mjs）
//   SHOTS=<出力フォルダ> で撮影先を変える（既定は .fixed-shots/battle）。
//   quit：390×844 で、偵察・配置・戦闘中・結果の4場面を撮り、タップ・撤退・結果の再現を確かめる。layout：横長 844×390 と 360×740 の収まりを確かめる。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(process.env.SHOTS || path.join(ROOT, '.fixed-shots/battle'));
fs.mkdirSync(OUT, { recursive: true });
const [mode = 'quit', credFile, to] = process.argv.slice(2);
const cred = JSON.parse(fs.readFileSync(credFile, 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`; // 標準（絵の島のホーム）
const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '合格 ' : '不合格 ') + m); };
const LAUNCH = { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };
const browser = { close: async () => { } }; // 場面ごとにブラウザを起動し直す（WebGL の画面が溜まると、ソフトウェア描画の環境では読み込みが止まるため）

async function open(viewport, extra = async () => { }) {
  const br = await chromium.launch(LAUNCH), ctx = await br.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  ctx.close = (close => async () => { await close(); await br.close(); })(ctx.close.bind(ctx));
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.addInitScript(c => { localStorage.setItem('massara-cred-v1', JSON.stringify(c)); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); }, { id: cred.id, secret: cred.secret });
  await extra(page);
  await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
  // GPU の無い（ソフトウェア描画の）確認環境では、隠れている3Dの画面（#c）の合成の読み出しで1コマ0.4秒かかり、戦闘の時間だけが進んで確認にならない。端末では起きないので、この確認では #c を隠す
  await page.addStyleTag({ content: '#c{visibility:hidden}' });
  await page.waitForTimeout(1500);
  return { ctx, page, errs, shot: n => page.screenshot({ path: path.join(OUT, n + '.png') }) };
}
async function start(page, fixed = true) {
  await page.evaluate(async ({ to, fixed }) => {
    const g = await import('/game.js'), v = await import('/battle-view.js');
    window.__bv = v; window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to, name: '画面テスト2', fixed });
  }, { to, fixed });
  await page.waitForFunction(() => window.__bv.openBattle.last && window.__bv.openBattle.last.stage !== undefined || document.getElementById('bt').hidden, null, { timeout: 20000 });
  await page.waitForTimeout(800);
}
const flow = page => page.evaluate(() => { const f = window.__bv.openBattle.last.flow, b = f.b; return { phase: f.phase, tick: b.tick, start: b.start, left: b.left, cmds: f.cmds.length, hp: b.blds.map(o => o.hp), units: b.units.filter(u => u.side === 'atk').length, defs: b.units.filter(u => u.side === 'def').length }; });
const topId = page => page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight * .45); return e ? e.id || e.tagName : ''; });
// 置ける岸のうち、上の表示・下の札に隠れず島の中ほどにあるものを、島の真ん中に近い順に
const spots = (page, u) => page.evaluate(async u => {
  const { deployTiles } = await import('/battle-flow.js'), L = window.__bv.openBattle.last, out = [], hand = document.getElementById('btHand').getBoundingClientRect(), top = document.querySelector('.bt-top').getBoundingClientRect();
  const defs = L.flow.b.units.filter(o => o.side === 'def'), near = k => Math.min(99, ...defs.map(o => Math.hypot(o.x / 100 - 0.5 - k % 26, o.z / 100 - 0.5 - (k / 26 | 0)))); // 守備兵から遠い岸を先に（置いてすぐ倒されて場面が撮れない事を避ける）
  for (const k of deployTiles(L.flow.b, u)) {
    const p = L.stage.tileScreen(k), d = near(k) < 5 ? 1e5 : Math.abs(p.y - innerHeight * .5) + Math.abs(p.x - innerWidth / 2) * .6;
    if (p.y > top.bottom + 10 && p.y < hand.top - 10 && p.x > 14 && p.x < innerWidth - 14) out.push({ k, x: p.x, y: p.y, d });
  }
  return out.sort((a, b) => a.d - b.d);
}, u);
async function placeOne(page, u, skip = 0) {
  const n0 = (await flow(page)).cmds;
  for (const s of (await spots(page, u)).slice(skip, skip + 14)) { await page.touchscreen.tap(s.x, s.y); await page.waitForTimeout(150); if ((await flow(page)).cmds > n0) return s; }
  return null;
}

if (mode === 'layout') {
  for (const [w, h] of [[844, 390], [360, 740], [390, 844]]) {
    const { ctx, page, errs, shot } = await open({ width: w, height: h });
    await start(page);
    const r = await page.evaluate(async () => {
      const L = window.__bv.openBattle.last, G = await import('/rules.js'), geo = await import('/battle-fixed-geo.js'), hand = document.getElementById('btHand').getBoundingClientRect(), top = document.querySelector('.bt-top').getBoundingClientRect();
      const T = L.flow.b.T, pts = geo.reachTiles(T).map(k => L.stage.tileScreen(k));
      return { stage: !!L.stage, top: top.bottom, hand: hand.top, minX: Math.min(...pts.map(p => p.x)), maxX: Math.max(...pts.map(p => p.x)), minY: Math.min(...pts.map(p => p.y)), maxY: Math.max(...pts.map(p => p.y)), W: innerWidth, H: innerHeight };
    });
    console.log(w + '×' + h, JSON.stringify({ top: r.top | 0, hand: r.hand | 0, x: [r.minX | 0, r.maxX | 0], y: [r.minY | 0, r.maxY | 0] }));
    ok(r.stage, `${w}×${h}：絵の島の戦闘になる`);
    ok(r.minX >= 0 && r.maxX <= w, `${w}×${h}：島の左右が画面に収まる`);
    ok(r.minY >= r.top - 2 && r.maxY <= r.hand + 2, `${w}×${h}：島が上の表示と下の札に隠れない`);
    await page.waitForTimeout(500); await shot(`layout-${w}x${h}`);
    if (w === 390) { // 壊れ方の見た目だけを確かめる（画面の状態を直接書き換えるので、この後の結果の照合はしない）
      await page.evaluate(() => { const b = window.__bv.openBattle.last.flow.b, ks = b.blds.filter(o => o.t !== 'wall'); [.7, .4, .15, 0].forEach((r, i) => { if (ks[i * 2]) ks[i * 2].hp = Math.round(ks[i * 2].max * r); }); });
      await page.waitForTimeout(1800); await shot('damage');
    }
    await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
    await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 }); await page.waitForTimeout(400);
    await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(500);
    ok(errs.length === 0, `${w}×${h}：画面のエラーなし ` + errs.slice(0, 2).join(' / ')); await ctx.close();
  }
  // 兵の絵が読めない時は仮の絵で動く（manifest に載っていても、読めなければ使わない）
  {
    const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, async p => { await p.route('**/assets/characters/*.webp', r => r.abort()); await p.route('**/assets/enemies/*.webp', r => r.abort()); });
    await start(page);
    const r = await page.evaluate(() => ({ stage: !!window.__bv.openBattle.last.stage, art: Object.keys(window.__bv.openBattle.last.stage.art).length }));
    ok(r.stage && r.art === 0, '兵の絵が読めなくても、仮の絵で絵の島の戦闘が始まる ' + JSON.stringify(r));
    await page.waitForTimeout(800); await shot('placeholder');
    await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
    await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 });
    await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(500);
    await ctx.close();
  }
  // 兵の絵の読み込みが止まったまま（遅い回線）でも、時間切れ（artWait）の後は仮の絵で戦闘が始まる。読み込みが終わった絵は後から差し替わる
  {
    const { ctx, page, errs } = await open({ width: 390, height: 844 }, async p => { await p.route('**/assets/characters/mars_right.webp', () => { }); }); // 返事を返さない
    await page.evaluate(() => { window.__t0 = performance.now(); });
    await start(page);
    const r = await page.evaluate(() => ({ hidden: document.getElementById('btLoad').hidden, stage: !!window.__bv.openBattle.last.stage, ms: performance.now() - window.__t0, art: Object.keys(window.__bv.openBattle.last.stage.art) }));
    ok(r.hidden && r.stage && r.ms < 20000, '絵の読み込みが止まっても、時間切れの後に絵の島の戦闘が始まる ' + JSON.stringify({ ms: r.ms | 0, art: r.art.length }));
    ok(!r.art.some(p => /characters\/mars_right/.test(p)) && r.art.length > 0, '止まった絵だけ仮の絵のまま、読めた他の絵は使う ' + r.art.join(','));
    await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
    await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 });
    await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(500);
    ok(errs.length === 0, '画面のエラーなし ' + errs.slice(0, 2).join(' / ')); await ctx.close();
  }
  // 建物の絵が1枚読めない時は3Dの戦闘に戻る（ホームが絵の島のまま、戦闘の開始の時だけ読めない）
  {
    const { ctx, page, errs } = await open({ width: 390, height: 844 });
    await page.route('**/assets/fixed/b/tower.webp*', r => r.abort());
    await page.evaluate(() => { const o = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'); Object.defineProperty(HTMLImageElement.prototype, 'src', { ...o, set(v) { o.set.call(this, /tower\.webp/.test(v) ? v + '?x=' + Math.random() : v); } }); }); // 読み込み済みの画像を使い回されないよう、別の URL にする
    await start(page);
    const r = await page.evaluate(() => ({ stage: !!window.__bv.openBattle.last.stage, bfx: !!document.getElementById('bfx'), body: document.body.className }));
    ok(!r.stage && !r.bfx && r.body === 'battle', '建物の絵が読めない時は、絵の島の戦闘にせず3Dの戦闘に戻る ' + JSON.stringify(r));
    await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
    await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 });
    await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(800);
    ok(await page.evaluate(() => document.body.className === '' && document.getElementById('bt').hidden), '3Dに戻った戦闘も、終えるとホームに戻れる');
    await ctx.close();
  }
  await browser.close(); server.close();
  console.log(fails.length ? '不合格 ' + fails.length + '件' : 'すべて合格');
  process.exit(fails.length ? 1 : 0);
}

// ---- quit：偵察・配置・戦闘中・結果 ----
const { ctx, page, errs, shot } = await open({ width: 390, height: 844 });
await start(page);
const st0 = await page.evaluate(() => { const L = window.__bv.openBattle.last; return { stage: !!L.stage, bfx: !!document.getElementById('bfx'), body: document.body.className, fx: getComputedStyle(document.getElementById('fx')).display }; });
ok(st0.stage && st0.bfx && st0.body === 'battle', '絵の島の戦闘になる（舞台あり・#bfx あり） ' + JSON.stringify(st0));
ok(st0.fx === 'none', '戦闘中はホームの絵（#fx）が隠れる');
ok(await topId(page) === 'bfx', '画面の真ん中の最前面は戦闘の絵の島（#bfx）');
ok((await page.textContent('#btTime')).startsWith('偵察 残り'), '偵察中は「偵察 残りN秒」：' + await page.textContent('#btTime'));
ok(await page.evaluate(() => !!document.querySelector('#btHand [data-u="mars"]') && document.getElementById('btQuit').offsetParent !== null), '兵の札と撤退ボタンが出ている');
const sizes = await page.evaluate(() => [...document.querySelectorAll('#bt button')].filter(b => b.offsetParent && !b.classList.contains('empty')).map(b => { const r = b.getBoundingClientRect(); return { id: b.id || b.dataset.u, w: Math.round(r.width), h: Math.round(r.height) }; }));
ok(sizes.every(s => s.w >= 44 && s.h >= 44), '押せる所はすべて44px以上');
// 島の絵が、上の表示と下の札に隠れない
const geo = await page.evaluate(async () => {
  const L = window.__bv.openBattle.last, g = await import('/battle-fixed-geo.js'), hand = document.getElementById('btHand').getBoundingClientRect(), top = document.querySelector('.bt-top').getBoundingClientRect();
  const pts = g.reachTiles(L.flow.b.T).map(k => L.stage.tileScreen(k));
  return { top: top.bottom, hand: hand.top, minY: Math.min(...pts.map(p => p.y)), maxY: Math.max(...pts.map(p => p.y)), minX: Math.min(...pts.map(p => p.x)), maxX: Math.max(...pts.map(p => p.x)) };
});
ok(geo.minX >= 0 && geo.maxX <= 390 && geo.minY >= geo.top - 2 && geo.maxY <= geo.hand + 2, '島全体が収まり、上の表示と札に隠れない ' + JSON.stringify(Object.fromEntries(Object.entries(geo).map(([k, v]) => [k, v | 0]))));
await shot('1-scout');

// 置けない所（小屋の建物）をタップ → 記録しない
const hut = await page.evaluate(() => window.__bv.openBattle.last.flow.b.blds.find(o => o.t === 'hut').k);
const hp = await page.evaluate(k => window.__bv.openBattle.last.stage.tileScreen(k), hut);
await page.touchscreen.tap(hp.x, hp.y - 20);
await page.waitForTimeout(300);
ok((await page.textContent('#toast')) === 'ここには置けません', '置けない所は「ここには置けません」：' + await page.textContent('#toast'));
ok((await flow(page)).cmds === 0, '置けない所は記録しない');
// ドラッグはタップにしない
const sp = (await spots(page, 'mars'))[0];
await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.mouse.move(sp.x + 60, sp.y + 10, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(200);
ok((await flow(page)).cmds === 0, 'ドラッグでは兵を置かない');

// 光っている岸は、置ける所と同じ（深さ順の絵の上に出る）
const glowN = await page.evaluate(async () => { const { deployTiles } = await import('/battle-flow.js'); return deployTiles(window.__bv.openBattle.last.flow.b, 'mars').length; });
ok(glowN > 5, '置ける岸が光る（' + glowN + ' マス）');

// マルス兵を3人、弓兵を2人、隊長を出して建物へ向かわせる
let placed = [];
for (let i = 0; i < 5; i++) { const s = await placeOne(page, 'mars', i * 2); if (s) placed.push(s.k); }
let fl = await flow(page);
ok(fl.cmds === 5 && fl.start >= 0 && new Set(placed).size === 5, 'タップで兵を置き、戦闘の時計が始まる（記録 ' + fl.cmds + '）');
ok(/^残り\d+秒$/.test(await page.textContent('#btTime')), '戦闘中は「残りN秒」：' + await page.textContent('#btTime'));
await page.click('[data-u="diana"]');
for (let i = 0; i < 3; i++) await placeOne(page, 'diana', 4 + i * 3);
const capKey = await page.evaluate(() => window.__bv.openBattle.last.flow.b.left.cap);
if (capKey) {
  await page.click(`[data-u="${capKey}"]`); await placeOne(page, capKey, 2); await page.waitForTimeout(150);
  const house = await page.evaluate(() => window.__bv.openBattle.last.flow.b.blds.find(o => o.t === 'house').k);
  const h = await page.evaluate(k => window.__bv.openBattle.last.stage.tileScreen(k), house); await page.touchscreen.tap(h.x, h.y - 16); await page.waitForTimeout(200);
  ok(await page.evaluate(() => window.__bv.openBattle.last.flow.cmds.some(c => c.a === 'go')), '隊長を出した後、建物のタップで go を記録');
}
await page.waitForTimeout(400); await shot('2-placed');
const hp0 = (await flow(page)).hp;
await page.waitForTimeout(3000); await shot('3-fight');
fl = await flow(page);
ok(fl.units > 0 || fl.hp.some(h => h <= 0), '兵が戦場にいる（味方 ' + fl.units + '・守り ' + fl.defs + '）');
await page.waitForTimeout(5000); await shot('3b-fight');
fl = await flow(page);
ok(fl.hp.some((h, i) => h < hp0[i]), '建物の体力が減る ' + JSON.stringify(fl.hp));
// 撤退（2回押し）
await page.click('#btQuit');
ok((await page.textContent('#btQuitT')) === 'もう一度で撤退', '撤退は2回押し');
await page.click('#btQuit');
await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 60000 });
await page.waitForTimeout(900);
await shot('4-result');
const res = await page.evaluate(async () => {
  const { run, summary } = await import('/battle.js'); const L = window.__bv.openBattle.last, s = L.start;
  return { out: L.out, local: summary(L.flow.b), replay: summary(run(s.snap, s.seed, s.army, L.flow.cmds)), text: document.getElementById('btRes').innerText };
});
console.log('結果の画面：', res.text.replace(/\n+/g, ' / '));
ok(res.out !== null, 'battle_end の結果を受け取った');
ok(JSON.stringify(res.replay) === JSON.stringify(res.local), '手元の run の再現と画面の進行が一致 pct=' + res.local.pct);
await page.click('#btBack'); await page.waitForTimeout(1500);
const back = await page.evaluate(async () => ({ body: document.body.className, bt: document.getElementById('bt').hidden, bfx: !!document.getElementById('bfx'), fx: getComputedStyle(document.getElementById('fx')).display }));
ok(back.body === '' && back.bt && !back.bfx && back.fx !== 'none', '島に戻ると戦闘の絵が消え、ホームの絵が戻る ' + JSON.stringify(back));
ok(await topId(page) === 'fx', '戻った後の最前面はホームの絵（#fx）');
await shot('5-back');
ok(errs.length === 0, '画面のエラー0件 ' + errs.slice(0, 3).join(' / '));
await browser.close(); server.close();
console.log(fails.length ? '不合格 ' + fails.length + '件' : 'すべて合格');
process.exit(fails.length ? 1 : 0);
