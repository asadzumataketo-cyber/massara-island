// 戦闘も「絵の島」の上で行う画面（標準。?view=3d のホームと、絵が読めない時は battle-view.js の3Dの戦闘のまま）。
// 島の背景（ホームと同じ island_empty.jpg）の上に、建物の絵（assets/fixed/b/*.webp）・兵と隊長のスプライト・効果を、奥から手前の順に2D canvas で描く。
// 兵・隊長の絵は assets/characters/・assets/enemies/（ChatGPT 依頼文 B1・B2・B4）、効果の絵は assets/fx/（D）に置くと使う。
// 無ければ battle-art.js の仮の絵と、ここの仮の効果で動く。どの絵が届いているかは assets/battle-art.json の files に書く。
// 勝ち負けの計算は battle.js・battle-flow.js（サーバーと同じもの）。ここは描画と操作の記録だけで、状態には触らない。
// 決まりごと（座標・深さ順・向き・固定カメラ）は battle-fixed-geo.js、札・結果の画面は battle-hud.js（battle-view.js と共通）。
import { UNIT, summary } from './battle.js';
import { N, isLand } from './rules.js';
import { FIX, sprite, spriteKinds, picToScreen, screenToPic } from './fixed.js';
import { fxBudget } from './gfx.js';
import { put, go, quit, advance, ext, decline, clockLabel, deployTiles, QUIPS, energyAt } from './battle-flow.js';
import { TROOP, $, esc, capName, uName, ICON, showResult } from './battle-hud.js';
import { tilePos, picTile, drawOrder, faceOf, bldLook, sheetLayout, frameIndex, unitArt, artFiles, battleView, UNIT_PX, FRAME_S, neededArt, withTimeout, ART_WAIT_MS } from './battle-fixed-geo.js';
import { placeholderSheet, CAP_KINDS } from './battle-art.js';

const EXT_WAIT = 8000;  // 時計0で延長の返事を待つ長さ（ミリ秒）
const TAP_PX = 10;      // これより動いたらタップとして扱わない
const TW = FIX.tw, TH = FIX.th;
const cx = k => (k % N) * 100 + 50, cz = k => (k / N | 0) * 100 + 50;
const R = (a = 1) => (Math.random() - .5) * 2 * a;
const img = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
// 効果の絵（assets/fx/）の名前。届いていればコマ送りで使い、無ければ仮の効果
const FXSHEET = { boom: 'explosion', spark: 'spark', dust: 'dust', bolt: 'lightning_hit', slash: 'slash', fire: 'fire' };

