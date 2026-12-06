// 島の画面一式（Task 8）の確認。ブラウザで動かし、本番のサーバーにつなぐ。テスト用の島だけに使うこと。
// 使い方：node tools/screens-check.mjs <島Aの資格情報JSON> <島Bの id> <古い形の島Cの資格情報JSON>
//   A：素材・兵舎・隊長・兵を持たせた島（攻める側）。B：攻められる島（保護なし）。C：st を古い形（army あり・troops/captain/g0 なし）に戻した島。
//   資格情報JSON は join の返り値（id と secret があればよい）。新しい島「画面テスト8新」はこの確認の中で作る（名前をログに残す）。
// 390×844（基準）・360×740・844×390（横持ち）で主な画面を撮り、押す所の大きさ・はみ出し・画面のエラーを数える。
// 結果は標準出力と .superpowers/sdd/2026-12-04-battle-foundation/task-8-check.log に書く。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, '.superpowers/sdd/2026-12-04-battle-foundation');
const SHOTS = path.join(OUT, 'task-8-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const LOG = path.join(OUT, 'task-8-check.log');
fs.writeFileSync(LOG, '');
const log = (...a) => { const s = a.join(' '); console.log(s); fs.appendFileSync(LOG, s + '\n'); };
const [credA, toB, credC] = process.argv.slice(2);
const A = JSON.parse(fs.readFileSync(credA, 'utf8')), C = JSON.parse(fs.readFileSync(credC, 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html?view=3d`; // 3D のホームを確かめる道具（標準は固定の絵）
log('画面の確認', new Date().toISOString());

const fails = [], errs = [], shots = [];
let NEW = null; // この確認で作った島の資格情報（島の切り替えの確認に使う）
let allow400 = false; // サーバーにまだ redeem が無い間、プロモコードを送った時の 400 は予定どおりの失敗として数えない
const ok = (c, m) => { if (!c) fails.push(m); log((c ? '合格 ' : '不合格 ') + m); };
const browser = await chromium.launch();
const VIEW = { std: { width: 390, height: 844 }, narrow: { width: 360, height: 740 }, land: { width: 844, height: 390 } };

async function open(view, cred) {
  const ctx = await browser.newContext({ viewport: VIEW[view], deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ja-JP' });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(view + ': ' + String(e)));
  page.on('console', m => { if (m.type() !== 'error') return; if (allow400 && /status of 400/.test(m.text())) return log('予定どおりの 400（プロモコード）'); errs.push(view + ': ' + m.text()); });
  if (cred) await page.addInitScript(c => { localStorage.setItem('massara-cred-v1', JSON.stringify(c)); localStorage.setItem('massara-seen-v1', String(Date.now() + 864e5)); }, { id: cred.id, secret: cred.secret });
  await page.goto(base);
  page.view = view;
  return page;
}
const shot = async (page, name) => { const f = path.join(SHOTS, `${name}-${page.view}.png`); await page.waitForTimeout(350); await page.screenshot({ path: f }); shots.push(path.relative(ROOT, f)); };
const text = (page, sel) => page.textContent(sel);
const vis = (page, sel) => page.isVisible(sel);
const act = (page, a) => page.click(`#scr [data-act="${a}"]`);
const scrT = page => page.textContent('#scrT');
// 押せる所はすべて44px以上・画面の外にはみ出していない・文字が横にあふれていない
async function layout(page, where) {
  const r = await page.evaluate(() => {
    const W = innerWidth, H = innerHeight, small = [], out = [];
    for (const e of document.querySelectorAll('button,input,[role=tab]')) {
      if (!e.offsetParent || e.closest('[hidden]') || e.disabled && e.classList.contains('empty')) continue;
      const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
      const box = e.closest('.scr-b');
      if (box) { const c = box.getBoundingClientRect(); if (b.bottom < c.top || b.top > c.bottom) continue; } // スクロールの外は数えない
      if (b.width < 43.5 || b.height < 43.5) small.push((e.id || e.dataset.act || e.dataset.go || e.textContent.trim().slice(0, 8)) + ':' + Math.round(b.width) + 'x' + Math.round(b.height));
      if (b.right > W + 1 || b.left < -1 || (!box && (b.bottom > H + 1 || b.top < -1))) out.push((e.id || e.dataset.act || e.dataset.go || e.getAttribute('aria-label') || e.textContent.trim().slice(0, 8) || e.tagName) + '@' + Math.round(b.left) + ',' + Math.round(b.top) + '-' + Math.round(b.right) + ',' + Math.round(b.bottom));
    }
    const wide = document.documentElement.scrollWidth > W + 1;
    if (wide) for (const e of document.querySelectorAll('body *')) { const b = e.getBoundingClientRect(); if (b.width && b.right > W + 1 && !e.parentElement.closest('[hidden]')) out.push('はみ出し:' + (e.id || e.className || e.tagName) + '@' + Math.round(b.right)); }
    if (wide) out.push('幅' + document.documentElement.scrollWidth + '/' + W);
    return { small, out: out.slice(0, 6), wide };
  });
  ok(!r.small.length, where + '：押す所は44px以上 ' + r.small.join(' '));
  ok(!r.out.length && !r.wide, where + '：画面の外にはみ出していない ' + r.out.join(' '));
}
async function tapTile(page, k) {
  const p = await page.evaluate(async k => { const g = await import('/game.js'), N = 26, C0 = 12.5; const v = new THREE.Vector3(k % N - C0, .1, (k / N | 0) - C0).project(g.cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, k);
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForTimeout(300);
}
const state = page => page.evaluate(async () => (await import('/game.js')).call('state', {}, true).then(async j => ({ st: j.st, id: j.id, name: j.name, army: (await import('/screens.js')).armyTotal(j) })));
const waitHome = page => page.waitForFunction(() => !document.getElementById('hud').hidden && document.getElementById('boot').hidden, null, { timeout: 30000 });

/* ---------- 1. 新しい島：タイトル → 島を作る → 案内 → 神託召喚 → 兵が3 ---------- */
{
  const page = await open('std');
  await page.waitForSelector('#scr:not([hidden]) [data-act="start"]', { timeout: 20000 });
  ok(await vis(page, '[data-act="start"]') && await vis(page, '[data-act="link"]'), 'タイトル：ゲーム開始とデータ連携');
  await layout(page, 'タイトル'); await shot(page, '01-title');
  await act(page, 'link'); await page.waitForTimeout(300);
  ok((await scrT(page)) === 'データ連携', 'データ連携の画面'); await shot(page, '01-link');
  await page.click('#scrBack'); await page.waitForTimeout(300);
  await act(page, 'start'); await page.waitForTimeout(400);
  ok((await scrT(page)) === '島を作る', '島を作る画面'); await layout(page, '島を作る'); await shot(page, '01-make');
  await page.fill('#nm', '画面テスト8新');
  await act(page, 'go');
  await page.waitForSelector('#scr .talk', { timeout: 20000 });
  const me = await page.evaluate(() => JSON.parse(localStorage.getItem('massara-cred-v1'))); NEW = me;
  log('作った島：画面テスト8新 id=' + me.id);
  ok(true, 'join の後に、はじめの案内（ミネルヴァ）');
  await layout(page, '案内'); await shot(page, '02-onboard');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await vis(page, '#altar'), 'Esc：案内は飛ばして神託召喚へ進む');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await vis(page, '#scr') && await vis(page, '#altar'), 'Esc：神託召喚は飛ばせない');
  await shot(page, '02-summon');
  await act(page, 'go');
  await page.waitForTimeout(700); await shot(page, '02-summon-glow');
  await page.waitForFunction(() => document.getElementById('scrT').textContent === '召喚結果', null, { timeout: 20000 });
  const res = await page.textContent('#scrB');
  ok(/ユピテル・トナンス|ネプトゥヌス・アエクオレウス|アッキピテル/.test(res) && /中の人/.test(res) && /得意なこと/.test(res) && /癖/.test(res), '召喚結果：名前・中の人・得意・癖');
  ok(res.includes('レギオナリウス3人がついてきた'), '召喚結果：「レギオナリウス3人がついてきた」');
  await layout(page, '召喚結果'); await shot(page, '02-summon-result');
  await act(page, 'ok'); await waitHome(page);
  await page.waitForTimeout(800);
  ok((await text(page, '#hA')) === '3', '上部の兵が3になる：' + await text(page, '#hA'));
  await shot(page, '03-home-new');
  await page.context().close();
}

/* ---------- 2. 古い形の島：初回ガチャが出て、兵が army＋3 ---------- */
{
  const page = await open('std', C);
  await page.waitForSelector('#scr .talk', { timeout: 30000 });
  ok(true, '古い形の島でも、はじめの案内が出る');
  await act(page, 'skip'); await page.waitForSelector('#altar');
  await act(page, 'go');
  await page.waitForFunction(() => document.getElementById('scrT').textContent === '召喚結果', null, { timeout: 20000 });
  await act(page, 'ok'); await waitHome(page); await page.waitForTimeout(500);
  ok((await text(page, '#hA')) === '8', '古い形の島：兵が army(5)＋3＝8：' + await text(page, '#hA'));
  // 素材が足りない時の表示（この島は木5・石0）
  await page.click('[data-go="build"]'); await page.waitForTimeout(500);
  await page.click('#scr [data-act="pick"][data-v="house"]'); await page.waitForTimeout(300);
  ok(await page.isVisible('#dlg.on') && (await text(page, '#dT')) === '素材が足りません', '素材が足りない時：足りない素材の小窓');
  await shot(page, '04-shortage');
  await page.context().close();
}

/* ---------- 3. 島A：ホーム・建物・霧・建設・訓練・出撃・戦闘・記録・ランキング・図鑑・設定 ---------- */
const sA = { };
{
  const page = await open('std', A);
  await waitHome(page); await page.waitForTimeout(1500);
  const s0 = await state(page); sA.st = s0.st;
  ok(!(await vis(page, '#scr')), '島A：案内は出ない（g0=1）');
  const hud = await page.evaluate(() => ['hLv', 'hC', 'hw', 'hs', 'hi', 'hf', 'he', 'hP', 'hT', 'hA', 'hS'].map(i => document.getElementById(i).textContent));
  log('上部の表示', JSON.stringify(hud));
  ok(hud[9] === String(s0.army), '上部の兵の数＝兵の合計（' + s0.army + '）：' + hud[9]);
  await layout(page, 'ホーム'); await shot(page, '03-home');
  // 兵の内訳
  await page.click('#hArmy'); await page.waitForTimeout(300);
  const army = await text(page, '#scrB');
  ok(/レギオナリウス/.test(army) && army.includes(s0.army + '人') && /ユピテル・トナンス/.test(army) && /出せる/.test(army), '兵の数をタップ：内訳と隊長の状態（出せる）');
  await shot(page, '05-army'); await page.click('#scrBack'); await page.waitForTimeout(300);
  // 建物カード（兵舎）と育てる兵の切り替え
  const bar = s0.st.blds.find(b => b.t === 'barracks');
  await tapTile(page, bar.k);
  ok(await vis(page, '#card') && (await text(page, '#card h2')).includes('兵舎'), '兵舎をタップ：説明カード');
  await shot(page, '03-card-barracks');
  await page.click('#card [data-act="train"][data-v$=":diana"]');
  await page.waitForFunction(() => document.querySelector('#card [data-v$=":diana"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 15000 });
  ok((await state(page)).st.blds.find(b => b.t === 'barracks').train === 'diana', '兵舎の育て分け：サギッタリウスに切り替わる（サーバーに保存）');
  await page.click('#card [data-c="x"]');
  // 霧のタイル
  const fogK = await page.evaluate(async () => { const G = await import('/rules.js'); const g = await import('/game.js'); for (let r = 9; r < 12; r += .5) for (let a = 0; a < 6.28; a += .3) { const x = Math.round(12.5 + Math.cos(a) * r), z = Math.round(12.5 + Math.sin(a) * r); const k = z * 26 + x; const v = new THREE.Vector3(x - 12.5, 0, z - 12.5).project(g.cam); const sy = (1 - v.y) / 2 * innerHeight; if (sy > 260 && sy < innerHeight - 260 && Math.abs(v.x) < .8) return k; } return -1; });
  await tapTile(page, fogK);
  ok((await text(page, '#card h2')).includes('未開拓のエリア'), '霧のタイルをタップ：未開拓のエリア'); await shot(page, '03-card-fog');
  await page.click('#card [data-c="x"]');
  // 建設：15種・ムールス・置く
  await page.click('[data-go="build"]'); await page.waitForTimeout(800);
  const n1 = await page.locator('#scr .tile').count();
  await page.click('#scr [data-act="tab"][data-v="buildTab:def"]'); await page.waitForTimeout(600);
  const n2 = await page.locator('#scr .tile').count();
  ok(n1 + n2 === 15, '建設の一覧：15種（建物' + n1 + '＋防衛' + n2 + '）');
  ok((await text(page, '#scrB')).includes('ムールス'), '建設の一覧にムールス'); await layout(page, '建設'); await shot(page, '04-build-def');
  await page.click('#scr [data-act="tab"][data-v="buildTab:bld"]'); await page.waitForTimeout(600); await shot(page, '04-build');
  await page.click('#scr [data-act="tab"][data-v="buildTab:def"]'); await page.waitForTimeout(300);
  await page.click('#scr [data-act="pick"][data-v="wall"]'); await page.waitForTimeout(400);
  ok(await vis(page, '#placebar'), 'ムールスを選ぶと配置中');
  const free = await page.evaluate(async () => { const G = await import('/rules.js'), S = await import('/screens.js'), g = await import('/game.js'); const j = await g.call('state', {}, true), T = G.genIsland(j.st.seed); let best = -1, bd = 99; for (let k = 0; k < 676; k++) if (S.canPlace(j.st, T, k, 'wall', Date.now()).ok && !j.st.blds.some(b => Math.abs(b.k % 26 - k % 26) <= 1 && Math.abs((b.k / 26 | 0) - (k / 26 | 0)) <= 1)) { const d = Math.abs(G.dist(k) - 3.5); if (d < bd) { bd = d; best = k; } } return best; });
  await tapTile(page, s0.st.blds[0].k); // 小屋の上は置けない
  ok(await page.isDisabled('#pbGo') && (await text(page, '#pbHint')) === 'もう建物があります', '建物の上：置くボタンが押せず理由が出る');
  await shot(page, '04-place-bad');
  await tapTile(page, free);
  if (await page.isDisabled('#pbGo')) log('置く所 k=' + free, '理由：', await text(page, '#pbHint'));
  ok(!(await page.isDisabled('#pbGo')), '置ける所：置くボタンが押せる'); await layout(page, '配置中'); await shot(page, '04-place');
  const nb = (await state(page)).st.blds.length;
  await page.click('#pbGo'); await page.waitForTimeout(2500);
  const after = (await state(page)).st;
  ok(after.blds.length === nb + 1 && after.blds.some(b => b.t === 'wall' && b.k === free), 'ムールスを置いた（サーバーに建つ）');
  ok(await vis(page, '#nav'), '置いた後はホームに戻る');
  await shot(page, '04-placed');
  // 訓練
  await page.click('[data-go="train"]'); await page.waitForTimeout(500);
  const tr = await text(page, '#scrB');
  ok(/レギオナリウス/.test(tr) && /サギッタリウス/.test(tr) && /ペデス/.test(tr) && /部隊の内訳/.test(tr), '訓練所：兵3種と部隊の内訳');
  await page.click('#scr [data-act="train"][data-v$=":inf"]');
  await page.waitForFunction(() => document.querySelector('#scr [data-act="train"][data-v$=":inf"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 15000 });
  ok(true, '訓練所でも育てる兵を切り替えられる（ペデス）');
  await layout(page, '訓練所'); await shot(page, '05-train');
  await page.click('#scrBack'); await page.waitForTimeout(300);
  // 出撃：一覧 → 偵察 → 出撃準備 → 戦闘 → 戻る
  await page.click('[data-go="sortie"]');
  await page.waitForSelector('#scr .isle', { timeout: 20000 });
  ok(await page.locator(`#scr .isle[data-v="${toB}"]`).count() === 1, '攻撃先の一覧に島B');
  await page.click(`#scr .isle[data-v="${toB}"]`); await page.waitForTimeout(300);
  ok(!(await page.isDisabled('#scr [data-act="attack"]')), '攻め込むが押せる');
  const btxt = await text(page, '#scr [data-act="attack"]');
  ok(btxt.includes('攻め込む') && !/略奪/.test(await text(page, '#scr')), 'ボタンは「攻め込む」（「略奪」は無い）');
  await layout(page, '攻撃先'); await shot(page, '06-sortie');
  await act(page, 'scout');
  await page.waitForFunction(() => document.getElementById('scrT').textContent === '偵察・スパイの結果', null, { timeout: 20000 });
  ok((await text(page, '#scrB')).includes('偵察結果'), '偵察の結果'); await shot(page, '06-intel');
  await act(page, 'go'); await page.waitForTimeout(400);
  ok((await scrT(page)) === '出撃準備' && (await text(page, '#scrB')).includes('エネルギーを10使う'), '出撃準備：エネルギー10');
  await layout(page, '出撃準備'); await shot(page, '06-prep');
  await act(page, 'go');
  const inBattle = await page.waitForFunction(() => document.body.classList.contains('battle') && document.getElementById('btLoad').hidden, null, { timeout: 30000 }).then(() => true, () => false);
  if (!inBattle) log('戦闘に入れなかった。知らせ：', await text(page, '#toast'), '／題名：', await scrT(page));
  ok(inBattle, '出撃する → 戦闘画面（openBattle）');
  if (!inBattle) throw new Error('戦闘に入れない');
  await page.waitForTimeout(1500); await shot(page, '07-battle-scout');
  // 兵を1人置いて少し戦い、撤退する
  const spot = await page.evaluate(async () => { const { deployTiles } = await import('/battle-flow.js'), v = await import('/battle-view.js'), g = await import('/game.js'); let best = null; for (const k of deployTiles(v.openBattle.last.flow.b, 'mars')) { const p = new THREE.Vector3(k % 26 - 12.5, 0, (k / 26 | 0) - 12.5).project(g.cam), x = (p.x + 1) / 2 * innerWidth, y = (1 - p.y) / 2 * innerHeight; const d = Math.abs(y - innerHeight * .45) + Math.abs(x - innerWidth / 2) * .5; if (y > 150 && y < innerHeight - 220 && (!best || d < best.d)) best = { x, y, d }; } return best; });
  if (spot) await page.touchscreen.tap(spot.x, spot.y);
  await page.waitForTimeout(5000); await shot(page, '07-battle');
  await page.evaluate(() => document.getElementById('btQuit').click()); await page.evaluate(() => document.getElementById('btQuit').click());
  await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const rt = await text(page, '#btResT');
  ok(['勝ち', '撤退した', '時間切れ'].includes(rt), '結果の題字：' + rt);
  const rl = await text(page, '#btResList');
  ok(/壊した割合/.test(rl) && /奪った素材/.test(rl) && /失った兵/.test(rl) && /燃え落ちた建物/.test(rl) && /トロフィー/.test(rl), '結果：壊した割合・奪った素材・失った兵・燃え落ちた建物・トロフィー');
  ok(!/宝石/.test(rl), '結果に宝石は出さない');
  await layout(page, '戦闘結果'); await shot(page, '08-result');
  await page.click('#btBack');
  await page.waitForFunction(() => !document.body.classList.contains('battle'), null, { timeout: 10000 });
  await page.waitForTimeout(1500);
  ok(await vis(page, '#hud') && await vis(page, '#nav') && !(await vis(page, '#bt')), '戦闘から島に戻る（上部と下のボタンが出る）');
  ok(await page.evaluate(async () => (await import('/game.js')).cam.layers.mask) === 1, '島のカメラに戻る');
  await shot(page, '08-back-home');
  // 守りの記録・ランキング・図鑑・設定・ショップ・ホーム画面に追加
  await page.click('#hSh'); await page.waitForTimeout(1500); ok((await scrT(page)) === '守りの記録', '保護をタップ：守りの記録'); await shot(page, '08-defense');
  await page.click('#scrBack'); await page.waitForTimeout(200);
  await page.click('#hPow'); await page.waitForSelector('#scr table.rank', { timeout: 20000 }); await page.waitForTimeout(300);
  ok((await page.locator('#scr tr.mine').count()) === 1, 'ランキング：自分の行に印'); await layout(page, 'ランキング'); await shot(page, '09-ranking');
  await page.click('#scr [data-act="tab"][data-v="rankKey:trophies"]'); await page.waitForTimeout(300); await shot(page, '09-ranking-trophies');
  await page.click('#scrBack'); await page.waitForTimeout(200);
  await page.click('[data-go="codex"]'); await page.waitForTimeout(1200);
  const own = await page.locator('#scr .tile:not(.shadow)').count(), shadow = await page.locator('#scr .tile.shadow').count();
  ok(own > 0 && shadow > 0, '図鑑：持っている物と影（所持' + own + '・未発見' + shadow + '）');
  await layout(page, '図鑑'); await shot(page, '09-codex');
  await page.click('#scr .tile:not(.shadow)'); await page.waitForTimeout(300); await shot(page, '09-codex-item'); await page.click('#dB button');
  await page.click('#scrGear'); await page.waitForTimeout(300);
  ok((await scrT(page)) === '設定', '設定'); await layout(page, '設定'); await shot(page, '10-settings');
  await page.fill('#promo', 'ab'); await act(page, 'redeem'); await page.waitForTimeout(300);
  ok((await text(page, '#toast')).includes('4〜20字'), 'プロモコード：形が違うと送らない');
  allow400 = true; await page.fill('#promo', 'GAMEN-TEST-0'); await act(page, 'redeem'); await page.waitForTimeout(4000); allow400 = false;
  log('プロモコード（存在しないコード）を送った時の知らせ：', await text(page, '#toast'));
  await act(page, 'a2hs'); await page.waitForTimeout(300); await shot(page, '10-a2hs');
  while (await vis(page, '#scr')) { await page.click('#scrBack'); await page.waitForTimeout(200); }
  await page.click('[data-go="shop"]'); await page.waitForTimeout(300);
  const shop = await text(page, '#scrB');
  ok(shop.includes('準備中') && !/¥|購入/.test(shop), 'ショップは「準備中」（購入ボタンなし）'); await shot(page, '10-shop');
  // データ連携で別の島（さっき作った島）に切り替え、地形が作り直されるか
  await page.click('#scrGear'); await page.waitForTimeout(300); await act(page, 'link'); await page.waitForTimeout(300);
  await page.click('#scr [data-act="tab"][data-v="linkTab:input"]'); await page.waitForTimeout(300);
  await page.fill('#rc', NEW.id + '.' + NEW.secret); await act(page, 'restore');
  await page.waitForFunction(() => document.getElementById('hName').textContent === '画面テスト8新', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const sw = await page.evaluate(async () => { const g = await import('/game.js'), G = await import('/rules.js'); const j = await g.call('state', {}, true), T = G.genIsland(j.st.seed); return { name: document.getElementById('hName').textContent, same: JSON.stringify(T) === JSON.stringify(g.terrain()) }; });
  ok(sw.name === '画面テスト8新' && sw.same, 'データ連携で別の島に切り替えると、地形もその島のものに作り直す');
  await shot(page, '11-switched');
  await page.context().close();
}

/* ---------- 4. 360幅と横持ち ---------- */
for (const view of ['narrow', 'land']) {
  const page = await open(view, A);
  await waitHome(page); await page.waitForTimeout(1500);
  await layout(page, view + ' ホーム'); await shot(page, '03-home');
  for (const [go, name] of [['build', '04-build'], ['train', '05-train'], ['sortie', '06-sortie'], ['codex', '09-codex']]) {
    await page.click(`[data-go="${go}"]`); await page.waitForTimeout(go === 'sortie' ? 3000 : 900);
    await layout(page, view + ' ' + name); await shot(page, name);
    await page.click('#scrBack'); await page.waitForTimeout(300);
  }
  await page.click('[data-go="sortie"]'); await page.waitForSelector('#scr .isle', { timeout: 20000 });
  await page.click(`#scr .isle[data-v="${toB}"]`); await page.waitForTimeout(200); await act(page, 'attack'); await page.waitForTimeout(400);
  await layout(page, view + ' 出撃準備'); await shot(page, '06-prep');
  await page.click('#scrBack'); await page.waitForTimeout(200); await page.click('#scrBack'); await page.waitForTimeout(200);
  await page.click('#hGear'); await page.waitForTimeout(300); await layout(page, view + ' 設定'); await shot(page, '10-settings');
  await page.context().close();
}
{ // 横持ちのタイトルと案内（資格情報なし）
  const page = await open('land');
  await page.waitForSelector('#scr:not([hidden]) [data-act="start"]', { timeout: 20000 });
  await layout(page, '横持ち タイトル'); await shot(page, '01-title');
  await page.context().close();
}

log('撮った画面', shots.length + '枚');
shots.forEach(s => log('  ' + s));
ok(errs.length === 0, '画面のエラー0件 ' + errs.join(' / '));
log(fails.length ? '不合格 ' + fails.length + '件' : 'すべて合格');
await browser.close(); server.close();
process.exit(fails.length ? 1 : 0);
