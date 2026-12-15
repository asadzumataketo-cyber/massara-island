// 固定の絵のホーム画面（標準。?view=3d で今の3D）の撮影と動作確認（本番のサーバーにはつながない。偽のサーバーは tools/fake-island.mjs）。
// 使い方：node tools/fixed-shots.mjs <出力フォルダ>
//   390×844 で撮る：昔の島の建物を移したところ（home）・較正用の格子（grid）・目標の絵に近い並べ方（demo）・建物のカード（card）・建設（place-ok / place-ng / built）・横長（844×390）
//   目標の絵と demo を並べた比較画像（compare.png）も作る。確かめた事と画面のエラーを標準出力と log.txt に書く。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { api, me } from './fake-island.mjs';
import * as G from '../rules.js';
import * as S from '../screens.js';
import * as F from '../fixed.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(process.argv[2] || path.join(ROOT, '.fixed-shots'));
const TARGET = process.argv[3] || '/home/user/claude-sogo-shosha/参考画像/目標の島_2026-12-06.png';
fs.mkdirSync(outDir, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const report = []; let bad = 0;
const log = (...a) => { const s = a.join(' '); console.log(s); report.push(s); };
const check = (what, ok, extra = '') => { log(ok ? '[OK]' : '[NG]', what, extra); if (!ok) bad++; };
// 目標の絵の建物の位置をマスに直した並べ方（絵の草地＝マスクの中だけ）
const DEMO = [{ t: 'hut', k: 351 }, { t: 'barracks', k: 247 }, { t: 'tower', k: 219 }, { t: 'house', k: 402 }, { t: 'house', k: 405 }, { t: 'store', k: 327 }, { t: 'well', k: 353 }, { t: 'lumber', k: 355 }, { t: 'house', k: 373 }, { t: 'farm', k: 401 }, { t: 'fulmen', k: 276 }, { t: 'wall', k: 249 }];

async function open(viewport, q, reduced) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  const page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.route('**/functions/v1/island', async r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); localStorage.setItem('massara-seen-v1', String(Date.now() + 1e9)); });
  await page.goto(base + q);
  await page.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 30000 });
  await page.evaluate(() => document.getElementById('dlg').classList.remove('on'));
  await page.waitForTimeout(2000);
  return { ctx, page, errs, shot: n => page.screenshot({ path: path.join(outDir, n + '.png') }) };
}
// マス k の足元の画面上の位置（fixed.js と同じ式）
const cellXY = (page, k) => page.evaluate(async k => { const F = await import('/fixed.js'); const p = F.toPic(k), f = F.fit(innerWidth, innerHeight); return { x: p.x * f.s + f.dx, y: p.y * f.s + f.dy }; }, k);

