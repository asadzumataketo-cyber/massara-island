// 固定の絵のホーム画面（?view=fixed）の決まりごと：旗・格子と絵の対応・建てられるマス・描く順・画面への収め方
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../fixed.js';
import { N, HOME, BD } from '../rules.js';
import { existsSync } from 'node:fs';

test('旗：固定の絵が標準。?view=3d の時だけ今の3D', () => {
  assert.equal(F.fixedOn(''), true);
  assert.equal(F.fixedOn('?view=fixed'), true);
  assert.equal(F.fixedOn('?a=1&grid=1'), true);
  assert.equal(F.fixedOn('?view=3d'), false);
  assert.equal(F.fixedOn('?a=1&view=3d'), false);
});

test('格子：島の真ん中（HOME）のマスの中心が原点に来る', () => {
  assert.deepEqual(F.toPic(HOME), { x: F.FIX.ox, y: F.FIX.oy });
});

test('格子：X が1増えると右下、Z が1増えると左下へ半マスずつ', () => {
  const a = F.toPic(HOME), x = F.toPic(HOME + 1), z = F.toPic(HOME + N);
  assert.deepEqual([x.x - a.x, x.y - a.y], [F.FIX.tw / 2, F.FIX.th / 2]);
  assert.deepEqual([z.x - a.x, z.y - a.y], [-F.FIX.tw / 2, F.FIX.th / 2]);
});

test('絵の上の点から、そのマスの k に戻せる（中心も、ひし形の端の近くも）', () => {
  for (const k of [HOME, HOME + 1, HOME - N, HOME + 2 * N - 3]) {
    const p = F.toPic(k);
    assert.equal(F.fromPic(p.x, p.y), k);
    assert.equal(F.fromPic(p.x + F.FIX.tw * .45, p.y), k);  // 右の角の手前
    assert.equal(F.fromPic(p.x, p.y - F.FIX.th * .45), k);  // 上の角の手前
  }
  const p = F.toPic(HOME);
  assert.notEqual(F.fromPic(p.x + F.FIX.tw * .55, p.y), HOME); // 右の角の先は隣のマス
});

test('格子の外（絵の端の外）は -1', () => {
  assert.equal(F.fromPic(-5000, -5000), -1);
  assert.equal(F.fromPic(F.FIX.ox, F.FIX.oy - F.FIX.th * (F.FIX.rows + 2)), -1);
});

test('マスク：行数×列数の文字で、建てられるのは # のマスだけ。格子の外は建てられない', () => {
  assert.equal(F.FIX.mask.length, F.FIX.rows);
  F.FIX.mask.forEach(s => assert.equal(s.length, F.FIX.cols));
  assert.equal(F.buildable(HOME), true); // 島の真ん中は草地
  const c0 = Math.round((N - 1) / 2) - (F.FIX.cols >> 1), r0 = Math.round((N - 1) / 2) - (F.FIX.rows >> 1);
  assert.equal(F.buildable(r0 * N + c0), F.FIX.mask[0][0] === '#');
  assert.equal(F.buildable(0), false);       // 格子の外
  assert.equal(F.buildable(N * N - 1), false);
});

test('置けるかの判定：ルールで置けても、マスクの外なら置けない。理由も返す', () => {
  const ok = { ok: true, why: '' };
  assert.deepEqual(F.placeCheck(ok, HOME), ok);
  const out = F.placeCheck(ok, 0);
  assert.equal(out.ok, false); assert.ok(out.why.length > 0);
  const no = { ok: false, why: '霧の中には建てられません' };
  assert.deepEqual(F.placeCheck(no, HOME), no); // ルールの理由が先
});

test('描く順：奥（X+Z が小さい）から手前へ。元の配列は変えない', () => {
  const blds = [{ t: 'house', k: HOME + N + 1 }, { t: 'hut', k: HOME }, { t: 'well', k: HOME - N - 1 }];
  const s = F.byDepth(blds);
  assert.deepEqual(s.map(b => b.t), ['well', 'hut', 'house']);
  assert.equal(blds[0].t, 'house');
});

test('画面への収め方：縦長は絵で画面を覆い、横長は絵全体を入れる。どちらも真ん中そろえ', () => {
  const p = F.fit(390, 844);
  assert.ok(p.s * F.FIX.iw >= 390 - 1e-6 && p.s * F.FIX.ih >= 844 - 1e-6);
  assert.ok(Math.abs(p.dx + p.s * F.FIX.iw / 2 - 195) < 1e-6);
  const q = F.fit(844, 390);
  assert.ok(q.s * F.FIX.ih <= 390 + 1e-6 && q.s * F.FIX.iw <= 844 + 1e-6);
  assert.ok(Math.abs(q.dy + q.s * F.FIX.ih / 2 - 195) < 1e-6);
});

test('建物の絵：島に置ける建物すべてに絵のファイルがある。背景の絵のパスは1か所', () => {
  for (const t of Object.keys(BD)) assert.ok(existsSync(new URL('../' + F.sprite(t), import.meta.url)), t);
  assert.equal(typeof F.FIX.bg, 'string');
  assert.ok(existsSync(new URL('../' + F.FIX.bg, import.meta.url)));
});

test('格子の内外：外の建物は固定ホームでは描かない。数は案内に使う（データは変えない）', () => {
  assert.equal(F.inGrid(HOME), true);
  assert.equal(F.inGrid(0), false);
  const blds = [{ t: 'hut', k: HOME }, { t: 'wall', k: 0 }, { t: 'tower', k: N * N - 1 }];
  const keep = JSON.stringify(blds);
  assert.deepEqual(F.split(blds), { shown: [blds[0]], off: 2 });
  assert.equal(JSON.stringify(blds), keep);
  assert.equal(F.offNote(0), '');
  assert.match(F.offNote(2), /島の外の建物 2 棟（\?view=3d で見えます）/);
});

test('建物の絵の一覧：島に置ける全種類（1枚でも読めなければ3Dへ戻すため）', () => {
  assert.deepEqual([...F.spriteKinds()].sort(), Object.keys(BD).sort());
});

test('画面と絵の座標の行き来は1か所（後で拡大を足す時もここだけ）', () => {
  const v = { s: .5, dx: -40, dy: 12 };
  assert.deepEqual(F.picToScreen(v, 100, 200), { x: 10, y: 112 });
  assert.deepEqual(F.screenToPic(v, 10, 112), { x: 100, y: 200 });
});

test('水のきらめきの場所：水の色の点だけを、同じ絵なら毎回同じに選ぶ', () => {
  const w = 4, h = 2, px = [];
  const put = (r, g, b) => px.push(r, g, b, 255);
  put(30, 150, 210); put(110, 170, 60); put(40, 170, 220); put(200, 190, 150);
  put(110, 170, 60); put(25, 120, 200); put(110, 170, 60); put(110, 170, 60);
  const a = F.waterSpots(px, w, h, 10, 7), b = F.waterSpots(px, w, h, 10, 7);
  assert.deepEqual(a, b);
  assert.ok(a.length > 0 && a.length <= 10);
  const water = new Set(['0,0', '2,0', '1,1']);
  a.forEach(p => assert.ok(water.has(p.x + ',' + p.y), JSON.stringify(p)));
});

test('旗の揺れ：揺らす建物の旗の範囲は絵（512四方）の中', () => {
  for (const [t, rs] of Object.entries(F.FLAGS)) {
    assert.ok(t in BD, t);
    rs.forEach(([x, y, w, h]) => assert.ok(x >= 0 && y >= 0 && x + w <= 512 && y + h <= 512));
  }
});
