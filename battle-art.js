// 兵・隊長の仮の絵（canvas で描く）。ChatGPT の絵（assets/characters/・assets/enemies/）が届くまでの代わり。
// 本物と同じ作りの「横にコマを並べた1枚（右向き）」を返す：兵は12コマ（立ち1・歩き4・攻撃4・やられ3）、隊長は8コマ（立ち1・攻撃4・やられ3）。
// 左向きは呼び出し側が反転する。描くだけで状態は持たない（DOM は canvas の作成のみ）。
import { sheetLayout } from './battle-fixed-geo.js';

export const CAP_KINDS = ['jupiter', 'neptune', 'hayabusa'];
const FR = 112; // 1コマの一辺（本物は256。絵のコマ数は 幅÷高さ で読むので、大きさは自由）

// 配色：[布, 鎧・飾り]。敵は赤を紫と黒に変えた色違い（依頼文 B4）
const COL = {
  mars: [['#c0392b', '#d9b44a'], ['#5b2d82', '#26262b']],
  diana: [['#3f8a4f', '#8a5a2b'], ['#5b2d82', '#26262b']],
  inf: [['#c9a56b', '#8a6a3a'], ['#4a2a66', '#26262b']],
  jupiter: [['#2f5fc0', '#e8c547']], neptune: [['#1d9bb0', '#9fdbe6']], hayabusa: [['#8a6a3a', '#f5ecd5']]
};
const SKIN = '#f2c9a0', INK = '#2b2118';

// コマ番号 → { anim, k }（その動きの何コマ目か）
function which(lay, i) { for (const a of ['idle', 'walk', 'attack', 'hurt']) { const k = lay[a].indexOf(i); if (k >= 0) return { anim: a, k }; } return { anim: 'idle', k: 0 }; }

function ell(g, x, y, rx, ry, fill, stroke) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.stroke(); } }
function poly(g, pts, fill, stroke) { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) g.stroke(); }
function line(g, x0, y0, x1, y1, c, w) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }

