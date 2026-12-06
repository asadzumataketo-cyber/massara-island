// 固定の絵のホーム画面の描画（2D canvas）。決まりごとは fixed.js。
// 島の1枚絵を背景に、建物の絵を立て札として格子のマスに奥から順に描く。タップは絵の上の位置からマス k に戻す。
// 背景か建物の絵が1枚でも読めない・2D が使えない時は ready が false になり、呼び出し側（game.js）は今の3D表示のまま。
import { FIX, toPic, fromPic, buildable, byDepth, fit, sprite, spriteKinds, split, offNote } from './fixed.js';
import { N } from './rules.js';

export function createFixedView({ tap, debug }) {
  const cv = document.createElement('canvas');
  cv.id = 'fx'; cv.setAttribute('aria-label', '島の画面。タップで採取や建物の説明');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;touch-action:none;display:block;pointer-events:none';
  document.getElementById('c').after(cv);
  const st = document.createElement('style');
  st.textContent = 'body.battle #fx,body.battle #fxNote{display:none}#fxNote{position:fixed;left:var(--l);bottom:calc(var(--bot) + 104px);z-index:2;padding:2px 10px;border-radius:999px;background:rgba(20,29,56,.55);color:#f8eed6;font-size:11px;pointer-events:none}';
  document.head.appendChild(st);
  const note = document.createElement('div'); note.id = 'fxNote'; note.hidden = true; cv.after(note); // 格子の外の建物の数の案内
  const g = cv.getContext('2d');
  const view = { ok: false, pick, screenOf, draw, dispose, el: cv };
  const spr = {}; // 建物の種類 → 読めた画像
  const img = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  let bg = null, F = fit(1, 1), dpr = 1, back = null; // back：絵の外に敷く下地（ぼかした絵。画面の大きさが変わった時だけ作る）
  // 背景と建物の絵をすべて読んでから使う（建物が消えたままタップだけ効く状態にしない）
  view.ready = !g ? Promise.resolve(false) : Promise.all([img(FIX.bg), ...spriteKinds().map(t => img(sprite(t)).then(i => { spr[t] = i; return i; }))])
    .then(([b, ...ss]) => { bg = b; view.ok = !!b && ss.every(Boolean); if (view.ok) { cv.style.pointerEvents = 'auto'; size(); } return view.ok; });
  function size() { dpr = Math.min(devicePixelRatio || 1, 3); cv.width = Math.round(innerWidth * dpr); cv.height = Math.round(innerHeight * dpr); F = fit(innerWidth, innerHeight); back = null;
    if (bg && (F.dx > 0 || F.dy > 0)) { // 絵の外に出る所：海の色の縦グラデーション。絵の端の帯は少しずつ溶かして境目を消す（絵の上に重ねる）
      back = document.createElement('canvas'); back.width = Math.ceil(innerWidth / 2); back.height = Math.ceil(innerHeight / 2); const b = back.getContext('2d'), q = .5;
      const gr = b.createLinearGradient(0, 0, 0, back.height); gr.addColorStop(0, '#1c63a8'); gr.addColorStop(.55, '#1f8fc0'); gr.addColorStop(1, '#2ab3c6'); b.fillStyle = gr; b.fillRect(0, 0, back.width, back.height);
      const x0 = F.dx * q, y0 = F.dy * q, w = FIX.iw * F.s * q, h = FIX.ih * F.s * q, f = .07;
      b.globalCompositeOperation = 'destination-out'; // 絵の中は抜く（端の帯だけ半分残す）
      const cut = F.dx > 0 ? b.createLinearGradient(x0, 0, x0 + w, 0) : b.createLinearGradient(0, y0, 0, y0 + h);
      cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(f, '#000'); cut.addColorStop(1 - f, '#000'); cut.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = cut; b.fillRect(x0, y0, w, h); b.globalCompositeOperation = 'source-over';
    } }
  addEventListener('resize', size); size();
  let down = null;
  cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
  cv.addEventListener('pointerup', e => { if (!down) return; const d = Math.hypot(e.clientX - down.x, e.clientY - down.y); down = null; if (d < 9) tap(e); });

  const S = p => ({ x: p.x * F.s + F.dx, y: p.y * F.s + F.dy }); // 絵 → 画面
  function screenOf(k) { const p = toPic(k); return S({ x: p.x, y: p.y - FIX.th * .6 }); }
  // 建物の絵の画面上の四角（絵の下端の真ん中がマスの足元）
  function box(k) { const p = toPic(k), w = FIX.tw * FIX.spr; return { x: p.x - w / 2, y: p.y + FIX.th * FIX.foot - w, w, h: w }; }
  let blds = [], noteN = -1;
  // 画面の点 → k。手前の建物の絵（外側の余白を除いた範囲）に当たればその建物、無ければ足元のマス
  function pick(cx, cy) {
    const x = (cx - F.dx) / F.s, y = (cy - F.dy) / F.s;
    for (const b of byDepth(blds).reverse()) { const r = box(b.k); if (x > r.x + r.w * .2 && x < r.x + r.w * .8 && y > r.y + r.h * .25 && y < r.y + r.h) return b.k; }
    return fromPic(x, y);
  }
  function diamond(k, inset = 0) {
    const p = toPic(k), w = FIX.tw / 2 * (1 - inset), h = FIX.th / 2 * (1 - inset);
    g.beginPath(); g.moveTo(p.x, p.y - h); g.lineTo(p.x + w, p.y); g.lineTo(p.x, p.y + h); g.lineTo(p.x - w, p.y); g.closePath();
  }
  // place：{ kind, k, ok }（建設中の置き場所）。now：揺れの時刻
  function draw(list, place, now) {
    if (!view.ok) return;
    const sp = split(list); blds = sp.shown; // 格子の外の建物は描かず、タップも受けない
    if (sp.off !== noteN) { noteN = sp.off; note.textContent = offNote(sp.off); note.hidden = !sp.off; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.setTransform(dpr * F.s, 0, 0, dpr * F.s, dpr * F.dx, dpr * F.dy);
    g.imageSmoothingQuality = 'high'; g.drawImage(bg, 0, 0, FIX.iw, FIX.ih);
    if (back) { g.setTransform(dpr, 0, 0, dpr, 0, 0); g.drawImage(back, 0, 0, innerWidth, innerHeight); g.setTransform(dpr * F.s, 0, 0, dpr * F.s, dpr * F.dx, dpr * F.dy); } // 横長：絵の外の海と、端の溶かし
    if (debug) { // 較正用：格子の線と、建てられるマス（緑）
      const C0 = Math.round((N - 1) / 2), c0 = C0 - (FIX.cols >> 1), r0 = C0 - (FIX.rows >> 1);
      g.lineWidth = 1.5;
      for (let r = 0; r < FIX.rows; r++) for (let c = 0; c < FIX.cols; c++) {
        const k = (r0 + r) * N + c0 + c; diamond(k);
        if (buildable(k)) { g.fillStyle = 'rgba(80,220,90,.25)'; g.fill(); }
        g.strokeStyle = 'rgba(255,255,255,.7)'; g.stroke();
      }
    }
    if (place && place.k >= 0) { diamond(place.k, .06); g.fillStyle = place.ok ? 'rgba(67,196,99,.55)' : 'rgba(226,87,76,.55)'; g.fill(); }
    const all = place && place.k >= 0 ? [...blds, { t: place.kind, k: place.k, ghost: 1 }] : blds;
    for (const b of byDepth(all)) {
      const i = spr[b.t]; if (!i) continue; const r = box(b.k);
      g.globalAlpha = b.ghost ? .7 : 1;
      g.drawImage(i, r.x, r.y - (b.ghost ? 6 + Math.sin(now / 200) * 4 : 0), r.w, r.h);
    }
    g.globalAlpha = 1;
  }
  function dispose() { cv.remove(); note.remove(); st.remove(); removeEventListener('resize', size); }
  return view;
}