/* ================= 描く側（舞台）：canvas ひとつ。状態は b を読むだけ ================= */
export function createStage({ b, T, reduced }) {
  const cv = document.createElement('canvas');
  cv.id = 'bfx'; cv.setAttribute('aria-label', '戦場の画面。光っている岸をタップして兵を出す');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:3;touch-action:none;display:block'; // #fx（ホーム）は戦闘中は隠れている。HUD（#bt）は z-index 8
  document.getElementById('c').after(cv);
  const g = cv.getContext('2d'), budget = fxBudget(reduced);
  const stage = { ok: false, el: cv, ready: null, art: {}, artWait: ART_WAIT_MS }; // artWait：確認用に変えられる
  let bg = null, W = 0, H = 0, dpr = 1, V = { s: 1, dx: 0, dy: 0 }, ins = { top: 70, bottom: 130 }, bgc = null, shakeT = 0, shakeA = 0, dead = false;
  const spr = {}, art = stage.art, ph = {}, dark = {}; // spr：建物の絵 / art：届いた兵・効果の絵（パス→画像）/ ph：仮の絵 / dark：暗くした建物の絵
  const bAt = new Map(b.blds.map((o, j) => [o.k, j]));
  const BV = b.blds.map(() => ({ shake: 0, fall: 0, dead: false, fire: 0, smoke: 0, hp: 0 }));
  BV.forEach((v, j) => { v.hp = b.blds[j].hp; });
  const UV = new Map(), ghosts = [], P = []; // 兵の見え方 / 倒れていく兵 / 粒（効果）
  let glow = { ks: [], c: '#ffd34d' }, mark = { k: -1, t: 0 };

  /* ---------- 読み込み：背景と建物の絵は全部必要（1枚でも読めなければ3Dへ戻す）。兵・効果の絵は届いている分だけ ---------- */
  stage.ready = (async () => {
    if (!g) return false;
    const kinds = spriteKinds(), [b0, ...ss] = await Promise.all([img(FIX.bg), ...kinds.map(t => img(sprite(t)))]);
    if (dead || !b0 || !ss.every(Boolean)) return false;
    bg = b0; kinds.forEach((t, i) => { spr[t] = ss[i]; });
    // 兵・効果の絵：出る種類だけ読む。ART_WAIT_MS 待ってもそろわなければ仮の絵で始め、読み終わった絵は次のコマから使う（止まっても戦闘は止まらない）
    const atk = [...TROOP.filter(u => b.left[u] > 0), ...(b.left.cap ? [b.left.cap] : [])], def = [...new Set(b.units.filter(u => u.side === 'def').map(u => u.u))];
    const loading = fetch('assets/battle-art.json').then(r => r.ok ? r.json() : null).catch(() => null)
      .then(man => Promise.all(neededArt(artFiles(man), atk, def).map(p => img(p).then(i => { if (i && !dead) art[p] = i; }))));
    await withTimeout(loading, stage.artWait, null);
    if (dead) return false;
    stage.ok = true; size();
    return true;
  })();

  /* ---------- 画面の大きさ：島全体が見える固定の見え方。背景は画面の大きさに一度だけ焼く ---------- */
  function insets() { // 上の表示と下の札が画面を隠している高さ
    const r = id => { const e = typeof id === 'string' ? document.querySelector(id) : id; if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); return q.height > 0 ? q : null; };
    const top = r('.bt-top'), hand = r('#btHand');
    return { top: Math.min(innerHeight * .4, top ? top.bottom + 26 : 70), bottom: Math.min(innerHeight * .4, hand ? innerHeight - hand.top + 8 : 130) };
  }
  function size() {
    if (!bg) return;
    dpr = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ins = insets(); V = battleView(W, H, T, ins);
    bakeBg();
  }
  // 背景：絵の上端・下端の色で海を延ばして画面全体を埋め、絵は画面の中に入る端を溶かして重ねる（絵が画面を覆えない縦長・横長でも継ぎ目を見せない）
  function bakeBg() {
    bgc = bgc || document.createElement('canvas'); bgc.width = cv.width; bgc.height = cv.height;
    const c = bgc.getContext('2d'), avg = (sy, sh) => { const t = document.createElement('canvas'); t.width = t.height = 1; const x = t.getContext('2d'); x.drawImage(bg, 0, sy, FIX.iw, sh, 0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return `rgb(${d[0]},${d[1]},${d[2]})`; };
    const x0 = V.dx * dpr, y0 = V.dy * dpr, w = FIX.iw * V.s * dpr, h = FIX.ih * V.s * dpr;
    const sea = c.createLinearGradient(0, y0, 0, y0 + h); sea.addColorStop(0, avg(0, 24)); sea.addColorStop(1, avg(FIX.ih - 24, 24));
    c.fillStyle = sea; c.fillRect(0, 0, bgc.width, bgc.height);
    const t = document.createElement('canvas'); t.width = bgc.width; t.height = bgc.height; const q = t.getContext('2d');
    q.imageSmoothingQuality = 'high'; q.drawImage(bg, x0, y0, w, h);
    const fade = 28 * dpr; // 絵の端が画面の内側にある向きだけ、端の帯を透明へ溶かす
    q.globalCompositeOperation = 'destination-in';
    const edge = (inside, ax, ay, bx, by) => { if (!inside) return; const m = q.createLinearGradient(ax, ay, bx, by); m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(1, '#000'); q.fillStyle = m; q.fillRect(0, 0, t.width, t.height); };
    edge(y0 > 1, 0, y0, 0, y0 + fade); edge(y0 + h < t.height - 1, 0, y0 + h, 0, y0 + h - fade);
    edge(x0 > 1, x0, 0, x0 + fade, 0); edge(x0 + w < t.width - 1, x0 + w, 0, x0 + w - fade, 0);
    c.drawImage(t, 0, 0);
  }
  stage.relayout = size;
  addEventListener('resize', size);

  /* ---------- 兵と隊長の絵：届いていれば本物、無ければ仮の絵（どちらも 横にコマを並べた1枚・右向き） ---------- */
  function sheetFor(kind, side, face) {
    const ok = im => im && sheetLayout(Math.round(im.width / im.height)) ? im : null;
    const dir = face > 0 ? 'right' : 'left', pa = unitArt(kind, side, dir);
    let im = pa && ok(art[pa]), flip = false;
    if (!im) { im = ok(art[unitArt(kind, side, 'right')]); flip = face < 0; } // 左向きの絵が無ければ右向きを反転
    if (!im) { const key = kind + side; im = ph[key] || (ph[key] = placeholderSheet(kind, side)); flip = face < 0; }
    return { im, lay: sheetLayout(Math.round(im.width / im.height)), flip };
  }
  // 建物の絵を壊れ具合（0〜.55）に合わせて暗くしたもの。6段に丸めて作りためる
  function darkened(kind, dim) {
    const i = spr[kind] || spr.hut, lv = Math.min(5, Math.round(dim / .55 * 5));
    if (!lv) return i;
    const key = kind + lv; if (dark[key]) return dark[key];
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.drawImage(i, 0, 0, 256, 256); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(28,14,10,${lv / 5 * .55})`; x.fillRect(0, 0, 256, 256);
    return (dark[key] = c);
  }

  /* ---------- 兵の見え方（b.units と対応）。位置は前のコマと今のコマの間をなめらかに ---------- */
  const unitSize = u => CAP_KINDS.includes(u) ? UNIT_PX.cap : UNIT_PX.troop;
  function sync() {
    const alive = new Set();
    for (const u of b.units) {
      alive.add(u.id);
      if (!UV.has(u.id)) { UV.set(u.id, { u: u.u, side: u.side, px: u.x, pz: u.z, x: u.x, z: u.z, face: u.side === 'atk' ? 1 : -1, hit: 0, atk: 9, ph: Math.random() * 6, moving: false, hp: u.hp }); if (u.side === 'atk') dust(u.x, u.z, 4, 20); }
    }
    for (const [id, v] of UV) if (!alive.has(id)) {
      ghosts.push({ ...v, t: 0 }); const p = tilePos(v.x, v.z);
      smoke(p.x, p.y - 16, 2, false); sparks(p.x, p.y - 22, 3, '#ffe9a8');
      UV.delete(id);
    }
  }
  stage.sync = sync;
  stage.posPrev = () => { for (const v of UV.values()) { v.px = v.x; v.pz = v.z; } };
  stage.posNow = () => { for (const u of b.units) { const v = UV.get(u.id); if (!v) continue; v.x = u.x; v.z = u.z; v.moving = v.x !== v.px || v.z !== v.pz; v.face = faceOf(v.face, v.x - v.px, v.z - v.pz); v.hp = u.hp; } };

  /* ---------- 粒（仮の効果）：絵の上の位置で持ち、決まった数だけ。動きを減らす設定では数を減らし、画面を揺らさない ---------- */
  const many = (n, f) => { const m = Math.max(n ? 1 : 0, Math.round(n * budget.mul)); for (let i = 0; i < m; i++) f(i, m); };
  const add = o => { if (P.length > 420) P.shift(); P.push({ vx: 0, vy: 0, s: 1, c: '#fff', age: 0, ...o }); };
  const sparks = (x, y, n, c = '#ffd77a', sp = 150) => many(n, () => add({ t: 'spark', x, y, vx: R(sp), vy: -40 - Math.random() * sp, life: .3 + Math.random() * .25, s: .8 + Math.random() * .6, c }));
  const smoke = (x, y, n, dark2, life = 1.5) => many(n, () => add({ t: 'smoke', x: x + R(8), y, vx: 8 + R(6), vy: -26 - Math.random() * 16, life: life + Math.random() * .6, s: .8 + Math.random() * .5, c: dark2 ? (Math.random() < .5 ? '#4d4741' : '#6a625a') : (Math.random() < .5 ? '#a39d95' : '#bdb7ae') }));
  function dust(bx, bz, n, r = 20) { const p = tilePos(bx, bz); many(n, (i, m) => { const a = i / m * 6.28 + Math.random(); add({ t: 'dust', x: p.x + Math.cos(a) * r * .4, y: p.y + TH * .18, vx: Math.cos(a) * r * 1.6, vy: Math.sin(a) * r * .7 - 6, life: .55 + Math.random() * .4, s: .7 + Math.random() * .6, c: Math.random() < .5 ? '#d9c39a' : '#c4ab80' }); }); }
  stage.shake = (a, t = .3) => { if (!budget.shake) return; shakeA = Math.max(shakeT > 0 ? shakeA : 0, a); shakeT = Math.max(shakeT, t); };
  const bldMid = k => { const p = tilePos(cx(k), cz(k)); return { x: p.x, y: p.y - 46 }; };

  // battle.js の b.fx（このコマの出来事）を粒にする。units：このコマに撃った兵がいれば、撃った所から相手へ矢・斬撃を描く
  stage.fx = () => {
    const hits = [];
    for (const x of b.fx) {
      const k = Math.min(N - 1, Math.max(0, x.z / 100 | 0)) * N + Math.min(N - 1, Math.max(0, x.x / 100 | 0)), onB = bAt.has(k) && x.x === cx(k) && x.z === cz(k), p = onB ? bldMid(k) : (q => ({ x: q.x, y: q.y - 22 }))(tilePos(x.x, x.z));
      if (x.t === 'hit') {
        hits.push({ ...x, px: p.x, py: p.y }); sparks(p.x, p.y, 3);
        if (onB) dust(x.x, x.z, 1, 14);
        for (const u of b.units) if (u.x === x.x && u.z === x.z) { const v = UV.get(u.id); if (v) v.hit = .14; }
      } else if (x.t === 'bolt') { hits.push({ ...x, px: p.x, py: p.y }); add({ t: 'bolt', x: p.x, y: p.y + 20, life: .2, r: Math.random() * 6 }); sparks(p.x, p.y, 7, '#fff6c8', 190); add({ t: 'boom', x: p.x, y: p.y + 10, life: .28, s: .6, c: '#bfe4ff' }); stage.shake(3, .15); }
      else if (x.t === 'boom') { const q = tilePos(x.x, x.z); add({ t: 'boom', x: q.x, y: q.y - 30, life: .55, s: 1.2, c: '#ffb04a' }); add({ t: 'boom', x: q.x, y: q.y - 26, life: .3, s: .7, c: '#fff2b0' }); sparks(q.x, q.y - 30, 6, '#ffc24a', 200); smoke(q.x, q.y - 20, 4, true); dust(x.x, x.z, 4, 34); stage.shake(5, .3); }
      else if (x.t === 'bird') add({ t: 'bird', x: p.x, y: p.y - 40, life: .9, r: Math.random() * 6 });
      else if (x.t === 'fuel_out') { const q = tilePos(x.x, x.z); smoke(q.x, q.y - 40, 3, true, 1.2); }
    }
    // 撃った兵：向きを相手へ、攻撃のコマを始め、矢（弓兵）や斬撃（近接）を飛ばす
    for (const u of b.units) {
      if (u.cd !== UNIT[u.u].cd) continue;
      const v = UV.get(u.id); if (!v) continue;
      let best = null, bd = 1e12; for (const h of hits) { const d = (h.x - u.x) ** 2 + (h.z - u.z) ** 2; if (d < bd) { bd = d; best = h; } }
      v.atk = 0; if (best) { v.face = faceOf(v.face, best.x - u.x, best.z - u.z); const p = tilePos(u.x, u.z), sz = unitSize(u.u); if (u.u === 'diana') add({ t: 'arrow', x: p.x, y: p.y - sz * .5, tx: best.px, ty: best.py, life: .24 }); else if (u.u !== 'jupiter') add({ t: 'slash', x: best.px, y: best.py, life: .2, r: Math.random() * 6 }); }
    }
  };
  stage.put = k => { dust(cx(k), cz(k), 6, 22); const p = tilePos(cx(k), cz(k)); sparks(p.x, p.y, 3, '#fff0c0', 80); };
  stage.mark = k => { mark = { k, t: 1.2 }; };
  stage.glow = (ks, c) => { glow = { ks, c }; };
  stage.party = () => { const x = FIX.ox + R(260), y = FIX.oy - 120 + R(260); many(10, (i, m) => { const a = i / m * 6.28, e = Math.random() * 40; add({ t: 'spark', x, y, vx: Math.cos(a) * (120 + e), vy: Math.sin(a) * (120 + e), life: .9 + Math.random() * .4, s: 1.6, c: i % 3 ? '#ffd96a' : '#fff6d8' }); }); add({ t: 'boom', x, y, life: .3, s: .5, c: '#ffe08a' }); };

  /* ---------- 座標：タップと、吹き出しの位置 ---------- */
  stage.toPic = (clientX, clientY) => { const r = cv.getBoundingClientRect(); return screenToPic(V, clientX - r.left, clientY - r.top); };
  stage.screenOf = (x, z, lift = 0) => { const p = tilePos(x, z); return picToScreen(V, p.x, p.y - lift); };
  stage.tileScreen = k => stage.screenOf(cx(k), cz(k));
  // 建物の絵の上に当たったか（手前の建物を先に。絵の外側の余白は除く）。壊れた建物は除く
  stage.bldAt = pt => {
    const w = TW * FIX.spr, order = drawOrder(b.blds.map((o, j) => ({ j, x: cx(o.k), z: cz(o.k) }))).reverse();
    for (const { j } of order) {
      const o = b.blds[j]; if (o.hp <= 0) continue;
      const p = tilePos(cx(o.k), cz(o.k)), top = p.y + TH * FIX.foot - w;
      if (pt.x > p.x - w * .3 && pt.x < p.x + w * .3 && pt.y > top + w * .25 && pt.y < top + w) return o.k;
    }
    return -1;
  };
  stage.tileAt = pt => picTile(pt.x, pt.y);

  /* ---------- 1コマ描く ---------- */
  const diamond = (p, w, h) => { g.beginPath(); g.moveTo(p.x, p.y - h); g.lineTo(p.x + w, p.y); g.lineTo(p.x, p.y + h); g.lineTo(p.x - w, p.y); g.closePath(); };
  function drawBld(j) {
    const o = b.blds[j], v = BV[j], p = tilePos(cx(o.k), cz(o.k)), w = TW * FIX.spr;
    let { scale, dim } = bldLook(o.hp, o.max);
    if (v.fall > 0) { const t = 1 - v.fall / .7; scale = 1 - .45 * (1 - (1 - t) ** 2); dim = .55 * t + .0; } // 崩れる：0.7秒で縮んで暗くなる
    const sx = v.shake > 0 ? Math.sin(v.shake * 90) * 3 * v.shake / .22 : 0, h = w * scale;
    g.drawImage(darkened(o.t, dim), p.x - w / 2 + sx, p.y + TH * FIX.foot - h, w, h);
    if (o.hp <= 0) for (let i = 0; i < 4; i++) { // 瓦礫
      const a = i * 1.7 + o.k, rx = p.x + Math.cos(a) * 26, ry = p.y + TH * .3 + Math.sin(a) * 9;
      g.fillStyle = i % 2 ? '#6f675e' : '#8f8578'; g.beginPath(); g.ellipse(rx, ry, 9 - i, 5, 0, 0, 6.3); g.fill();
    }
  }
  function drawUnit(v, now, a, ghost) {
    const x = ghost ? v.x : v.px + (v.x - v.px) * a, z = ghost ? v.z : v.pz + (v.z - v.pz) * a;
    const p = tilePos(x, z), cap = CAP_KINDS.includes(v.u), sz = cap ? UNIT_PX.cap : UNIT_PX.troop, air = UNIT[v.u].move === 'air';
    const sh = sheetFor(v.u, v.side, v.face), n = sh.im.width / sh.im.height | 0;
    let anim = 'idle', t = now / 1000 + v.ph;
    if (ghost) { anim = 'hurt'; t = v.t; } else if (v.hit > 0) { anim = 'hurt'; t = 0; } else if (v.atk < 4 * FRAME_S) { anim = 'attack'; t = v.atk; } else if (v.moving) { anim = 'walk'; t = v.ph / 14; }
    const fi = frameIndex(sh.lay, anim, t), fy = p.y + TH * .2, lift = air ? 30 + Math.sin(now / 240 + v.ph) * 3 : 0, up = ghost ? v.t * 14 : 0;
    g.globalAlpha = ghost ? Math.max(0, 1 - Math.max(0, v.t - .35) / .5) : 1;
    // 足元：影と、味方（赤・金）と守り（紺）の輪
    g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(p.x, fy, sz * .3, sz * .09, 0, 0, 6.3); g.fill();
    if (!ghost) { g.strokeStyle = v.side === 'atk' ? (cap ? '#f0d98c' : '#d8473f') : '#2c4277'; g.lineWidth = 3; g.globalAlpha = .85; g.beginPath(); g.ellipse(p.x, fy, sz * .33, sz * .11, 0, 0, 6.3); g.stroke(); g.globalAlpha = 1; }
    const hop = anim === 'walk' ? Math.abs(Math.sin(v.ph)) * 3 : 0;
    g.save(); g.translate(p.x, fy - lift - hop - up); if (sh.flip) g.scale(-1, 1);
    g.drawImage(sh.im, fi * sh.im.height, 0, sh.im.height, sh.im.height, -sz / 2, -sz * .94, sz, sz);
    g.restore(); g.globalAlpha = 1;
    return { x: p.x, y: fy - lift - sz * .98, sz };
  }
  function bar(x, y, w, r, c) { g.fillStyle = 'rgba(31,45,82,.85)'; g.fillRect(x - w / 2 - 1, y - 1, w + 2, 7); g.fillStyle = c; g.fillRect(x - w / 2, y, Math.max(1, w * r), 5); }
  function drawPart(s) {
    const t = s.age / s.life, a = 1 - t;
    switch (s.t) {
      case 'spark': { const sh = art['assets/fx/spark.png']; if (sh) { sheet(sh, t, s.x, s.y, 70 * s.s); break; } g.globalAlpha = a; g.strokeStyle = s.c; g.lineWidth = 3 * s.s; g.lineCap = 'round'; g.beginPath(); g.moveTo(s.x, s.y); g.lineTo(s.x - s.vx * .05, s.y - s.vy * .05); g.stroke(); break; }
      case 'boom': { const sh = art['assets/fx/explosion.png']; if (sh) { sheet(sh, t, s.x, s.y, 190 * s.s); break; } const r = s.s * (16 + t * 62) , gr = g.createRadialGradient(s.x, s.y, 0, s.x, s.y, r); gr.addColorStop(0, '#fff8d0'); gr.addColorStop(.45, s.c); gr.addColorStop(1, 'rgba(255,120,40,0)'); g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(s.x, s.y, r, 0, 6.3); g.fill(); break; }
      case 'smoke': g.globalAlpha = .6 * a; g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, s.s * (7 + t * 18), 0, 6.3); g.fill(); break;
      case 'fire': { g.globalAlpha = Math.min(1, a * 1.4); g.fillStyle = t < .4 ? '#ffd24a' : t < .75 ? '#ff8a1e' : '#c0301c'; const k = s.s * (8 * (1 - t) + 2); g.beginPath(); g.moveTo(s.x, s.y - k * 2); g.quadraticCurveTo(s.x + k, s.y, s.x, s.y + k * .6); g.quadraticCurveTo(s.x - k, s.y, s.x, s.y - k * 2); g.fill(); break; }
      case 'dust': { const sh = art['assets/fx/dust.png']; if (sh) { sheet(sh, t, s.x, s.y, 70 * s.s); break; } g.globalAlpha = .55 * a; g.fillStyle = s.c; g.beginPath(); g.ellipse(s.x, s.y, s.s * (6 + t * 14), s.s * (3 + t * 6), 0, 0, 6.3); g.fill(); break; }
      case 'debris': g.globalAlpha = a; g.fillStyle = s.c; g.save(); g.translate(s.x, s.y); g.rotate(s.age * 8); g.fillRect(-3 * s.s, -2 * s.s, 6 * s.s, 4 * s.s); g.restore(); break;
      case 'bolt': { const sh = art['assets/fx/lightning_hit.png']; if (sh) { sheet(sh, t, s.x, s.y - 40, 220); break; } g.globalAlpha = 1; g.lineJoin = 'round'; let x = s.x + 10, y = s.y - 460; g.beginPath(); g.moveTo(x, y); for (let i = 1; i <= 7; i++) { x = s.x + (i === 7 ? 0 : Math.sin(s.r * i * 3.1) * 26); y = s.y - 460 + i * 460 / 7; g.lineTo(x, y); } g.strokeStyle = '#bfe4ff'; g.lineWidth = 9; g.stroke(); g.strokeStyle = '#fffbe0'; g.lineWidth = 3.4; g.stroke(); break; }
      case 'arrow': { const u = Math.min(1, t), x = s.x + (s.tx - s.x) * u, y = s.y + (s.ty - s.y) * u - Math.sin(u * Math.PI) * 18, an = Math.atan2(s.ty - s.y, s.tx - s.x); g.save(); g.translate(x, y); g.rotate(an); g.strokeStyle = '#efe6c8'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(-14, 0); g.lineTo(5, 0); g.stroke(); g.fillStyle = '#c9ccd0'; g.beginPath(); g.moveTo(10, 0); g.lineTo(4, -3); g.lineTo(4, 3); g.fill(); g.restore(); break; }
      case 'slash': { const sh = art['assets/fx/slash.png']; if (sh) { sheet(sh, t, s.x, s.y, 80); break; } g.globalAlpha = a; g.strokeStyle = '#fff'; g.lineWidth = 4 * a + 1; g.lineCap = 'round'; g.beginPath(); g.arc(s.x, s.y, 18, s.r, s.r + 1.8 * (.4 + t)); g.stroke(); break; }
      case 'bird': g.globalAlpha = a; g.strokeStyle = '#4f8fe0'; g.lineWidth = 3; g.beginPath(); g.moveTo(s.x - 7 + t * 30, s.y - t * 30); g.lineTo(s.x + t * 30, s.y - 4 - t * 30 + Math.sin(t * 30) * 3); g.lineTo(s.x + 7 + t * 30, s.y - t * 30); g.stroke(); break;
    }
    g.globalAlpha = 1;
  }
  function sheet(sh, t, x, y, size) { const n = Math.max(1, Math.round(sh.width / sh.height)), i = Math.min(n - 1, Math.floor(t * n)); g.drawImage(sh, i * sh.height, 0, sh.height, sh.height, x - size / 2, y - size / 2, size, size); }
  const gravity = { spark: 260, debris: 520 };
  function tick(dt) {
    for (let i = P.length - 1; i >= 0; i--) {
      const s = P[i]; s.age += dt;
      if (s.age >= s.life) { P.splice(i, 1); continue; }
      if (s.t === 'spark' || s.t === 'debris') s.vy += gravity[s.t] * dt;
      if (s.t === 'smoke' || s.t === 'fire') { s.vy *= 1 - dt * .3; }
      s.x += s.vx * dt; s.y += s.vy * dt;
    }
    for (let i = ghosts.length - 1; i >= 0; i--) { ghosts[i].t += dt; if (ghosts[i].t > .9) ghosts.splice(i, 1); }
    if (shakeT > 0) { shakeT = Math.max(0, shakeT - dt); const a = shakeA * Math.min(1, shakeT / .15); cv.style.transform = shakeT ? `translate(${R(a)}px,${R(a)}px)` : ''; }
    else if (cv.style.transform) cv.style.transform = '';
    if (mark.t > 0) mark.t -= dt;
  }
  // 建物：被弾で揺らす・崩れる・燃える／くすぶる（粒を出す）
  function updateBlds(dt) {
    b.blds.forEach((o, j) => {
      const v = BV[j], look = bldLook(o.hp, o.max), p = tilePos(cx(o.k), cz(o.k));
      if (o.hp < v.hp) v.shake = .22; v.hp = o.hp;
      if (v.shake > 0) v.shake -= dt;
      if (o.hp <= 0 && !v.dead) { // 崩れ始め：土ぼこりと破片と煙
        v.dead = true; v.fall = .7; dust(cx(o.k), cz(o.k), 10, 36); smoke(p.x, p.y - 20, 5, true, 1.8);
        many(8, () => add({ t: 'debris', x: p.x + R(14), y: p.y - 10 - Math.random() * 40, vx: R(90), vy: -90 - Math.random() * 90, life: 1 + Math.random() * .4, s: .8 + Math.random() * .8, c: Math.random() < .5 ? '#8f8578' : '#6b5d4c' }));
      }
      if (v.fall > 0) v.fall = Math.max(0, v.fall - dt);
      if (look.dead) { v.smoke += dt * .9 * budget.mul; if (v.smoke >= 1) { v.smoke--; smoke(p.x, p.y, 1, true, 1.4); } }
      else if (look.smoke > 0) { // 体力が減ると燃える：火と黒い煙
        v.fire += dt * look.smoke * 14 * budget.mul;
        while (v.fire >= 1) { v.fire--; add({ t: 'fire', x: p.x + R(22), y: p.y - 14 - Math.random() * 40, vx: R(6), vy: -50 - Math.random() * 30, life: .45 + Math.random() * .35, s: .8 + look.smoke * .8 }); if (Math.random() < .35) smoke(p.x, p.y - 56, 1, true, 1.6 + look.smoke); }
      }
    });
  }
  const dbg = { frames: 0 };
  stage.dbg = dbg;
  // now：時刻（ms）、dt：秒、a：コマの間の進み（0〜1）
  stage.draw = (now, dt, a) => {
    if (!stage.ok) return;
    dbg.frames++;
    tick(dt); updateBlds(dt);
    for (const v of UV.values()) { if (v.hit > 0) v.hit -= dt; v.atk += dt; v.ph += dt * (v.moving ? 14 : 3); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bgc, 0, 0);
    g.setTransform(dpr * V.s, 0, 0, dpr * V.s, dpr * V.dx, dpr * V.dy);
    g.lineJoin = 'round';
    // 置ける場所の光
    if (glow.ks.length) { g.fillStyle = glow.c; g.strokeStyle = glow.c; g.lineWidth = 3.5; const al = .5 + Math.sin(now / 260) * .15; for (const k of glow.ks) { const p = tilePos(cx(k), cz(k)); diamond(p, TW / 2 * .9, TH / 2 * .9); g.globalAlpha = al * .8; g.fill(); g.globalAlpha = .95; g.stroke(); } g.globalAlpha = 1; }
    if (mark.t > 0 && mark.k >= 0) { const p = tilePos(cx(mark.k), cz(mark.k)), u = 1.2 - mark.t; g.globalAlpha = Math.min(1, mark.t); g.strokeStyle = '#f0d98c'; g.lineWidth = 4; g.beginPath(); g.ellipse(p.x, p.y + TH * .1, TW * (.25 + u * .3), TH * (.25 + u * .3), 0, 0, 6.3); g.stroke(); g.globalAlpha = 1; }
    // 建物・兵を奥から手前へ
    const items = [];
    b.blds.forEach((o, j) => items.push({ b: j, x: cx(o.k), z: cz(o.k) }));
    for (const v of UV.values()) items.push({ v, x: v.px + (v.x - v.px) * a, z: v.pz + (v.z - v.pz) * a });
    for (const v of ghosts) items.push({ v, ghost: 1, x: v.x, z: v.z });
    const tops = [];
    for (const it of drawOrder(items)) {
      if (it.b !== undefined) drawBld(it.b); else tops.push({ v: it.v, r: drawUnit(it.v, now, a, it.ghost) });
    }
    // 体力の棒
    for (const { v, r } of tops) { const max = UNIT[v.u].hp; if (v.hp < max && v.hp > 0) bar(r.x, r.y, 40, v.hp / max, v.side === 'atk' ? '#7fd06a' : '#e2574c'); }
    b.blds.forEach((o, j) => { if (o.hp > 0 && o.hp < o.max) { const p = tilePos(cx(o.k), cz(o.k)); bar(p.x, p.y + TH * FIX.foot - TW * FIX.spr * .92 * bldLook(o.hp, o.max).scale, 64, o.hp / o.max, '#f0d98c'); } });
    for (const s of P) drawPart(s);
    g.globalAlpha = 1;
  };
  stage.dispose = () => { dead = true; removeEventListener('resize', size); cv.remove(); };
  return stage;
}

/* ================= 操作と進行：battle-view.js の run と同じ流れ（HUD の DOM は同じ）。3D の描画と3Dのタップ判定だけを舞台に置き換えている ================= */
export function runFixed({ f, st, call, name, toast, unhook, done, stage, reduced, rec }) { // rec：openBattle.last（結果を書き込む）
  const b = f.b, T = st.snap.T, budget = fxBudget(reduced), cv = stage.el;

  /* ---------- 吹き出し（癖が出た時の一言） ---------- */
  const says = [];
  function say(text, x, z, id, hot) {
    while (says.length >= 6) says.shift().el.remove();
    const el = document.createElement('div'); el.className = 'say' + (hot ? ' hot' : ''); el.textContent = text;
    $('bt').appendChild(el); says.push({ el, x, z, id, t: 1.6 });
  }

  /* ---------- 手持ちの札 ---------- */
  const capKey = st.army.cap;
  let sel = TROOP.find(u => b.left[u] > 0) || capKey || null;
  const hand = $('btHand');
  hand.innerHTML = [...TROOP, 'cap'].map(u => {
    if (u === 'cap' && !capKey) return '<button class="unit empty" tabindex="-1" aria-hidden="true"></button>';
    const k = u === 'cap' ? capKey : u;
    return `<button class="unit${u === 'cap' ? ' cap' : ''}" data-u="${k}" aria-pressed="false"><svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg><span>${esc(uName(k))}</span><em></em></button>`;
  }).join('');
  const capOn = () => b.units.some(u => u.side === 'atk' && u.u === capKey);
  const capDown = () => b.fallen.some(x => x.side === 'atk' && x.u === capKey);
  let handKey = '';
  function drawHand() {
    const key = [b.left.mars, b.left.diana, b.left.inf, b.left.cap, capOn(), capDown(), sel, f.phase].join();
    if (key === handKey) return; handKey = key;
    hand.querySelectorAll('[data-u]').forEach(el => {
      const u = el.dataset.u, cap = u === capKey, n = cap ? 0 : b.left[u];
      const usable = f.phase === 'run' && (cap ? (b.left.cap === u || capOn()) : n > 0);
      el.disabled = !usable; el.setAttribute('aria-pressed', String(usable && sel === u));
      el.querySelector('em').textContent = cap ? (b.left.cap === u ? '出す' : capOn() ? '指示' : '休み') : n;
      el.setAttribute('aria-label', uName(u) + (cap ? (b.left.cap === u ? '：タップした岸に出す' : capOn() ? '：タップした所へ向かわせる' : '：倒れた') : '：残り' + n + '人'));
    });
  }
  hand.onclick = e => { const el = e.target.closest('[data-u]'); if (!el || el.disabled) return; sel = el.dataset.u; glowKey = ''; drawHand(); hint(); };
  const putMode = () => sel && (TROOP.includes(sel) ? b.left[sel] > 0 : b.left.cap === sel);
  function pickNext() { if (putMode()) return; if (sel === capKey && capOn()) return; sel = TROOP.find(u => b.left[u] > 0) || (b.left.cap ? capKey : capOn() ? capKey : null); }

  let lastHint = '';
  function hint() {
    let h = '';
    if (f.phase === 'run') {
      if (putMode()) h = (b.start < 0 ? '偵察中。' : '') + (UNIT[sel].move === 'sea' ? '光っている海' : UNIT[sel].move === 'air' ? '島の光っている所' : '光っている岸') + 'をタップして' + uName(sel) + 'を出す';
      else if (sel === capKey && capOn()) h = '建物か地面をタップすると、' + capName(capKey) + 'がそこへ向かう';
    }
    if (h === lastHint) return; lastHint = h;
    $('btHint').textContent = h; $('btHint').hidden = !h;
  }
  let glowKey = '', glowSet = new Set();
  function drawGlow() {
    const key = putMode() ? sel + ':' + b.ver + ':' + b.units.length : '';
    if (key === glowKey) return; glowKey = key;
    if (!key) { glowSet = new Set(); stage.glow([], '#ffd34d'); return; }
    const ks = deployTiles(b, sel), mv = UNIT[sel].move;
    glowSet = new Set(ks); stage.glow(ks, mv === 'sea' ? '#bff3ff' : mv === 'air' ? '#fff6d0' : '#ffd34d');
  }

  /* ---------- タップ ---------- */
  const ptr = new Map(); let multi = false;
  const onDown = e => { ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() }); if (ptr.size > 1) multi = true; };
  const onUp = e => {
    const s = ptr.get(e.pointerId); ptr.delete(e.pointerId);
    const tap = s && !multi && Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP_PX && performance.now() - s.t < 700;
    if (!ptr.size) multi = false;
    if (tap && e.target === cv) onTap(e);
  };
  const onCancel = e => { ptr.delete(e.pointerId); if (!ptr.size) multi = false; };
  // 指を離した場所が画面の板の上でも数え終わるよう、離す・取り消しは window で受ける
  cv.addEventListener('pointerdown', onDown); addEventListener('pointerup', onUp); addEventListener('pointercancel', onCancel);
  // 指の下のマス：置く時は光っているマスを先に、そうでなければ建物の絵、無ければ足元のマス
  function pickK(e) {
    const pt = stage.toPic(e.clientX, e.clientY), k = stage.tileAt(pt);
    if (putMode() && k >= 0 && glowSet.has(k)) return k;
    const bk = stage.bldAt(pt);
    return bk >= 0 ? bk : k;
  }
  function onTap(e) {
    if (f.phase !== 'run') return;
    const k = pickK(e); if (k < 0) return;
    if (putMode()) {
      const r = put(f, sel, k);
      if (r === 'bad') toast('ここには置けません');
      else if (r === 'full') toast('戦場がいっぱいです');
      else if (r === 'ok') { stage.put(k); pickNext(); if (!TROOP.includes(sel || '') && sel === capKey && capOn()) toast(capName(capKey) + 'が上陸した。建物をタップして指示しよう'); }
    } else if (sel === capKey && capOn()) {
      if (go(f, k) === 'ok') stage.mark(k);
    }
    drawHand(); hint();
  }

  /* ---------- 撤退・増援 ---------- */
  let sure = 0;
  $('btQuit').onclick = () => {
    if (f.phase !== 'run') return;
    if (performance.now() < sure) { quit(f); return; }
    sure = performance.now() + 3000; $('btQuit').classList.add('sure'); $('btQuitT').textContent = 'もう一度で撤退';
    setTimeout(() => { if (performance.now() >= sure) { $('btQuit').classList.remove('sure'); $('btQuitT').textContent = '撤退'; } }, 3100);
  };
  let extUntil = 0;
  $('btExtGo').onclick = () => { if (ext(f)) { $('btExt').hidden = true; last = performance.now(); acc = 0; toast('増援が到着。あと30秒！'); } };
  $('btExtNo').onclick = () => decline(f);

  /* ---------- 進行と描画 ---------- */
  let last = performance.now(), acc = 0, raf = 0, ending = false, pctShown = -1, timeShown = '', left = false;
  let party = 0, partyAcc = 0;
  function readFx() {
    stage.fx();
    for (const x of b.fx) {
      if (x.t === 'bird') {
        let best = null, bd = 1e12; // 鳥を見た弓兵（このコマに撃った弓兵のうち、いちばん近い者）
        for (const u of b.units) if (u.side === 'atk' && u.u === 'diana' && u.cd === UNIT.diana.cd) { const d = (u.x - x.x) ** 2 + (u.z - x.z) ** 2; if (d < bd) { bd = d; best = u; } }
        if (best) say(QUIPS.bird, best.x, best.z, best.id);
      }
      else if (x.t === 'bolt_self') { const u = b.units.find(o => o.u === 'jupiter' && o.x === x.x && o.z === x.z); say(QUIPS.bolt_self, x.x, x.z, u ? u.id : 0, true); const fl = $('btFlash'); fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
      else if (x.t === 'fuel_out') say(QUIPS.fuel_out, x.x, x.z, 0);
    }
  }
  function frame(now) {
    if (left) return;
    raf = requestAnimationFrame(frame);
    const real = Math.max(0, (now - last) / 1000); last = now;
    // 見えていない間に止まった分も、戻った時にまとめて進める（サーバーの締め切りを過ぎないように）
    if (f.phase === 'run') {
      if (f.base) f.energy = energyAt(f.base, Date.now());
      acc += real;
      while (acc >= .1 && f.phase === 'run') {
        stage.posPrev();
        if (advance(f, 1)) { stage.sync(); readFx(); stage.posNow(); }
        acc -= .1;
      }
      if (f.phase === 'ext') { extUntil = now + EXT_WAIT; $('btExt').hidden = false; $('btExtGo').focus({ preventScroll: true }); }
    }
    if (f.phase === 'ext') {
      const lt = Math.ceil((extUntil - now) / 1000);
      $('btExtLeft').textContent = Math.max(0, lt);
      if (now >= extUntil) decline(f);
    }
    if (f.phase === 'over' && !ending) { $('btExt').hidden = true; finish(); }
    const dt = Math.min(.1, real), a = f.phase === 'run' ? Math.min(1, acc * 10) : 1;
    stage.sync();
    if (party > 0) { party -= dt; partyAcc += dt; if (partyAcc > .6) { partyAcc = 0; stage.party(); } }
    stage.draw(now, dt, a);
    for (let i = says.length - 1; i >= 0; i--) { // 吹き出しは兵の頭の上に
      const s = says[i]; s.t -= dt;
      const u = s.id && b.units.find(o => o.id === s.id); if (u) { s.x = u.x; s.z = u.z; }
      const p = stage.screenOf(s.x, s.z, UNIT_PX.troop * 1.1);
      s.el.style.left = p.x + 'px'; s.el.style.top = p.y + 'px';
      if (s.t <= 0) { s.el.remove(); says.splice(i, 1); }
    }
    drawHand(); drawGlow(); hint(); top();
  }
  function top() {
    const t = clockLabel(b);
    if (t !== timeShown) { timeShown = t; $('btTime').textContent = t; $('btClockBox').classList.toggle('low', b.start >= 0 && b.clock <= 100); }
    const p = summary(b).pct;
    if (p !== pctShown) { pctShown = p; $('btPct').textContent = p + '%'; $('btBar').style.width = p + '%'; }
  }

  /* ---------- 終わり：結果を送って見せる（画面の描画は結果の後ろで続ける） ---------- */
  async function finish() {
    if (ending) return; ending = true;
    drawHand(); $('btHint').hidden = true;
    $('btLoad').hidden = false; $('btLoadT').textContent = '結果を送っています…';
    const local = summary(b);
    let out = null;
    const send = async () => { try { const j = await call('battle_end', { bid: st.bid, cmds: f.cmds }); out = j && j.out ? j.out : null; } catch (e) { out = null; } };
    await send();
    if (left) return;
    $('btLoad').hidden = true;
    show(out, local);
    $('btRetry').onclick = async () => { $('btRetry').disabled = true; await send(); $('btRetry').disabled = false; show(out, local); };
    $('btBack').onclick = () => leave(out);
  }
  function show(out, local) {
    rec.out = out;
    const kind = showResult({ b, out, local, capKey, name, budget });
    if (kind === '勝ち' && party <= 0) party = budget.shake ? 2.4 : 1.2; // 金の花火は4回ほど
  }
  function leave(out) {
    left = true; cancelAnimationFrame(raf);
    cv.removeEventListener('pointerdown', onDown); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onCancel);
    hand.onclick = null; $('btQuit').onclick = $('btExtGo').onclick = $('btExtNo').onclick = $('btRetry').onclick = $('btBack').onclick = null;
    $('btQuit').classList.remove('sure'); $('btQuitT').textContent = '撤退';
    says.forEach(s => s.el.remove());
    stage.dispose();
    unhook();
    done(out);
  }
  stage.relayout(); stage.sync(); drawHand(); hint(); top();
  raf = requestAnimationFrame(frame);
}
