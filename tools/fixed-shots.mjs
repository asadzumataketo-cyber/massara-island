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
// 9) 標準（旗なし）の経路で、画面の開閉と戦闘の出入り：戦闘中は #fx が隠れて3Dの戦闘が最前面、戻ると #fx が戻る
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
    window.__bv = v; window.__bp = v.openBattle({ call: g.call, scene: g.scene, cam: g.cam, ctr: g.ctr, to: 'b07b07b0-0000-4000-8000-000000000002', name: '上位の島' });
  });
  await page.waitForFunction(() => window.__bv.openBattle.last, null, { timeout: 20000 }); await page.waitForTimeout(1500);
  const inB = { fx: await fxShown(), top: await top(), note: await page.evaluate(() => { const n = document.getElementById('fxNote'); return !!n && getComputedStyle(n).display !== 'none'; }) };
  check('標準：戦闘中は #fx と案内が隠れ、最前面は戦闘の3D', !inB.fx && !inB.note && inB.top !== 'fx', JSON.stringify(inB));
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
