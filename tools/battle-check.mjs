// 戦闘画面の確認（ブラウザで動かす。本番のサーバーにつなぐ）。
// 使い方：node tools/battle-check.mjs <quit|ext|layout> <攻める側の資格情報JSON> <守る側の id>
//   資格情報JSON は join の返り値（id と secret があればよい）。テスト用の島だけに使うこと。
// battle-view.js は three を CDN の通常スクリプトから使うので、Node の npm test では読み込まない。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.superpowers/sdd/2026-12-04-battle-foundation');
const [mode = 'quit', credFile, to] = process.argv.slice(2);
const cred = JSON.parse(fs.readFileSync(credFile, 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?view=3d`; // 3D のホームを確かめる道具（標準は固定の絵）

const fails = [];
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? '合格 ' : '不合格 ') + m); };
const browser = await chromium.launch();
const dev = mode === 'layout' ? { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : devices['iPhone 13'];
const ctx = await browser.newContext({ ...dev });
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
// 描画回数を読むためだけに、確認の時だけ描画器を取り出す
await page.route('**/game.js', async r => { const res = await r.fetch(); r.fulfill({ response: res, body: (await res.text()) + ';window.__r = R3;' }); });
await page.addInitScript(c => localStorage.setItem('massara-cred-v1', JSON.stringify(c)), { id: cred.id, secret: cred.secret });
await page.goto(base);
await page.waitForFunction(() => !document.getElementById('load'), null, { timeout: 30000 });
await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
await page.waitForTimeout(500);

await page.evaluate(async to => {
  const g = await import('/game.js'), v = await import('/battle-view.js');
  window.__bv = v;
  window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to, name: '画面テスト2' });
}, to);
await page.waitForFunction(() => window.__bv.openBattle.last || document.getElementById('bt').hidden, null, { timeout: 20000 });
if (await page.evaluate(() => document.getElementById('bt').hidden)) {
  console.log('始められなかった：', await page.textContent('#toast'));
  process.exit(1);
}
await page.waitForTimeout(1200);
const start = await page.evaluate(() => { const s = window.__bv.openBattle.last.start; return { ends: s.endsAt - Date.now(), keys: Object.keys(s) }; });
console.log('battle_start の返り値', start.keys.join(','), '締め切りまで約', Math.round(start.ends / 1000), '秒');

// 画面の座標：タイル k の中心
async function tileXY(k) {
  return page.evaluate(async k => {
    const g = await import('/game.js'), N = 26, C0 = 12.5;
    const v = new THREE.Vector3(k % N - C0, 0, (k / N | 0) - C0).project(g.cam);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }, k);
}
// 画面の真ん中あたりで、兵の札や上の表示に隠れていない、置ける場所
async function spots(u) {
  return page.evaluate(async u => {
    const { deployTiles } = await import('/battle-flow.js'), g = await import('/game.js'), N = 26, C0 = 12.5, out = [];
    for (const k of deployTiles(window.__bv.openBattle.last.flow.b, u)) {
      const v = new THREE.Vector3(k % N - C0, 0, (k / N | 0) - C0).project(g.cam), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
      const d = Math.abs(y - innerHeight * .45) + Math.abs(x - innerWidth / 2) * .5;
      if (y > 150 && y < innerHeight - 200 && x > 30 && x < innerWidth - 30) out.push({ k, x, y, d });
    }
    return out.sort((a, b) => a.d - b.d);
  }, u);
}
const goodSpot = async u => (await spots(u))[0];
// 置ける岸を近い順にタップし、1人置けたら止める（奥の岸は手前の木や岩に隠れて、別のタイルに当たることがある）
async function placeOne(u) {
  const n0 = (await flow()).cmds;
  for (const s of (await spots(u)).slice(0, 12)) { await page.touchscreen.tap(s.x, s.y); await page.waitForTimeout(150); if ((await flow()).cmds > n0) return s; }
  return null;
}
const flow = () => page.evaluate(() => { const f = window.__bv.openBattle.last.flow, b = f.b; return { phase: f.phase, tick: b.tick, start: b.start, left: b.left, cmds: f.cmds.length, hp: b.blds.map(o => o.hp), units: b.units.filter(u => u.side === 'atk').length }; });
const shot = name => page.screenshot({ path: path.join(OUT, name) });
const calls = () => page.evaluate(() => window.__r.info.render.calls);

// 上の表示と下の操作の大きさ
const sizes = await page.evaluate(() => [...document.querySelectorAll('#bt button')].filter(b => b.offsetParent && !b.classList.contains('empty')).map(b => { const r = b.getBoundingClientRect(); return { id: b.id || b.dataset.u, w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) }; }));
const vw = await page.evaluate(() => innerWidth), vh = await page.evaluate(() => innerHeight);
ok(sizes.every(s => s.w >= 44 && s.h >= 44), '押せる所はすべて44px以上 ' + JSON.stringify(sizes.map(s => s.id + ':' + s.w + 'x' + s.h)));
ok(sizes.every(s => s.r <= vw && s.b <= vh), '押せる所が画面の外にはみ出ていない');
ok(sizes.filter(s => s.id !== 'btQuit').every(s => s.b > vh * .7), '兵の札は画面の下（親指の届く所）');
ok((await page.textContent('#btTime')).startsWith('偵察 残り'), '偵察中は「偵察 残りN秒」：' + await page.textContent('#btTime'));
const overflow = await page.evaluate(() => [...document.querySelectorAll('#bt .unit span, #bt .plq b, #bt .plq small')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent));
ok(overflow.length === 0, '文字が欠けていない ' + overflow.join('/'));
await shot(mode === 'layout' ? 'task-7-layout-360.png' : 'task-7-scout.png');
ok((await calls()) < 300, '描画回数 ' + await calls());

// 置けない所をタップ（島の真ん中・小屋）
const hut = await page.evaluate(() => window.__bv.openBattle.last.flow.b.blds.find(o => o.t === 'hut').k);
const hp = await tileXY(hut);
await page.touchscreen.tap(hp.x, hp.y);
await page.waitForTimeout(300);
ok((await page.textContent('#toast')) === 'ここには置けません', '置けない所は「ここには置けません」：' + await page.textContent('#toast'));
ok((await flow()).cmds === 0, '置けない所は記録しない');

// ドラッグはタップにしない（カメラを回す）
const sp = await goodSpot('mars');
await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.mouse.move(sp.x + 60, sp.y + 10, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(200);
ok((await flow()).cmds === 0, 'ドラッグでは兵を置かない');
// 指を画面の板（兵の札）の上で離しても、そのあとのタップが効く
{ const bb = await page.locator('[data-u="mars"]').boundingBox();
  await page.mouse.move(sp.x, sp.y); await page.mouse.down(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 6 }); await page.mouse.up();
  await page.evaluate(() => { document.getElementById('toast').textContent = ''; });
  await page.touchscreen.tap(hp.x, hp.y); await page.waitForTimeout(300);
  ok((await page.textContent('#toast')) === 'ここには置けません', '画面の外で指を離した後もタップが効く'); }
// 上の2つのドラッグでカメラが回る（下へのドラッグで真上近くまで回り、島の形によっては置ける岸が画面の真ん中から外れる）。
// ここからは兵を置くタップの確認なので、戦闘の最初のカメラに戻す（battle-view.js の run と同じ位置）
await page.evaluate(async () => { const g = await import('/game.js'); g.ctr.enableDamping = false; g.ctr.update(); g.cam.position.set(0, 19, 16.5); g.ctr.target.set(0, 0, 1.5); g.ctr.update(); g.ctr.enableDamping = true; }); // 減衰を一度切って、回転の残りを捨てる
await page.waitForTimeout(200);

if (mode === 'layout') {
  await page.evaluate(() => document.querySelector('#btQuit').click());
  await page.evaluate(() => document.querySelector('#btQuit').click());
  await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 });
  await page.waitForTimeout(600);
  await checkTitle();
  await shot('task-7-result-360.png');
  await page.click('#btBack');
  finish();
} else {
  // マルス兵を置く
  const nMars = mode === 'ext' ? 1 : 3; // 延長の確認では壊しきらないように少しだけ出す
  for (let i = 0; i < nMars; i++) await placeOne('mars');
  let fl = await flow();
  console.log('進行', JSON.stringify(fl));
  ok(fl.cmds === nMars && fl.start >= 0, 'タップで兵を置き、戦闘の時計が始まる（記録 ' + fl.cmds + '）');
  ok(/^残り\d+秒$/.test(await page.textContent('#btTime')), '戦闘中は「残りN秒」：' + await page.textContent('#btTime'));
  // 弓兵も
  if (mode !== 'ext') {
  await page.click('[data-u="diana"]');
  for (let i = 0; i < 2; i++) await placeOne('diana');
  // 隊長を出して、建物をタップして指示
  }
  const capKey = await page.evaluate(() => window.__bv.openBattle.last.flow.b.left.cap);
  if (capKey && mode !== 'ext') {
    await page.click(`[data-u="${capKey}"]`);
    await placeOne(capKey); await page.waitForTimeout(150);
    const house = await page.evaluate(() => window.__bv.openBattle.last.flow.b.blds.find(o => o.t === 'house').k);
    const h = await tileXY(house); await page.touchscreen.tap(h.x, h.y + 4); await page.waitForTimeout(200);
    ok(await page.evaluate(() => window.__bv.openBattle.last.flow.cmds.some(c => c.a === 'go')), '隊長を出した後、建物のタップで go を記録');
  }
  const hp0 = (await flow()).hp;
  await page.waitForTimeout(9000);
  fl = await flow();
  ok(fl.hp.some((h, i) => h < hp0[i]) || fl.hp.some((h, i) => h < 300), '建物の体力が減る ' + JSON.stringify(fl.hp));
  await shot('task-7-fight.png');
  ok((await calls()) < 300, '戦闘中の描画回数 ' + await calls());
  if (mode === 'quit') {
    await page.click('#btQuit');
    ok((await page.textContent('#btQuitT')) === 'もう一度で撤退', '撤退は2回押し');
    await page.click('#btQuit');
  } else {
    // 延長：本番が古い版（エネルギー無し）でも画面を確かめるため、目安のエネルギーだけ手元で入れる
    await page.evaluate(() => { const f = window.__bv.openBattle.last.flow; if (!(f.energy >= 15)) { f.energy = 99; f.base = { e: 99, rate: 0, cap: 99, at: Date.now() }; window.__fakeEnergy = 1; } });
    await page.waitForFunction(() => !document.getElementById('btExt').hidden || window.__bv.openBattle.last.flow.phase === 'over', null, { timeout: 120000 });
    ok(!(await page.evaluate(() => document.getElementById('btExt').hidden)), '時計0で増援のボタンが出る');
    await shot('task-7-ext.png');
    // page.click はボタンが止まるのを数フレーム待つ。描画の遅い環境ではその間に時計が1秒進むので、その場で押す
    await page.evaluate(() => document.getElementById('btExtGo').click());
    await page.waitForTimeout(300);
    fl = await flow();
    ok(fl.phase === 'run' && /^残り3\d秒$|^残り30秒$/.test(await page.textContent('#btTime')), '増援で30秒延長：' + await page.textContent('#btTime'));
    const last = await page.evaluate(() => window.__bv.openBattle.last.flow.cmds.filter(c => c.a === 'ext'));
    ok(last.length === 1, 'ext を1回記録 ' + JSON.stringify(last));
    if (fl.left.mars || fl.left.inf || fl.left.diana) { const u = fl.left.mars ? 'mars' : fl.left.inf ? 'inf' : 'diana'; await page.click(`[data-u="${u}"]`); const s = await goodSpot(u); if (s) await page.touchscreen.tap(s.x, s.y); }
  }
  await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 60000 });
  await page.waitForTimeout(600);
  await checkTitle();
  await shot(mode === 'quit' ? 'task-7-result.png' : 'task-7-result-ext.png');
  const res = await page.evaluate(async () => {
    const { run, summary } = await import('/battle.js'); const L = window.__bv.openBattle.last, s = L.start;
    const r = summary(run(s.snap, s.seed, s.army, L.flow.cmds));
    return { out: L.out, local: summary(L.flow.b), replay: r, text: document.getElementById('btRes').innerText };
  });
  console.log('結果の画面：', res.text.replace(/\n+/g, ' / '));
  console.log('サーバーの結果：', JSON.stringify(res.out));
  ok(res.out !== null, 'battle_end の結果を受け取った');
  ok(JSON.stringify(res.replay) === JSON.stringify(res.local), '手元の run の再現と画面の進行が一致 pct=' + res.local.pct);
  console.log('サーバーと手元の壊した割合：', res.out && res.out.pct, '/', res.local.pct, res.out && res.out.pct === res.local.pct ? '（一致）' : '（違う）');
  await page.click('#btBack');
  finish();
}

// 結果画面の題字が帯の上で読めるか：実際の文字色と帯の色（濃い側・薄い側）の明るさの比（WCAG のコントラスト比）を見る
async function checkTitle() {
  const t = await page.evaluate(() => {
    const e = document.getElementById('btResT'), cs = getComputedStyle(e), root = getComputedStyle(document.documentElement);
    return { text: e.textContent, color: cs.color, bg: [root.getPropertyValue('--navy2').trim(), root.getPropertyValue('--navy').trim()], rect: e.getBoundingClientRect().height };
  });
  const rgb = c => { if (c[0] === '#') { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; } return c.match(/[\d.]+/g).slice(0, 3).map(Number); };
  const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const worst = Math.min(...t.bg.map(c => ratio(t.color, c)));
  console.log('結果の題字：', t.text, '文字色', t.color, '帯の色', t.bg.join(' → '), 'コントラスト比', worst.toFixed(2));
  ok(worst >= 4.5, '結果の題字が帯の上で読める（コントラスト比 ' + worst.toFixed(2) + ' ≧ 4.5）');
}

async function finish() {
  const r = await page.evaluate(async () => ({ v: await window.__bp, body: document.body.className, bt: document.getElementById('bt').hidden, mask: (await import('/game.js')).cam.layers.mask }));
  ok(r.bt && r.body === '' && r.mask === 1, '島に戻ると戦闘の物が消え、自分の島が見える');
  await page.waitForTimeout(500);
  await shot(mode === 'layout' ? 'task-7-back-360.png' : 'task-7-back-' + mode + '.png');
  ok(errs.length === 0, '画面のエラー0件 ' + errs.join(' / '));
  await browser.close(); server.close();
  console.log(fails.length ? '不合格 ' + fails.length + '件' : 'すべて合格');
  process.exit(fails.length ? 1 : 0);
}
