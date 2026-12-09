// 固定の絵のホーム画面の描画（2D canvas）。決まりごとは fixed.js。
// 島の1枚絵を背景に、建物の絵を立て札として格子のマスに奥から順に描く。タップは絵の上の位置からマス k に戻す。
// 止まった絵（背景・建物・置き場所）は still に描きためて、変わった時だけ描き直す。景色の動き（水のきらめき・雲の影・カモメ・旗）は
// その上に軽く重ねて 30fps まで。動きを減らす設定では動きを描かず、止まった絵が変わった時だけ描く。
// 背景か建物の絵が1枚でも読めない・2D が使えない時は ready が false になり、呼び出し側（game.js）は今の3D表示のまま。
import { FIX, toPic, fromPic, buildable, byDepth, fit, sprite, spriteKinds, split, offNote, picToScreen, screenToPic, waterSpots, FLAGS } from './fixed.js';
import { N } from './rules.js';
import * as C from './fixed-camera.js';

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
  let bg = null, base = fit(1, 1), cam = C.initCam(base), F = C.viewOf(base, cam), ins = { top: 0, bottom: 0 }, W0 = 0, H0 = 0, dpr = 1, back = null, backKey = '', seaGr = null; // F：画面 ↔ 絵 の変換（picToScreen / screenToPic）＝基本の収め方 base に動かし量と倍率 cam を重ねたもの。back：横長で絵の左右に敷く海
  const still = document.createElement('canvas'), sg = still.getContext('2d'); let stillKey = '', lastMove = 0;
  // 背景と建物の絵をすべて読んでから使う（建物が消えたままタップだけ効く状態にしない）
  view.ready = !g ? Promise.resolve(false) : Promise.all([img(FIX.bg), ...spriteKinds().map(t => img(sprite(t)).then(i => { spr[t] = i; return i; }))])
    .then(([b, ...ss]) => { bg = b; view.ok = !!b && ss.every(Boolean); if (view.ok) { cv.style.pointerEvents = 'auto'; size(); prepMotion(); } return view.ok; });
  // 上の資源の帯・下のメニュー（や建設の帯）が画面を隠している高さ。動かせる範囲の計算に使う
  function insets() {
    let top = 0, bottom = 0; const box = id => { const e = document.getElementById(id); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return r.height > 0 ? r : null; };
    for (const id of ['hud', 'placetop']) { const r = box(id); if (r && r.top < innerHeight / 2) top = Math.max(top, r.bottom); }
    for (const id of ['nav', 'placebar']) { const r = box(id); if (r && r.top > innerHeight / 2) bottom = Math.max(bottom, innerHeight - r.top); } // 横長では nav は右の縦並びなので、下の余白には数えない
    return { top: Math.min(top, innerHeight * .5), bottom: Math.min(bottom, innerHeight * .5) };
  }
  const setCam = c => { cam = c; F = C.viewOf(base, cam); };
  const reclamp = () => { ins = insets(); setCam(C.clampCam(base, cam, innerWidth, innerHeight, ins)); };
  function size() { dpr = Math.min(devicePixelRatio || 1, 3); cv.width = still.width = Math.round(innerWidth * dpr); cv.height = still.height = Math.round(innerHeight * dpr); stillKey = ''; back = null;
    const ob = base; base = fit(innerWidth, innerHeight); ins = insets(); setCam(W0 ? C.refit(ob, cam, base, W0, H0, innerWidth, innerHeight, ins) : C.initCam(base)); W0 = innerWidth; H0 = innerHeight;
    const gr = sg.createLinearGradient(0, 0, 0, innerHeight); gr.addColorStop(0, '#1c63a8'); gr.addColorStop(.55, '#1f8fc0'); gr.addColorStop(1, '#2ab3c6'); seaGr = gr;
  }
  // 横長：絵の左右の外に敷く海。絵の左右の端の帯は少しずつ溶かして境目を消す（絵の上に重ねる）。絵の位置・大きさが変わった時だけ作り直す
  function ensureBack() {
    const key = [F.dx, F.s, innerWidth, innerHeight].join(); if (back && key === backKey) return; backKey = key;
    back = back || document.createElement('canvas'); back.width = Math.ceil(innerWidth / 2); back.height = Math.ceil(innerHeight / 2); const b = back.getContext('2d'), q = .5;
    b.fillStyle = seaGr; b.save(); b.scale(q, q); b.fillRect(0, 0, innerWidth, innerHeight); b.restore();
    const x0 = F.dx * q, w = FIX.iw * F.s * q, f = .07;
    b.globalCompositeOperation = 'destination-out'; // 絵の中は抜く（左右の端の帯だけ半分残す）
    const cut = b.createLinearGradient(x0, 0, x0 + w, 0);
    cut.addColorStop(0, 'rgba(0,0,0,0)'); cut.addColorStop(f, '#000'); cut.addColorStop(1 - f, '#000'); cut.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = cut; b.fillRect(x0, 0, w, back.height); b.globalCompositeOperation = 'source-over';
  }
  addEventListener('resize', size); size();
  /* ---------- 指の操作：ドラッグで動かす・ピンチとホイールで拡大・タップ（計算は fixed-camera.js） ---------- */
  const gest = C.createGesture(); let fling = null, flingT = 0, calmNow = false, swallow = false, pop = null, wasPlace = false, aimK = -2, curPlace = null;
  const aim = (e, x, y) => { const k = pick(x, y); if (k !== aimK) { aimK = k; tap({ clientX: x, clientY: y, target: e.target }); } }; // 建設中：指に合わせて置き場所を動かす（マスが変わった時だけ）
  function act(a, e) {
    if (!a) return;
    if (a.type === 'drag') { if (curPlace && !gest.multi) aim(e, a.x, a.y); else setCam(C.panBy(base, cam, a.dx, a.dy, innerWidth, innerHeight, ins)); }
    else if (a.type === 'pinch') { setCam(C.panBy(base, C.zoomAt(base, cam, cam.z * a.ratio, a.pcx, a.pcy, innerWidth, innerHeight, ins), a.cx - a.pcx, a.cy - a.pcy, innerWidth, innerHeight, ins)); }
    else if (a.type === 'fling') { if (!calmNow && !(curPlace && !gest.multi)) { fling = { vx: a.vx, vy: a.vy }; flingT = performance.now(); } }
    else if (a.type === 'tap') { if (swallow) return; const k = pick(a.x, a.y); if (!curPlace && !calmNow && blds.some(b => b.k === k)) pop = { k, t0: performance.now() }; tap(e); } // 建物をタップ：ぽんと弾む
  }
  cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button !== 0) return; try { cv.setPointerCapture(e.pointerId); } catch (_) { } reclamp(); if (!gest.p.size) swallow = !!fling; fling = null; aimK = -2; C.down(gest, e.pointerId, e.clientX, e.clientY, e.timeStamp); });
  cv.addEventListener('pointermove', e => act(C.move(gest, e.pointerId, e.clientX, e.clientY, e.timeStamp), e));
  cv.addEventListener('pointerup', e => act(C.up(gest, e.pointerId, e.clientX, e.clientY, e.timeStamp), e));
  cv.addEventListener('pointercancel', () => C.cancel(gest));
  cv.addEventListener('wheel', e => { e.preventDefault(); fling = null; reclamp(); setCam(C.zoomAt(base, cam, cam.z * C.wheelFactor(e.deltaY, e.deltaMode), e.clientX, e.clientY, innerWidth, innerHeight, ins)); }, { passive: false });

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
    sg.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (F.dx > .5 || F.dy > .5 || F.dy + FIX.ih * F.s < innerHeight - .5) { sg.fillStyle = seaGr; sg.fillRect(0, 0, innerWidth, innerHeight); } // 絵の外（上下の帯の裏・横長の左右）は海の色
    picSpace(sg);
    sg.imageSmoothingQuality = 'high'; sg.drawImage(bg, 0, 0, FIX.iw, FIX.ih);
    if (F.dx > .5) { ensureBack(); sg.setTransform(dpr, 0, 0, dpr, 0, 0); sg.drawImage(back, 0, 0, innerWidth, innerHeight); picSpace(sg); } // 横長：絵の左右の海と、端の溶かし
    if (debug) { // 較正用：格子の線と、建てられるマス（緑）
      const C0 = Math.round((N - 1) / 2), c0 = C0 - (FIX.cols >> 1), r0 = C0 - (FIX.rows >> 1);
      sg.lineWidth = 1.5;
      for (let r = 0; r < FIX.rows; r++) for (let c = 0; c < FIX.cols; c++) {
        const k = (r0 + r) * N + c0 + c; diamond(k);
        if (buildable(k)) { sg.fillStyle = 'rgba(80,220,90,.25)'; sg.fill(); }
        sg.strokeStyle = 'rgba(255,255,255,.7)'; sg.stroke();
      }
    }
    if (place && place.cells) { sg.fillStyle = 'rgba(110,230,120,.2)'; sg.strokeStyle = 'rgba(190,255,190,.45)'; sg.lineWidth = 1.5; for (const k of place.cells) { diamond(k, .1); sg.fill(); sg.stroke(); } } // 置ける草地のマス：緑の薄い光
    if (place && place.k >= 0) {
      diamond(place.k, .06); sg.fillStyle = place.ok ? 'rgba(67,196,99,.55)' : 'rgba(226,87,76,.55)'; sg.fill();
      if (!place.ok) { const p = toPic(place.k), w = FIX.tw * .13, h = FIX.th * .13; sg.strokeStyle = '#fff'; sg.lineWidth = 5; sg.lineCap = 'round'; sg.beginPath(); sg.moveTo(p.x - w, p.y - h); sg.lineTo(p.x + w, p.y + h); sg.moveTo(p.x + w, p.y - h); sg.lineTo(p.x - w, p.y + h); sg.stroke(); } // 置けないマス：赤い×印
    }
    const all = byDepth(place && place.k >= 0 ? [...list, { t: place.kind, k: place.k, ghost: 1 }] : list);
    waving = [];
    all.forEach((b, i) => {
      const r = box(b.k); let im = spr[b.t];
      if (motion && !b.ghost && FLAGS[b.t]) { // 旗の布：手前の建物と重ならなければ、布を抜いた絵を置いて布は動きの層で描く
        const k = r.w / 512, fr = FLAGS[b.t].map(([x, y, w, h]) => ({ x: r.x + x * k, y: r.y + y * k, w: w * k, h: h * k }));
        if (flagFree[b.t] && !all.slice(i + 1).some(o => fr.some(f => overlap(f, box(o.k))))) { im = flagFree[b.t]; waving.push({ t: b.t, r }); }
      }
      sg.globalAlpha = b.ghost ? .7 : 1;
      const u = pop && !b.ghost && b.k === pop.k ? popU(now) : 1, q = u < 1 ? Math.sin(Math.PI * u) : 0; // 弾み：足元を軸に縦に伸びて、横は少し縮む
      const w = r.w * (1 - .05 * q), h = r.h * (1 + .12 * q);
      sg.drawImage(im, r.x + (r.w - w) / 2, r.y + r.h - h - (b.ghost ? 6 + Math.sin(now / 200) * 4 : 0), w, h);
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
  const popU = now => pop ? (now - pop.t0) / 200 : 1; // 弾みの進み（0.2秒で 1）
  function draw(list, place, now, calm) {
    if (!view.ok) return;
    calmNow = calm; curPlace = place;
    if (!!place !== wasPlace) { wasPlace = !!place; reclamp(); } // 建設の帯が出る・消える：隠れる高さが変わる
    if (fling && now - flingT > 120) fling = null; // 画面を離れていて draw が止まっていた：戻った時に滑らせない
    if (fling) { const r = C.applyFling(base, cam, fling, Math.max(0, Math.min(50, now - flingT)), innerWidth, innerHeight, ins); flingT = now; setCam(r.cam); fling = r.done ? null : r.fling; } // 離したあとの慣性
    if (pop && (calm || popU(now) >= 1)) pop = null;
    const sp = split(list); blds = sp.shown; // 格子の外の建物は描かず、タップも受けない
    if (sp.off !== noteN) { noteN = sp.off; note.textContent = offNote(sp.off); note.hidden = !sp.off; }
    const motion = !calm && motionOk, key = JSON.stringify([blds, place && [place.kind, place.k, place.ok, place.cells && place.cells.size], motion, F.s, F.dx, F.dy, pop && [pop.k, Math.round(popU(now) * 20)]]);
    const changed = key !== stillKey, bob = place && place.k >= 0 && !calm; // bob：置く前の建物の上下の揺れ
    if (!changed && (!(motion || bob) || now - lastMove < 33)) return; // 変わっていない／動き（置く前の揺れも）は 30fps まで
    if (changed) { const d = cv.dataset; d.cam = [F.s, F.dx, F.dy, cam.z].map(n => +n.toFixed(4)).join(','); d.pop = pop ? pop.k : ''; } // 確認用：今の見え方（s,dx,dy,倍率）と弾み中の建物
    if (changed || bob) { stillKey = key; paintStill(blds, place, now, motion); }
    lastMove = now;
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(still, 0, 0);
    if (motion) paintMotion(now / 1000);
    if (pop) { const u = popU(now), p = toPic(pop.k); picSpace(g); g.strokeStyle = `rgba(255,243,190,${(1 - u) * .85})`; g.lineWidth = 4 * (1 - u) + 1; // 小さな光の輪
      g.beginPath(); g.ellipse(p.x, p.y + FIX.th * .1, FIX.tw * (.3 + .4 * u), FIX.th * (.3 + .4 * u), 0, 0, Math.PI * 2); g.stroke(); }
  }
  function dispose() { cv.remove(); note.remove(); st.remove(); removeEventListener('resize', size); }
  return view;
}