// 1) 昔の島（種ごとに形が違う 26×26）に建てていた島：読み込み（偽のサーバーも本物と同じく migrateBlds）で固定の島の草地へ移り、絵の外に建物が出ない
const OLD = [{ t: 'hut', k: G.HOME }];
for (let i = 0; OLD.length < 24; i++) OLD.push({ t: ['house', 'farm', 'lumber', 'tower', 'store', 'wall'][i % 6], k: (5 + (i * 7) % 17) * G.N + 4 + (i * 11) % 18 });
me.st.blds = JSON.parse(JSON.stringify(OLD));
{
  const off0 = OLD.filter(b => !F.buildable(b.k)).length;
  log(`[情報] 昔の島の建物 ${OLD.length} 棟のうち、絵の草地の外にある建物 ${off0} 棟（移し替え前）`);
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  check('旗なしで固定の絵が標準（#fx が出ている）', await page.evaluate(() => { const c = document.getElementById('fx'); return !!c && getComputedStyle(c).pointerEvents === 'auto'; }));
  await shot('home');
  const now = me.st.blds;
  check('読み込みで全部の建物が絵の草地（マスク）へ移る。数は減らない・重ならない', off0 > 0 && now.length === OLD.length && now.every(b => F.buildable(b.k)) && new Set(now.map(b => b.k)).size === now.length, `（${off0} 棟 → ${now.filter(b => !F.buildable(b.k)).length} 棟）`);
  check('草地にあった建物は動かない', OLD.filter(b => F.buildable(b.k)).every(b => now.some(x => x.k === b.k && x.t === b.t)));
  const note = await page.evaluate(() => { const n = document.getElementById('fxNote'); return n && !n.hidden ? n.textContent : ''; });
  check('「島の外の建物」の案内は出ない', !/島の外の建物/.test(note), note);
  // 移した建物をタップするとカードが出る（絵の範囲で選べる）
  const mid = k => { const q = F.picToScreen(F.fit(390, 844), F.toPic(k).x, F.toPic(k).y); return q.x > 60 && q.x < 330 && q.y > 380 && q.y < 680; }; // 上の表示・下のメニューにかからない所
  const mv = now.find((b, i) => b.k !== OLD[i].k && b.t !== 'wall' && mid(b.k) && !now.some(x => x !== b && Math.abs(F.toPic(x.k).x - F.toPic(b.k).x) < 60 && F.toPic(x.k).y - F.toPic(b.k).y > 0 && F.toPic(x.k).y - F.toPic(b.k).y < 100)), mp = await cellXY(page, mv.k);
  await page.touchscreen.tap(mp.x, mp.y - 10); await page.waitForTimeout(600);
  check('移した建物をタップでカードが出る', await page.evaluate(n => !document.getElementById('card').hidden && document.getElementById('card').textContent.includes(n), G.BD[mv.t].n), `（${mv.t} k=${mv.k}）`);
  await page.evaluate(() => document.querySelector('#card .x')?.click()); await page.waitForTimeout(300);
  // 木のマスをタップすると採取する（gather を送り、木が増え、取れた量と残りが文字で出る）
  // 上の表示・下のメニューに隠れず、手前の建物の絵にもかからない、残りのある木のマス
  const onScreen = k => { const p = F.toPic(k), q = F.picToScreen(F.fit(390, 844), p.x, p.y); return q.x > 30 && q.x < 360 && q.y > 300 && q.y < 680; };
  const hidden = k => me.st.blds.some(b => F.inGrid(b.k) && Math.abs(F.toPic(b.k).x - F.toPic(k).x) < 120 && F.toPic(b.k).y - F.toPic(k).y > -20 && F.toPic(b.k).y - F.toPic(k).y < 200);
  const T0 = G.genIsland(me.st.seed), rk = [...Array(G.N * G.N).keys()].find(k => F.inGrid(k) && onScreen(k) && T0[k] === 'forest' && G.amt(me.st, T0, k, Date.now()) > 0 && G.isOpen(me.st, k) && !hidden(k));
  let gathered = 0; page.on('request', r => { if (r.url().includes('/functions/v1/island') && /"act":"gather"/.test(r.postData() || '')) gathered++; });
  const w0 = me.st.r.w, a0 = G.amt(me.st, T0, rk, Date.now()), hud0 = await page.evaluate(() => document.getElementById('hw')?.textContent.replace(/,/g, ''));
  const rp = await cellXY(page, rk); await page.touchscreen.tap(rp.x, rp.y); await page.waitForTimeout(250);
  const pop = await page.evaluate(() => [...document.querySelectorAll('.pop')].map(e => e.textContent).join(' '));
  const hudT = await page.evaluate(() => document.getElementById('hw')?.textContent.replace(/,/g, ''));
  check('木をタップすると、取れた量と残りが文字で出る', pop.includes('+1木') && pop.includes('のこり' + (a0 - 1)), pop);
  await page.waitForTimeout(1800);
  check('木をタップすると gather を送り、木が増える（残りが1減る）', gathered >= 1 && me.st.r.w === w0 + 1 && G.amt(me.st, T0, rk, Date.now()) === a0 - 1, `（k=${rk} 送信${gathered} 木 ${w0}→${me.st.r.w}）`);
  const hud1 = await page.evaluate(() => document.getElementById('hw')?.textContent.replace(/,/g, ''));
  check('上の表示の木の数も、タップですぐ1増え、返事の後もサーバーの値以上', Number(hudT) >= Number(hud0) + 1 && Number(hud1) >= me.st.r.w, `（${hud0}→${hudT}→${hud1}、サーバー ${me.st.r.w}）`);
  check('画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 2) 較正用の格子
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '?grid=1');
  await shot('grid'); check('格子の表示：画面のエラーなし', errs.length === 0, errs.join(' / ')); await ctx.close();
}
// 3) 目標の絵に近い並べ方：描く順・タップ・建設
me.st.blds = JSON.parse(JSON.stringify(DEMO));
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  await shot('demo');
  // 建物をタップ：屋根のあたり（足元より上）を押しても、その建物のカードが出る
  const h = await cellXY(page, 402); await page.touchscreen.tap(h.x, h.y - 25); await page.waitForTimeout(600);
  check('建物（家）の屋根をタップでカードが出る', await page.evaluate(() => !document.getElementById('card').hidden && /家/.test(document.getElementById('card').textContent)));
  await shot('card');
  await page.evaluate(() => document.querySelector('#card .x')?.click()); await page.waitForTimeout(300);
  // 建設：メニュー → 家 → マスクの外（海）をタップすると置けない、草地のマスなら置ける → 置く
  await page.click('[data-go="build"]'); await page.waitForTimeout(700);
  await page.click('[data-act="pick"][data-v="house"]'); await page.waitForTimeout(500);
  const sea = await cellXY(page, 351 - 5 * 26 - 6); await page.touchscreen.tap(sea.x, sea.y); await page.waitForTimeout(300); // 格子の左上の浜（海。rules.js の ISLE の S）
  check('マスクの外は置けない', await page.evaluate(() => document.getElementById('pbGo').disabled), await page.evaluate(() => document.getElementById('pbHint').textContent));
  await shot('place-ng');
  // 置く場所：絵の草地（マスク）で、ルールでも置けるマスのうち島の真ん中に近いもの（見えない3Dの地形の木・岩のマスはルールで置けない）
  const T = G.genIsland(me.st.seed), K = [...Array(G.N * G.N).keys()].filter(k => F.buildable(k) && S.canPlace(me.st, T, k, 'house', Date.now()).ok).sort((a, b) => G.dist(a) - G.dist(b))[0];
  log(`[情報] 絵の草地 ${[...Array(G.N * G.N).keys()].filter(F.buildable).length} マスのうち、ルールでも今置けるのは ${[...Array(G.N * G.N).keys()].filter(k => F.buildable(k) && S.canPlace(me.st, T, k, 'house', Date.now()).ok).length} マス`);
  const g = await cellXY(page, K); await page.touchscreen.tap(g.x, g.y); await page.waitForTimeout(300);
  check('草地のマスは置ける', await page.evaluate(() => !document.getElementById('pbGo').disabled), await page.evaluate(() => document.getElementById('pbHint').textContent));
  await shot('place-ok');
  const n0 = me.st.blds.length;
  await page.click('#pbGo'); await page.waitForTimeout(1200);
  check('置くと建物が増え、建設の帯が閉じる', me.st.blds.length === n0 + 1 && me.st.blds.at(-1).k === K && await page.evaluate(() => document.getElementById('placebar').hidden));
  await shot('built');
  // 壊す：カードから
  await page.touchscreen.tap(g.x, g.y); await page.waitForTimeout(500);
  await page.evaluate(() => document.querySelector('#card [data-c="del"], #card button[data-act="del"]')?.click());
  await page.waitForTimeout(300);
  const dlgOn = await page.evaluate(() => document.getElementById('dlg').classList.contains('on'));
  if (dlgOn) { await page.evaluate(() => document.getElementById('dB').lastChild.click()); await page.waitForTimeout(1000); }
  check('カードから壊すと建物が減る', dlgOn && me.st.blds.length === n0, `（確認の小窓:${dlgOn}）`);
  check('demo：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 4) 横長
{
  const { ctx, errs, shot } = await open({ width: 844, height: 390 }, '');
  await shot('wide'); check('横長：画面のエラーなし', errs.length === 0, errs.join(' / ')); await ctx.close();
}
// 5) ?view=3d は今の3D（#fx を作らない）
{
  const { ctx, page, errs } = await open({ width: 390, height: 844 }, '?view=3d');
  check('?view=3d は今の3Dのまま', await page.evaluate(() => !document.getElementById('fx'))); check('3D：画面のエラーなし', errs.length === 0, errs.join(' / ')); await ctx.close();
}
// 6) 背景の絵が読めない時は3Dに戻る
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
  await page.route('**/island_empty.jpg', r => r.abort());
  await page.route('**/functions/v1/island', async r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); });
  await page.goto(base); await page.waitForTimeout(3000);
  check('背景が読めない時は #fx を外して3Dに戻る', await page.evaluate(() => !document.getElementById('fx'))); await ctx.close();
}
// 8) 景色の動き：水のきらめき・雲の影・カモメ・旗が動く。動きを減らす設定では止まる。描画回数
const frameDiff = page => page.evaluate(async () => {
  const c = document.getElementById('fx'), x = c.getContext('2d'), grab = () => x.getImageData(0, 0, c.width, c.height).data;
  const a = grab(); await new Promise(r => setTimeout(r, 700)); const b = grab(); let n = 0;
  for (let i = 0; i < a.length; i += 16) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) n++;
  return n;
});
// 描画の回数：#fx に止まった絵（still）を全面で写した回数＝描き直したコマ数と、2D の drawImage の呼び出し数（1秒あたり）
const draws = (page, ms = 2000) => page.evaluate(ms => new Promise(res => {
  const P = CanvasRenderingContext2D.prototype, orig = P.drawImage; let all = 0, blit = 0, raf = 0, on = true;
  P.drawImage = function (src, ...a) { all++; if (this.canvas.id === 'fx' && src instanceof HTMLCanvasElement && src.width === this.canvas.width) blit++; return orig.call(this, src, ...a); };
  const f = () => { raf++; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
  setTimeout(() => { on = false; P.drawImage = orig; const s = ms / 1000; res({ blit: Math.round(blit / s), all: Math.round(all / s), raf: Math.round(raf / s) }); }, ms);
}), ms);
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  const d = await frameDiff(page); check('景色が動く（0.7秒で画面の点が変わる）', d > 50, `（変わった点 ${d}）`);
  const dm = await draws(page); log('[情報] 景色が動く時（1秒あたり）', `描き直したコマ ${dm.blit}・drawImage ${dm.all}・画面のコマ(rAF) ${dm.raf}`);
  check('景色の動きは 30fps まで', dm.blit <= 32, `（${dm.blit}）`);
  // 建物を置く場面（置く前の揺れ）も 30fps まで
  await page.click('[data-go="build"]'); await page.waitForTimeout(700); await page.click('[data-act="pick"][data-v="house"]'); await page.waitForTimeout(400);
  const hp = await cellXY(page, 351 + 26); await page.touchscreen.tap(hp.x, hp.y); await page.waitForTimeout(300);
  const dp = await draws(page); log('[情報] 置く前の揺れの時（1秒あたり）', `描き直したコマ ${dp.blit}・drawImage ${dp.all}`);
  check('置く前の揺れも 30fps まで', dp.blit <= 32 && dp.blit > 0, `（${dp.blit}）`);
  await page.click('#pbNo'); await page.waitForTimeout(300);
  await shot('motion-a'); await page.waitForTimeout(1500); await shot('motion-b');
  check('景色の動き：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
{
  const { ctx, page, errs } = await open({ width: 390, height: 844 }, '', true);
  const d = await frameDiff(page); check('動きを減らす設定では景色が止まる', d === 0, `（変わった点 ${d}）`);
  const dc = await draws(page, 1500); check('動きを減らす設定では何も描き直さない', dc.all === 0, `（drawImage ${dc.all}/秒）`);
  check('動きを減らす設定：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 9) 標準（旗なし）の経路で、画面の開閉と戦闘の出入り：戦闘中は #fx が隠れて絵の島の戦闘（#bfx）が最前面、戻ると #fx が戻る
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  const top = () => page.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return e ? e.id || e.tagName : ''; });
  const fxShown = () => page.evaluate(() => getComputedStyle(document.getElementById('fx')).display !== 'none');
  for (const go of ['build', 'sortie']) {
    await page.click(`[data-go="${go}"]`); await page.waitForTimeout(600);
    const on = await page.evaluate(() => !document.getElementById('scr').hidden);
    await page.evaluate(() => document.getElementById('scrBack').click()); await page.waitForTimeout(500);
    check(`標準：${go} の画面を開いて閉じると島の絵に戻る`, on && await page.evaluate(() => document.getElementById('scr').hidden) && await top() === 'fx');
  }
  await page.evaluate(() => document.body.classList.add('battle'));
  const hid = !(await fxShown()); await page.evaluate(() => document.body.classList.remove('battle'));
  check('body.battle の付け外しで #fx が隠れる・戻る', hid && await fxShown());
  await page.evaluate(async () => {
    const g = await import('/game.js'), v = await import('/battle-view.js');
    window.__bv = v; window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to: 'b07b07b0-0000-4000-8000-000000000002', name: '上位の島', fixed: true });
  });
  await page.waitForFunction(() => window.__bv.openBattle.last && document.getElementById('btLoad').hidden, null, { timeout: 30000 }); await page.waitForTimeout(1500);
  const inB = { fx: await fxShown(), top: await top(), note: await page.evaluate(() => { const n = document.getElementById('fxNote'); return !!n && getComputedStyle(n).display !== 'none'; }) };
  check('標準：戦闘中は #fx と案内が隠れ、最前面は絵の島の戦闘（#bfx）', !inB.fx && !inB.note && inB.top === 'bfx', JSON.stringify(inB));
  await shot('battle');
  await page.evaluate(() => { const q = document.getElementById('btQuit'); q.click(); q.click(); });
  await page.waitForFunction(() => !document.getElementById('btRes').hidden, null, { timeout: 20000 }); await page.waitForTimeout(800);
  await page.evaluate(() => document.getElementById('btBack').click()); await page.waitForTimeout(1500);
  check('標準：戦闘から戻ると #fx が戻り最前面', !(await page.evaluate(() => document.body.classList.contains('battle'))) && await fxShown() && await top() === 'fx');
  await shot('after-battle');
  check('標準の戦闘の出入り：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 7) 建物の絵が1枚でも読めない時も3Dに戻る（建物が消えたままタップだけ効く状態にしない）
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage();
  await page.route('**/assets/fixed/b/well.webp', r => r.abort());
  await page.route('**/functions/v1/island', async r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); });
  await page.addInitScript(() => { localStorage.setItem('massara-cred-v1', JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' })); });
  await page.goto(base); await page.waitForTimeout(3000);
  check('建物の絵が1枚読めない時は #fx を外して3Dに戻る', await page.evaluate(() => !document.getElementById('fx') && !document.getElementById('fxNote'))); await ctx.close();
}
// 10) 操作：ドラッグで動かす・ピンチとホイールで拡大・動かした後のタップ・ドラッグとタップの見分け・弾み・建設の置き場所・動きを減らす設定
const camOf = page => page.evaluate(() => { const [s, dx, dy, z] = document.getElementById('fx').dataset.cam.split(',').map(Number); return { s, dx, dy, z }; });
const popOf = page => page.evaluate(() => document.getElementById('fx').dataset.pop);
const insetsOf = page => page.evaluate(() => { const r = id => { const e = document.getElementById(id); return e && !e.hidden ? e.getBoundingClientRect() : null; }; return { top: Math.max(0, ...['hud', 'placetop'].map(r).filter(Boolean).map(x => x.bottom)), bottom: Math.max(0, ...['nav', 'placebar'].map(r).filter(Boolean).map(x => innerHeight - x.top)) }; });
const touch = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
// 1本指でドラッグ：from → to を steps 回に分けて動かす。hold ms 止めてから離す（0 なら勢いのまま離す＝慣性）
async function drag(cdp, page, [x0, y0], [x1, y1], { steps = 8, hold = 150 } = {}) {
  await touch(cdp, 'touchStart', [[x0, y0]]);
  for (let i = 1; i <= steps; i++) { await touch(cdp, 'touchMove', [[x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps]]); await page.waitForTimeout(16); }
  if (hold) await page.waitForTimeout(hold);
  await touch(cdp, 'touchEnd', []);
}
const cardOn = (page, name) => page.evaluate(n => { const c = document.getElementById('card'); return !c.hidden && c.textContent.includes(n); }, name);
const closeCard = page => page.evaluate(() => document.querySelector('#card .x')?.click());
me.st.blds = JSON.parse(JSON.stringify(DEMO));
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  const cdp = await ctx.newCDPSession(page), ins = await insetsOf(page);
  const c0 = await camOf(page);
  check('はじめは 1.0 倍', c0.z === 1, JSON.stringify(c0));
  // ホイールで拡大：カーソルの下の絵の点が動かない
  const at = { x: 250, y: 500 }, p0 = F.screenToPic(c0, at.x, at.y);
  await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -300); await page.waitForTimeout(300);
  const c1 = await camOf(page), p1 = F.screenToPic(c1, at.x, at.y);
  check('ホイールで拡大（カーソルの下の絵の点は動かない）', c1.z > 1.2 && c1.z < 1.8 && Math.hypot(p0.x - p1.x, p0.y - p1.y) < 1.5, `（倍率 ${c1.z}・ずれ ${Math.hypot(p0.x - p1.x, p0.y - p1.y).toFixed(2)}）`);
  await page.mouse.wheel(0, -3000); await page.waitForTimeout(300);
  check('拡大は 1.8 倍まで', (await camOf(page)).z === 1.8);
  await page.mouse.wheel(0, 9000); await page.waitForTimeout(300);
  check('縮小は 1.0 倍まで', (await camOf(page)).z === 1);
  // ピンチ：2本指の間隔を広げると拡大し、中心の下の絵の点が動かない
  const cs = await camOf(page), pc = F.screenToPic(cs, 195, 450);
  await touch(cdp, 'touchStart', [[165, 450], [225, 450]]);
  for (let i = 1; i <= 8; i++) { await touch(cdp, 'touchMove', [[165 - 6 * i, 450], [225 + 6 * i, 450]]); await page.waitForTimeout(16); }
  await touch(cdp, 'touchEnd', []); await page.waitForTimeout(300);
  const cp = await camOf(page), pp = F.screenToPic(cp, 195, 450);
  check('ピンチで拡大（2本指の中心の下の絵の点は動かない）', cp.z > 1.5 && cp.z <= 1.8 && Math.hypot(pc.x - pp.x, pc.y - pp.y) < 2, `（倍率 ${cp.z}）`);
  check('ピンチの後で建物のカードは出ない', await page.evaluate(() => document.getElementById('card').hidden));
  // ドラッグで動く：上下・左右に思い切り引いても、絵の端が帯・メニューの縁で止まる
  const free = { y0: Math.ceil(ins.top) + 30, y1: Math.floor(844 - ins.bottom) - 30 }; // 帯・メニューの上ではなく、絵のある所から始める
  for (const [from, to, name, edge] of [[[40, free.y0], [350, free.y1], '右下へ', c => Math.abs(c.dx) < .5 && Math.abs(c.dy - ins.top) < .5], [[350, free.y1], [40, free.y0], '左上へ', c => Math.abs(c.dx + F.FIX.iw * c.s - 390) < .5 && Math.abs(c.dy + F.FIX.ih * c.s - (844 - ins.bottom)) < .5]]) {
    for (let i = 0; i < 4; i++) { await drag(cdp, page, from, to, { steps: 10, hold: 200 }); await page.waitForTimeout(100); }
    const c = await camOf(page), pw = F.FIX.iw * c.s, ph = F.FIX.ih * c.s;
    check(`ドラッグ（${name}）：絵の端がちょうど画面・帯・メニューの縁で止まる`, edge(c) && c.dx <= .5 && c.dx + pw >= 390 - .5 && c.dy <= ins.top + .5 && c.dy + ph >= 844 - ins.bottom - .5, `（dx ${c.dx.toFixed(1)}・dy ${c.dy.toFixed(1)}・帯 ${ins.top.toFixed(0)}・メニュー ${ins.bottom.toFixed(0)}）`);
  }
  await shot('zoom-corner');
  // 動かした・拡大した状態でのタップ：描かれている建物の屋根を押すと、その建物のカードが出る（画面→絵→マスの変換）
  await page.mouse.move(195, 450); await page.mouse.wheel(0, 9000); await page.waitForTimeout(200); await page.mouse.wheel(0, -500); await page.waitForTimeout(300);
  { const q = F.picToScreen(await camOf(page), F.toPic(351).x, F.toPic(351).y); const dx = Math.max(-150, Math.min(150, 195 - q.x + 25)), dy = Math.max(-150, Math.min(150, 450 - q.y + 20)); await drag(cdp, page, [195, 450], [195 + dx, 450 + dy], { hold: 200 }); await page.waitForTimeout(300); } // 島の真ん中あたりが見える所まで動かす（これも操作の確認）
  const cz = await camOf(page); log('[情報] 拡大・移動後の見え方', JSON.stringify(cz));
  await shot('zoom-pan');
  const roof = k => { const q = F.picToScreen(cz, F.toPic(k).x, F.toPic(k).y); return { x: q.x, y: q.y - F.FIX.th * cz.s * 1.0 }; };
  let hit = 0, tried = 0;
  for (const b of DEMO.filter(b => ['hut', 'tower', 'house', 'barracks', 'store'].includes(b.t))) {
    const r = roof(b.k); if (r.x < 20 || r.x > 370 || r.y < ins.top + 10 || r.y > 844 - ins.bottom - 10) continue;
    // 手前の建物と重ならない（足元の真上に別の建物が描かれていない）ものだけ
    if (DEMO.some(o => o !== b && F.toPic(o.k).y > F.toPic(b.k).y && Math.abs(F.toPic(o.k).x - F.toPic(b.k).x) < 150 && F.toPic(o.k).y - F.toPic(b.k).y < 180)) continue;
    tried++; await page.touchscreen.tap(r.x, r.y); await page.waitForTimeout(500);
    if (await cardOn(page, G.BD[b.t].n)) hit++; else log('[情報] 外れ', b.t, b.k, JSON.stringify(r));
    await closeCard(page); await page.waitForTimeout(250);
  }
  check('動かした・拡大した後も、見えている建物を押すとその建物のカードが出る', tried >= 2 && hit === tried, `（${hit}/${tried}）`);
  // ドラッグとタップの見分け：建物の上から始めてドラッグして離しても、カードは出ない。8px 未満のずれのタップなら出る
  const tb = DEMO.filter(b => { const r = roof(b.k); return r.x > 60 && r.x < 330 && r.y > ins.top + 40 && r.y < 700; })[0], tr = roof(tb.k);
  await drag(cdp, page, [tr.x, tr.y], [tr.x + 30, tr.y + 25], { steps: 5, hold: 200 }); await page.waitForTimeout(400);
  check('建物の上からドラッグして離しても、建物は選ばれない', await page.evaluate(() => document.getElementById('card').hidden));
  const cb = await camOf(page), tr2 = F.picToScreen(cb, F.toPic(tb.k).x, F.toPic(tb.k).y - F.FIX.th * 1.0);
  await touch(cdp, 'touchStart', [[tr2.x, tr2.y]]); await touch(cdp, 'touchMove', [[tr2.x + 4, tr2.y + 3]]); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(500);
  check('8px 未満のずれで離したらタップ（建物のカードが出る）', await cardOn(page, G.BD[tb.t].n), `（${tb.t}）`);
  // 弾み：タップした建物が 0.2 秒だけ弾む（#fx の data-pop）
  await closeCard(page); await page.waitForTimeout(500);
  const cpop = await camOf(page), pq = F.picToScreen(cpop, F.toPic(tb.k).x, F.toPic(tb.k).y - F.FIX.th * 1.0);
  await page.touchscreen.tap(pq.x, pq.y); await page.waitForTimeout(70); const during = await popOf(page); await shot('pop');
  await page.waitForTimeout(450); const after = await popOf(page);
  check('建物をタップすると弾み、0.2 秒ほどで止まる', during === String(tb.k) && after === '', `（途中 ${during}・あと '${after}'）`);
  check('操作：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 慣性：勢いをつけて離すと滑って止まる（動きを減らす設定では滑らない）
for (const reduced of [false, true]) {
  const { ctx, page, errs } = await open({ width: 390, height: 844 }, '', reduced);
  const cdp = await ctx.newCDPSession(page);
  await page.mouse.move(195, 450); await page.mouse.wheel(0, -600); await page.waitForTimeout(300); // 先に拡大（動ける余地を作る）
  await drag(cdp, page, [195, 300], [195, 520], { steps: 5, hold: 0 }); const a = await camOf(page); await page.waitForTimeout(500); const b = await camOf(page); await page.waitForTimeout(1500); const c = await camOf(page); await page.waitForTimeout(400); const d = await camOf(page);
  if (!reduced) check('勢いをつけて離すと、慣性で少し滑って止まる', Math.abs(b.dy - a.dy) > 10 && c.dy === d.dy, `（離した時 ${a.dy.toFixed(0)} → 0.5秒後 ${b.dy.toFixed(0)} → 止まった ${c.dy.toFixed(0)}）`);
  else check('動きを減らす設定では慣性で滑らない', b.dy === a.dy && c.dy === a.dy, `（${a.dy.toFixed(0)} → ${c.dy.toFixed(0)}）`);
  if (reduced) { // 弾みも出ない
    me.st.blds = JSON.parse(JSON.stringify(DEMO)); const cc = await camOf(page), q = F.picToScreen(cc, F.toPic(402).x, F.toPic(402).y - F.FIX.th * 1.0);
    if (q.y > 150 && q.y < 700 && q.x > 20 && q.x < 370) { await page.touchscreen.tap(q.x, q.y); await page.waitForTimeout(60); check('動きを減らす設定では建物が弾まない', await popOf(page) === ''); }
  }
  check(`慣性（${reduced ? '動き減らす' : '通常'}）：画面のエラーなし`, errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 滑っている最中に指で止めた時、その指を離してもタップにならない（建物のカードが開かない）
{
  me.st.blds = JSON.parse(JSON.stringify(DEMO));
  const { ctx, page, errs } = await open({ width: 390, height: 844 }, '');
  const cdp = await ctx.newCDPSession(page), ins = await insetsOf(page);
  await page.mouse.move(195, 450); await page.mouse.wheel(0, -500); await page.waitForTimeout(300);
  { const q = F.picToScreen(await camOf(page), F.toPic(351).x, F.toPic(351).y); const dx = Math.max(-150, Math.min(150, 195 - q.x + 25)), dy = Math.max(-150, Math.min(150, 450 - q.y + 20)); await drag(cdp, page, [195, 450], [195 + dx, 450 + dy], { hold: 200 }); await page.waitForTimeout(300); }
  const c0 = await camOf(page), up = c0.dy - (844 - ins.bottom - F.FIX.ih * c0.s) > ins.top - c0.dy; // 上下の余裕が大きい向きへ（端で止まって滑らない事を避ける）
  await drag(cdp, page, [195, up ? 520 : 300], [195, up ? 300 : 520], { steps: 5, hold: 0 }); // 勢いをつけて離す
  const a = await camOf(page); await page.waitForTimeout(40); const b = await camOf(page);
  const roofOf = (c, k) => { const q = F.picToScreen(c, F.toPic(k).x, F.toPic(k).y - F.FIX.th * c.s * 1.0); return q; };
  const tb = DEMO.find(d => { const r = roofOf(b, d.k); return r.x > 90 && r.x < 300 && r.y > ins.top + 60 && r.y < 650; }), r = roofOf(b, tb.k);
  await touch(cdp, 'touchStart', [[r.x, r.y]]); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(500);
  check('滑っている最中に止めた指のタップでは、建物のカードが開かない', Math.abs(b.dy - a.dy) > .5 && await page.evaluate(() => document.getElementById('card').hidden), `（滑り中 ${a.dy.toFixed(1)} → ${b.dy.toFixed(1)}・建物 ${tb.t}）`);
  await page.waitForTimeout(800); const r2 = roofOf(await camOf(page), tb.k);
  await page.touchscreen.tap(r2.x, r2.y); await page.waitForTimeout(500);
  check('止まった後の同じ建物のタップはカードが開く', await cardOn(page, G.BD[tb.t].n));
  check('滑り中のタップ：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 建設の置き場所：置ける草地が緑の薄い光、指を動かすと建物の薄い絵がマスについてくる、離しても勝手には建たない（「置く」で建つ）
{
  const { ctx, page, errs, shot } = await open({ width: 390, height: 844 }, '');
  const cdp = await ctx.newCDPSession(page);
  await page.click('[data-go="build"]'); await page.waitForTimeout(700); await page.click('[data-act="pick"][data-v="house"]'); await page.waitForTimeout(600);
  await shot('place-cells');
  const T = G.genIsland(me.st.seed), ok = k => F.buildable(k) && S.canPlace(me.st, T, k, 'house', Date.now()).ok;
  const cells = [...Array(G.N * G.N).keys()].filter(ok).sort((a, b) => G.dist(a) - G.dist(b)), A = cells[0], B = cells.find(k => k !== A && Math.abs(F.toPic(k).x - F.toPic(A).x) > 60);
  const ins = await insetsOf(page), cm = await camOf(page);
  check('建設中は帯の高さを読み直す（上の資源の帯が消え、建設の帯が出る）', ins.top < 100 && ins.bottom > 50, JSON.stringify(ins));
  const sA = F.picToScreen(cm, F.toPic(A).x, F.toPic(A).y), sB = F.picToScreen(cm, F.toPic(B).x, F.toPic(B).y), sea = F.picToScreen(cm, F.toPic(351 - 6 * 26 - 6).x, F.toPic(351 - 6 * 26 - 6).y);
  const n0 = me.st.blds.length;
  await drag(cdp, page, [sA.x, sA.y], [sB.x, sB.y], { steps: 6, hold: 100 }); await page.waitForTimeout(300);
  check('指を動かして離すと、置き場所がそのマスに決まる（置ける）', await page.evaluate(() => !document.getElementById('pbGo').disabled), await page.evaluate(() => document.getElementById('pbHint').textContent));
  await shot('place-drag');
  await drag(cdp, page, [sB.x, sB.y], [sea.x, sea.y], { steps: 6, hold: 100 }); await page.waitForTimeout(300);
  check('置けない所（海）で離すと置けない・赤い印', await page.evaluate(() => document.getElementById('pbGo').disabled), await page.evaluate(() => document.getElementById('pbHint').textContent));
  await shot('place-ng-x');
  check('離しただけでは建たない', me.st.blds.length === n0);
  await drag(cdp, page, [sea.x, sea.y], [sA.x, sA.y], { steps: 6, hold: 100 }); await page.waitForTimeout(300);
  await page.click('#pbGo'); await page.waitForTimeout(1200);
  check('「置く」でそのマスに建つ', me.st.blds.length === n0 + 1 && me.st.blds.at(-1).k === A, `（k=${me.st.blds.at(-1)?.k} 期待 ${A}）`);
  check('建設：画面のエラーなし', errs.length === 0, errs.slice(0, 3).join(' / ')); await ctx.close();
}
// 横長：拡大・移動しても左右は海の色でつながる
{
  const { ctx, page, errs, shot } = await open({ width: 844, height: 390 }, '');
  await page.mouse.move(422, 200); await page.mouse.wheel(0, -500); await page.waitForTimeout(400);
  const c = await camOf(page); await shot('wide-zoom');
  { const cdp = await ctx.newCDPSession(page), ins = await insetsOf(page); // 横長：メニューは右の縦並びなので下の余白は 0。絵の下端は画面の下まで来る
    for (let i = 0; i < 4; i++) { await drag(cdp, page, [422, 372], [422, Math.ceil(ins.top) + 14], { steps: 8, hold: 200 }); await page.waitForTimeout(100); }
    const e = await camOf(page); check('横長：上へ引くと絵の下端が画面の下で止まる（右の縦メニューを下の余白に数えない）', Math.abs(e.dy + F.FIX.ih * e.s - 390) < .5, `（下端 ${(e.dy + F.FIX.ih * e.s).toFixed(1)}・帯 ${ins.top.toFixed(0)}）`); }
  const px = await page.evaluate(() => { const cv = document.getElementById('fx'), x = cv.getContext('2d'), at = (px, py) => [...x.getImageData(Math.round(px * cv.width / innerWidth), Math.round(py * cv.height / innerHeight), 1, 1).data]; return [at(8, 100), at(836, 300)]; });
  check('横長：拡大しても左右は海の色（青）', c.z > 1.2 && px.every(([r, g, b]) => b > r + 40), JSON.stringify({ z: c.z, px }));
  check('横長：画面のエラーなし', errs.length === 0, errs.join(' / ')); await ctx.close();
}
await browser.close(); server.close();
// 比較画像：目標の絵 | 固定の絵（demo）| 較正の格子（高さをそろえて横に並べる）
execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
t,d,g,o=sys.argv[1:5]; ims=[Image.open(p).convert('RGB') for p in (t,d,g)]; H=1200
ims=[i.resize((round(i.width*H/i.height),H)) for i in ims]
W=sum(i.width for i in ims)+40; out=Image.new('RGB',(W,H),(20,29,56)); x=0
for i in ims: out.paste(i,(x,0)); x+=i.width+20
out.save(o)`, TARGET, path.join(outDir, 'demo.png'), path.join(outDir, 'grid.png'), path.join(outDir, 'compare.png')]);
log('比較画像', path.join(outDir, 'compare.png'));
fs.writeFileSync(path.join(outDir, 'log.txt'), report.join('\n') + '\n');
process.exit(bad ? 1 : 0);