// 1コマ：96×96 の設計用の座標で描く（足元は (48, 88)）
function figure(g, kind, enemy, { anim, k }) {
  const cap = CAP_KINDS.includes(kind), [cloth, trim] = COL[kind][enemy ? 1 : 0] || COL[kind][0];
  const walk = anim === 'walk', att = anim === 'attack', hurt = anim === 'hurt';
  const ph = walk ? k / 4 * Math.PI * 2 : 0, bob = walk ? -Math.abs(Math.sin(ph)) * 3 : 0;
  const lean = hurt ? -3 - k * 2 : att && (k === 1 || k === 2) ? 3 : 0, drop = hurt ? k * 3 : 0;
  g.lineJoin = g.lineCap = 'round'; g.lineWidth = 2.6; g.strokeStyle = INK;
  ell(g, 48, 88, cap ? 24 : 20, 6, 'rgba(0,0,0,.28)');
  g.save(); g.translate(48 + lean, 88 + bob + drop); g.scale(.84, .84); if (hurt && k === 2) g.rotate(-.5);
  if (kind === 'hayabusa') { // 鷹の翼：背中に広げる
    const f = att ? Math.sin(k * 1.4) * 8 : 0;
    poly(g, [[-6, -44], [-34, -62 - f], [-30, -34], [-12, -26]], trim, INK); poly(g, [[6, -44], [30, -66 - f], [28, -36], [10, -26]], trim, INK);
  }
  if (cap && kind !== 'hayabusa') poly(g, [[-12, -52], [-24, -14 + Math.sin(ph) * 2], [8, -10], [10, -50]], cloth, INK); // マント
  line(g, -5, -20, -5 + Math.sin(ph) * 5, 0, '#6b4a2b', 6); line(g, 6, -20, 6 - Math.sin(ph) * 5, 0, '#6b4a2b', 6); // 脚
  poly(g, [[-13, -52], [13, -52], [15, -18], [-15, -18]], kind === 'diana' || kind === 'inf' ? cloth : trim, INK); // 胴
  poly(g, [[-13, -52], [13, -52], [11, -42], [-11, -42]], kind === 'mars' ? cloth : cap ? cloth : trim, INK); // 肩
  g.fillStyle = trim; g.fillRect(-14, -30, 28, 5); // 帯
  ell(g, 1, -62, 10, 10, SKIN, INK); // 頭
  if (kind === 'mars') { poly(g, [[-11, -66], [-9, -78], [9, -78], [11, -66]], trim, INK); poly(g, [[-3, -78], [0, -90], [3, -78]], cloth, INK); } // 兜と赤い房
  else if (kind === 'diana') poly(g, [[-11, -64], [-8, -76], [8, -76], [11, -64], [4, -68]], cloth, INK); // 頭巾
  else if (kind === 'inf') ell(g, 1, -70, 10, 5, trim, INK); // 軽い帽子
  else if (kind === 'jupiter') { poly(g, [[-11, -66], [-9, -78], [9, -78], [11, -66]], trim, INK); line(g, 0, -80, 0, -92, '#9fd0ff', 3); }
  else if (kind === 'neptune') { poly(g, [[-11, -66], [-8, -78], [8, -78], [11, -66]], trim, INK); poly(g, [[-8, -78], [-12, -88], [-4, -80]], trim, INK); poly(g, [[8, -78], [12, -88], [4, -80]], trim, INK); }
  else { poly(g, [[-11, -66], [-8, -76], [8, -76], [11, -66]], trim, INK); poly(g, [[-10, -70], [-22, -76], [-12, -64]], '#fff', INK); poly(g, [[10, -70], [22, -76], [12, -64]], '#fff', INK); } // 翼の兜
  ell(g, 7, -62, 1.6, 1.6, INK); // 目
  // 武器：攻撃の k=0..3 で振る・引く・突く
  const sw = att ? [-1.1, -.3, .5, .1][k] : -.55;
  if (kind === 'mars') {
    ell(g, -15, -34, 9, 13, cloth, INK); ell(g, -15, -34, 3, 3, trim); // 盾
    g.save(); g.translate(14, -40); g.rotate(sw); line(g, 0, 0, 0, -26, '#dfe4ea', 4); line(g, -5, -3, 5, -3, trim, 3); g.restore();
    line(g, 12, -44, 14, -40, SKIN, 5);
  } else if (kind === 'diana') {
    const pull = att ? [0, 6, 8, 0][k] : 0;
    g.beginPath(); g.arc(20, -42, 22, -1.2, 1.2); g.strokeStyle = '#7a5233'; g.lineWidth = 3.4; g.stroke();
    line(g, 20 + 22 * Math.cos(-1.2), -42 + 22 * Math.sin(-1.2), 20 - pull, -42, '#efe6c8', 1.6); line(g, 20 + 22 * Math.cos(1.2), -42 + 22 * Math.sin(1.2), 20 - pull, -42, '#efe6c8', 1.6);
    if (!att || k < 3) line(g, 20 - pull, -42, 36, -42, '#d8d8d8', 2);
    line(g, 12, -46, 20, -42, SKIN, 5);
  } else if (kind === 'inf') {
    const th = att ? [0, 6, 12, 4][k] : 0;
    line(g, 6 + th, -26, 30 + th, -62, '#7a5233', 3.4); poly(g, [[30 + th, -62], [36 + th, -72], [34 + th, -60]], '#dfe4ea', INK);
    ell(g, -13, -34, 8, 8, trim, INK); ell(g, -13, -34, 2.6, 2.6, '#e9dcbc'); line(g, 10, -42, 14 + th, -42, SKIN, 5);
  } else if (kind === 'jupiter') {
    const up = att ? [-6, -14, -20, -4][k] : -4;
    line(g, 12, -44, 22, -52 + up, SKIN, 5); ell(g, 24, -56 + up, att ? 7 + k * 1.5 : 5, att ? 7 + k * 1.5 : 5, '#cfe8ff', '#6fa8e8');
    if (att && k > 0) { line(g, 24, -60 + up, 20, -84, '#fff6a8', 3); line(g, 20, -84, 28, -96, '#fff6a8', 2.4); }
    else line(g, 24, -61 + up, 24, -67 + up, '#fff6a8', 2);
  } else if (kind === 'neptune') {
    const th = att ? [0, 5, 10, 3][k] : 0;
    line(g, 6 + th, -14, 26 + th, -86, '#c9a75c', 3.4); line(g, 18 + th, -80, 18 + th, -92, '#c9a75c', 2.6); line(g, 26 + th, -86, 26 + th, -98, '#c9a75c', 2.6); line(g, 34 + th, -84, 34 + th, -94, '#c9a75c', 2.6); line(g, 18 + th, -82, 34 + th, -82, '#c9a75c', 2.6);
    line(g, 10, -44, 16 + th, -48, SKIN, 5);
  } else {
    g.save(); g.translate(14, -40); g.rotate(sw); line(g, 0, 0, 0, -22, '#dfe4ea', 3.6); g.restore(); line(g, 12, -44, 14, -40, SKIN, 5);
  }
  g.restore();
  if (hurt) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(255,70,50,.38)'; g.fillRect(0, 0, 96, 96); g.globalCompositeOperation = 'source-over'; }
}

// kind と side（'atk' 味方 / 'def' 敵）の仮の絵の1枚。隊長は敵にならない
export function placeholderSheet(kind, side) {
  const n = CAP_KINDS.includes(kind) ? 8 : 12, lay = sheetLayout(n), cv = document.createElement('canvas');
  cv.width = FR * n; cv.height = FR;
  const g = cv.getContext('2d');
  for (let i = 0; i < n; i++) {
    const f = document.createElement('canvas'); f.width = f.height = FR;
    const c = f.getContext('2d'); c.scale(FR / 96, FR / 96);
    figure(c, kind, side === 'def', which(lay, i));
    g.drawImage(f, i * FR, 0);
  }
  return cv;
}
