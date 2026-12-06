// 固定の絵のホーム画面の描画（2D canvas）。決まりごとは fixed.js。
// 島の1枚絵を背景に、建物の絵を立て札として格子のマスに奥から順に描く。タップは絵の上の位置からマス k に戻す。
// 止まった絵（背景・建物・置き場所）は still に描きためて、変わった時だけ描き直す。景色の動き（水のきらめき・雲の影・カモメ・旗）は
// その上に軽く重ねて 30fps まで。動きを減らす設定では動きを描かず、止まった絵が変わった時だけ描く。
// 背景か建物の絵が1枚でも読めない・2D が使えない時は ready が false になり、呼び出し側（game.js）は今の3D表示のまま。
import { FIX, toPic, fromPic, buildable, byDepth, fit, sprite, spriteKinds, split, offNote, picToScreen, screenToPic, waterSpots, FLAGS } from './fixed.js';
import { N } from './rules.js';

export function createFixedView({ tap, debug }) {
  const cv = document.createElement('canvas');
  cv.id = 'fx'; cv.setAttribute('aria-label', '島の画面。タップで採取や建物の説明');
  cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;touch-action:none;pointer-events:none'; // 出す・隠すは下の CSS（戦闘中は隠す）だけで決める
  document.getElementById('c').after(cv);
  const st = document.createElement('style');
  st.textContent = '#fx{display:block}body.battle #fx,body.battle #fxNote{display:none}#fxNote{position:fixed;left:var(--l);bottom:calc(var(--bot) + 104px);z-index:2;padding:2px 10px;border-radius:999px;background:rgba(20,29,56,.55);color:#f8eed6;font-size:11px;pointer-events:none}';
  document.head.appendChild(st);
  const note = document.createElement('div'); note.id = 'fxNote'; note.hidden = true; cv.after(note); // 格子の外の建物の数の案内
  const g = cv.getContext('2d');
  const view = { ok: false, pick, screenOf, draw, dispose, el: cv };
  const spr = {}; // 建物の種類 → 読めた画像
  const img = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  let bg = null, F = fit(1, 1), dpr = 1, back = null; // F：画面 ↔ 絵 の変換（picToScreen / screenToPic）。back：絵の外に敷く海（画面の大きさが変わった時だけ作る）
  const still = document.createElement('canvas'), sg = still.getContext('2d'); let stillKey = '', lastMove = 0;
  // 背景と建物の絵をすべて読んでから使う（建物が消えたままタップだけ効く状態にしない）
  view.ready = !g ? Promise.resolve(false) : Promise.all([img(FIX.bg), ...spriteKinds().map(t => img(sprite(t)).then(i => { spr[t] = i; return i; }))])
    .then(([b, ...ss]) => { bg = b; view.ok = !!b && ss.every(Boolean); if (view.ok) { cv.style.pointerEvents = 'auto'; size(); prepMotion(); } return view.ok; });
  function size() { dpr = Math.min(devicePixelRatio || 1, 3); cv.width = still.width = Math.round(innerWidth * dpr); cv.height = still.height = Math.round(innerHeight * dpr); F = fit(innerWidth, innerHeight); back = null; stillKey = '';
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

  const picSpace = c => c.setTransform(dpr * F.s, 0, 0, dpr * F.s, dpr * F.dx, dpr * F.dy); // 描く時の 絵 → 画面（picToScreen と同じ変換）
  function screenOf(k) { const p = toPic(k); return picToScreen(F, p.x, p.y - FIX.th * .6); }
  // 建物の絵の画面上の四角（絵の下端の真ん中がマスの足元）
  function box(k) { const p = toPic(k), w = FIX.tw * FIX.spr; return { x: p.x - w / 2, y: p.y + FIX.th * FIX.foot - w, w, h: w }; }
  let blds = [], noteN = -1;
  // 画面の点 → k。手前の建物の絵（外側の余白を除いた範囲）に当たればその建物、無ければ足元のマス
  function pick(cx, cy) {
    const { x, y } = screenToPic(F, cx, cy);
    for (const b of byDepth(blds).reverse()) { const r = box(b.k); if (x > r.x + r.w * .2 && x < r.x + r.w * .8 && y > r.y + r.h * .25 && y < r.y + r.h) return b.k; }
    return fromPic(x, y);
  }
  function diamond(k, inset = 0, g = sg) {
    const p = toPic(k), w = FIX.tw / 2 * (1 - inset), h = FIX.th / 2 * (1 - inset);
    g.beginPath(); g.moveTo(p.x, p.y - h); g.lineTo(p.x + w, p.y); g.lineTo(p.x, p.y + h); g.lineTo(p.x - w, p.y); g.closePath();
  }
  /* ---------- 景色の動きの下ごしらえ（読み込み後に一度） ---------- */
  let spots = [], cloudImg = null; const flagFree = {}; // flagFree：旗の布を抜いた建物の絵（布は動きの層で揺らして描く）
  let motionOk = false; // 下ごしらえが全部できた時だけ景色を動かす（失敗したら動き無し）
  function prepMotion() {
    try {
      // 水のきらめき：絵を 1/8 に縮めて水の色の点を選ぶ
      const q = 8, c = document.createElement('canvas'); c.width = Math.ceil(FIX.iw / q); c.height = Math.ceil(FIX.ih / q);
      const x = c.getContext('2d'); x.drawImage(bg, 0, 0, c.width, c.height);
      spots = waterSpots(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height, 70, 11).map((p, i) => ({ x: p.x * q + q / 2, y: p.y * q + q / 2, ph: i * 2.39, sp: .9 + (i % 5) * .15 }));
      // 雲の影：ぼやけた楕円
      cloudImg = document.createElement('canvas'); cloudImg.width = 320; cloudImg.height = 200; const cg = cloudImg.getContext('2d');
      const gr = cg.createRadialGradient(160, 100, 10, 160, 100, 100); gr.addColorStop(0, 'rgba(10,30,50,.16)'); gr.addColorStop(1, 'rgba(10,30,50,0)');
      cg.setTransform(1, 0, 0, .62, 0, 38); cg.fillStyle = gr; cg.fillRect(0, 0, 320, 320);
      // 旗：布を抜いた建物の絵
      for (const [t, rs] of Object.entries(FLAGS)) { const f = document.createElement('canvas'); f.width = f.height = 512; const y = f.getContext('2d'); y.drawImage(spr[t], 0, 0, 512, 512); rs.forEach(([a, b, w, h]) => y.clearRect(a, b, w, h)); flagFree[t] = f; }
      motionOk = true;
    } catch (e) { // 失敗したら動き無し（布を抜いた絵も使わない）
      console.warn('景色の動きを用意できませんでした（動き無し）', e); motionOk = false; spots = []; cloudImg = null; for (const t in flagFree) delete flagFree[t];
    }
  }
  const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  let waving = []; // 旗を揺らす建物（手前の建物に旗が隠れない物だけ）
  /* ---------- 止まった絵 ---------- */
  function paintStill(list, place, now, motion) {
    sg.setTransform(dpr, 0, 0, dpr, 0, 0); picSpace(sg);
    sg.imageSmoothingQuality = 'high'; sg.drawImage(bg, 0, 0, FIX.iw, FIX.ih);
    if (back) { sg.setTransform(dpr, 0, 0, dpr, 0, 0); sg.drawImage(back, 0, 0, innerWidth, innerHeight); picSpace(sg); } // 横長：絵の外の海と、端の溶かし
    if (debug) { // 較正用：格子の線と、建てられるマス（緑）
      const C0 = Math.round((N - 1) / 2), c0 = C0 - (FIX.cols >> 1), r0 = C0 - (FIX.rows >> 1);
      sg.lineWidth = 1.5;
      for (let r = 0; r < FIX.rows; r++) for (let c = 0; c < FIX.cols; c++) {
        const k = (r0 + r) * N + c0 + c; diamond(k);
        if (buildable(k)) { sg.fillStyle = 'rgba(80,220,90,.25)'; sg.fill(); }
        sg.strokeStyle = 'rgba(255,255,255,.7)'; sg.stroke();
      }
    }
    if (place && place.k >= 0) { diamond(place.k, .06); sg.fillStyle = place.ok ? 'rgba(67,196,99,.55)' : 'rgba(226,87,76,.55)'; sg.fill(); }
    const all = byDepth(place && place.k >= 0 ? [...list, { t: place.kind, k: place.k, ghost: 1 }] : list);
    waving = [];
    all.forEach((b, i) => {
      const r = box(b.k); let im = spr[b.t];
      if (motion && !b.ghost && FLAGS[b.t]) { // 旗の布：手前の建物と重ならなければ、布を抜いた絵を置いて布は動きの層で描く
        const k = r.w / 512, fr = FLAGS[b.t].map(([x, y, w, h]) => ({ x: r.x + x * k, y: r.y + y * k, w: w * k, h: h * k }));
        if (flagFree[b.t] && !all.slice(i + 1).some(o => fr.some(f => overlap(f, box(o.k))))) { im = flagFree[b.t]; waving.push({ t: b.t, r }); }
      }
      sg.globalAlpha = b.ghost ? .7 : 1;
      sg.drawImage(im, r.x, r.y - (b.ghost ? 6 + Math.sin(now / 200) * 4 : 0), r.w, r.h);
    });
    sg.globalAlpha = 1;
  }
  /* ---------- 景色の動き（絵の座標で描く） ---------- */
  function paintMotion(t) {
    picSpace(g);
    if (cloudImg) for (let i = 0; i < 2; i++) { // 雲の影がゆっくり流れる
      const span = FIX.iw + 900, x = (t * 9 + i * span / 2) % span - 450, y = 420 + i * 640 + Math.sin(t * .05 + i) * 40;
      g.drawImage(cloudImg, x, y, 520, 330);
    }
    g.lineCap = 'round'; g.strokeStyle = '#fff'; g.lineWidth = 2.2;
    for (const p of spots) { // 水面のきらめき：短い光が瞬いて、波に合わせて少し揺れる
      const a = Math.sin(t * p.sp + p.ph); if (a < .55) continue;
      g.globalAlpha = (a - .55) / .45 * .8; const y = p.y + Math.sin(t * .9 + p.ph) * 2.5, w = 5 + (p.ph % 4);
      g.beginPath(); g.moveTo(p.x - w, y); g.lineTo(p.x + w, y); g.stroke();
    }
    g.globalAlpha = 1;
    for (const { t: kind, r } of waving) { // 旗：竿の側は止めて、先ほど大きく波打つ（縦の細切りをずらして描く）
      const im = spr[kind], k = r.w / 512;
      for (const [x, y, w, h] of FLAGS[kind]) for (let sx = 0; sx < w; sx += 3) {
        const off = Math.sin(t * 5 - sx * .13) * (sx / w) * 4;
        g.drawImage(im, x + sx, y, 3, h, r.x + (x + sx) * k, r.y + (y + off) * k, 3 * k + .4, h * k);
      }
    }
    for (let i = 0; i < 3; i++) { // カモメ：白い V 字が羽ばたきながら横切る
      const span = FIX.iw + 300, x = (t * (26 + i * 7) + i * 410) % span - 150, y = 150 + i * 520 + Math.sin(t * .6 + i * 2) * 25;
      const f = Math.sin(t * 7 + i * 1.7) * 5, s2 = 1 - i * .12;
      g.beginPath(); g.moveTo(x - 12 * s2, y - (4 + f) * s2); g.quadraticCurveTo(x - 5 * s2, y - 7 * s2, x, y); g.quadraticCurveTo(x + 5 * s2, y - 7 * s2, x + 12 * s2, y - (4 + f) * s2);
      g.lineWidth = 4; g.strokeStyle = 'rgba(30,50,70,.25)'; g.stroke(); g.lineWidth = 2.2; g.strokeStyle = '#fff'; g.stroke();
    }
  }
  // place：{ kind, k, ok }（建設中の置き場所）。now：時刻（ms）。calm：動きを減らす設定（景色を動かさない）
  function draw(list, place, now, calm) {
    if (!view.ok) return;
    const sp = split(list); blds = sp.shown; // 格子の外の建物は描かず、タップも受けない
    if (sp.off !== noteN) { noteN = sp.off; note.textContent = offNote(sp.off); note.hidden = !sp.off; }
    const motion = !calm && motionOk, key = JSON.stringify([blds, place && [place.kind, place.k, place.ok], motion]);
    const changed = key !== stillKey, bob = place && place.k >= 0 && !calm; // bob：置く前の建物の上下の揺れ
    if (!changed && (!(motion || bob) || now - lastMove < 33)) return; // 変わっていない／動き（置く前の揺れも）は 30fps まで
    if (changed || bob) { stillKey = key; paintStill(blds, place, now, motion); }
    lastMove = now;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(still, 0, 0);
    if (motion) paintMotion(now / 1000);
  }
  function dispose() { cv.remove(); note.remove(); st.remove(); removeEventListener('resize', size); }
  return view;
}
