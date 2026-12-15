// 絵の島の上の戦闘（battle-fixed-geo.js）の純粋な部分：座標→画面、深さ順、向き、建物の壊れ方、絵の名前、固定カメラ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { N, genIsland, isLand, nb } from '../rules.js';
import { FIX, toPic, picToScreen } from '../fixed.js';
import {
  tilePos, picTile, drawOrder, faceOf, bldLook, sheetLayout, frameIndex, unitArt, artFiles, battleView, reachTiles, UNIT_PX, neededArt, withTimeout
} from '../battle-fixed-geo.js';

const cx = k => (k % N) * 100 + 50, cz = k => (k / N | 0) * 100 + 50; // battle.js と同じ：タイル k の中心
const T = genIsland(1);

test('兵の位置：タイルの中心は、ホームの建物と同じ toPic の点になる', () => {
  for (const k of [0, 13 * N + 13, 12 * N + 12, 351, 25 * N + 25, 7 * N + 20]) {
    const p = tilePos(cx(k), cz(k)), q = toPic(k);
    assert.ok(Math.abs(p.x - q.x) < 1e-9 && Math.abs(p.y - q.y) < 1e-9, 'k=' + k);
  }
});
test('兵の位置：+X に半タイル進むと、右下へ 1/4 マス分ずれる（1/100 タイルの連続値）', () => {
  const a = tilePos(cx(300), cz(300)), b = tilePos(cx(300) + 50, cz(300));
  assert.ok(Math.abs(b.x - a.x - FIX.tw / 4) < 1e-9 && Math.abs(b.y - a.y - FIX.th / 4) < 1e-9);
  const c = tilePos(cx(300), cz(300) + 50);
  assert.ok(Math.abs(c.x - a.x + FIX.tw / 4) < 1e-9 && Math.abs(c.y - a.y - FIX.th / 4) < 1e-9, '+Z は左下');
});
test('絵の上の点 → タイル：26×26 の全部で往復でき、格子（13×13）の外の海でも効く', () => {
  for (let k = 0; k < N * N; k++) { const p = toPic(k); assert.equal(picTile(p.x, p.y), k, 'k=' + k); }
  const p = toPic(5 * N + 5); // 島の外の海
  assert.equal(picTile(p.x + 3, p.y - 2), 5 * N + 5);
  assert.equal(picTile(-5000, 40), -1);
  assert.equal(picTile(toPic(0).x - FIX.tw, toPic(0).y), -1, '26×26 の外は -1');
});

test('深さ順：奥（X+Z が小さい）から手前へ。同じ深さは左から、それも同じなら出てきた順', () => {
  const items = [
    { id: 1, x: cx(300) + 100, z: cz(300) + 100 }, // 手前
    { id: 2, x: cx(300), z: cz(300) },             // 奥
    { id: 3, x: cx(300) + 100, z: cz(300) },       // 同じ深さの右
    { id: 4, x: cx(300), z: cz(300) + 100 },       // 同じ深さの左
    { id: 5, x: cx(300), z: cz(300) + 100 }        // 4 と同じ場所
  ];
  assert.deepEqual(drawOrder(items).map(o => o.id), [2, 4, 5, 3, 1]);
  assert.deepEqual(items.map(o => o.id), [1, 2, 3, 4, 5], '元の並びは変えない');
});
test('深さ順：タイルの途中（1/100 単位）の兵も滑らかに前後する', () => {
  const a = { id: 1, x: 1050, z: 1050 }, b = { id: 2, x: 1051, z: 1050 };
  assert.deepEqual(drawOrder([b, a]).map(o => o.id), [1, 2]);
});

test('向き：進む方向の画面上の左右。真上・真下に動く時は今の向きのまま', () => {
  assert.equal(faceOf(-1, 8, 0), 1, '+X は右下へ＝右向き');
  assert.equal(faceOf(1, -8, 0), -1, '-X は左上へ＝左向き');
  assert.equal(faceOf(1, 0, 8), -1, '+Z は左下へ＝左向き');
  assert.equal(faceOf(-1, 0, -8), 1, '-Z は右上へ＝右向き');
  assert.equal(faceOf(1, 8, 8), 1, '斜め（画面の真下）は変えない');
  assert.equal(faceOf(-1, -8, -8), -1);
  assert.equal(faceOf(1, 0, 0), 1, '動かなければそのまま');
});

test('建物の壊れ方：壊した割合に合わせて暗く・小さく。壊れたら崩れた見た目と煙', () => {
  const full = bldLook(300, 300);
  assert.deepEqual([full.dead, full.scale, full.dim, full.smoke], [false, 1, 0, 0]);
  let prev = full;
  for (const hp of [270, 210, 150, 90, 30, 1]) {
    const l = bldLook(hp, 300);
    assert.ok(!l.dead && l.dim >= prev.dim && l.scale <= prev.scale && l.smoke >= prev.smoke, 'hp=' + hp);
    prev = l;
  }
  assert.ok(prev.dim > 0 && prev.scale < 1, '壊れかけは少し暗く小さい');
  const dead = bldLook(0, 300);
  assert.ok(dead.dead && dead.scale <= .6 && dead.dim >= prev.dim && dead.smoke > 0, '壊れた：小さく暗く、煙がくすぶる');
  assert.ok(bldLook(150, 300).dim > 0 && bldLook(150, 300).dim < dead.dim, '半分は、壊れきる前の暗さ');
});

test('絵の枠：コマの数（12＝兵、8＝隊長）から、立ち・歩き・攻撃・やられの範囲が決まる', () => {
  const t = sheetLayout(12), c = sheetLayout(8);
  assert.deepEqual([t.idle, t.walk, t.attack, t.hurt], [[0], [1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11]]);
  assert.deepEqual([c.idle, c.walk, c.attack, c.hurt], [[0], [0], [1, 2, 3, 4], [5, 6, 7]], '隊長は歩きの絵が無い：立ちのまま');
  assert.equal(sheetLayout(5), null, '知らない枚数は使わない');
  assert.equal(frameIndex(t, 'walk', 0), 1);
  assert.equal(frameIndex(t, 'walk', .13), 2);
  assert.equal(frameIndex(t, 'walk', .52), 1, '歩きは繰り返す');
  assert.equal(frameIndex(t, 'attack', 0), 5);
  assert.equal(frameIndex(t, 'hurt', 99), 11, 'やられは最後のコマで止まる');
  assert.equal(frameIndex(t, 'idle', 3), 0);
});

test('絵のファイル名：B1・B2・B4 の依頼文どおり。敵は右向きだけ（左は反転）', () => {
  assert.equal(unitArt('mars', 'atk', 'right'), 'assets/characters/mars_right.webp');
  assert.equal(unitArt('diana', 'atk', 'left'), 'assets/characters/diana_left.webp');
  assert.equal(unitArt('jupiter', 'atk', 'right'), 'assets/characters/jupiter_right.webp');
  assert.equal(unitArt('inf', 'def', 'right'), 'assets/enemies/enemy_inf_right.webp');
  assert.equal(unitArt('inf', 'def', 'left'), null, '敵の左向きの絵は無い（右向きを反転して使う）');
});
test('絵の一覧：manifest に載ったものだけ読む（無い絵を取りに行かない）', () => {
  assert.deepEqual(artFiles(null), []);
  assert.deepEqual(artFiles({ files: ['characters/mars_right.webp', 'fx/explosion.png', 5, '../x.png', 'characters/../../a.png'] }), ['assets/characters/mars_right.webp', 'assets/fx/explosion.png']);
});

// 固定カメラ：島全体が、上の表示と下の札に隠れず、縦長でも横長でも収まる
const viewCases = [[390, 844, { top: 78, bottom: 124 }], [360, 740, { top: 78, bottom: 124 }], [844, 390, { top: 70, bottom: 110 }], [1280, 800, { top: 70, bottom: 110 }]];
for (const [W, H, ins] of viewCases) {
  test(`固定カメラ ${W}×${H}：置ける岸も海のマスも全部、画面の中（上下の表示を避けて）に入る`, () => {
    const v = battleView(W, H, T, ins), tiles = reachTiles(T);
    assert.ok(tiles.length > 100);
    for (const k of tiles) {
      const p = toPic(k), s = picToScreen(v, p.x, p.y);
      assert.ok(s.x >= 0 && s.x <= W && s.y >= ins.top && s.y <= H - ins.bottom, `k=${k} (${s.x | 0},${s.y | 0})`);
    }
    // 建物の絵（足元から上へ、マスの横幅×spr の高さ）も隠れない
    for (let k = 0; k < N * N; k++) if (isLand(T[k])) {
      const p = toPic(k), top = picToScreen(v, p.x, p.y + FIX.th * FIX.foot - FIX.tw * FIX.spr);
      assert.ok(top.y >= ins.top - 1, `絵の上端 k=${k} y=${top.y | 0}`);
    }
  });
}
test('固定カメラ：兵の絵の大きさは、島の絵に対してマスより小さく隊長が大きい', () => {
  assert.ok(UNIT_PX.troop < FIX.tw && UNIT_PX.cap > UNIT_PX.troop && UNIT_PX.cap <= FIX.tw * 1.2);
});
test('置けるマス：陸と、陸に面した海だけ', () => {
  const r = reachTiles(T);
  for (const k of r) assert.ok(isLand(T[k]) || nb(k).some(j => isLand(T[j])));
  assert.ok(!r.includes(0), '島から遠い海は含めない');
});

test('出る種類の絵だけ読む：出撃しない兵・出ない守備兵の絵は読まない（fx は全部）', () => {
  const all = artFiles({ files: ['characters/mars_right.webp', 'characters/diana_right.webp', 'characters/jupiter_right.webp', 'characters/neptune_right.webp', 'enemies/enemy_mars_right.webp', 'enemies/enemy_inf_right.webp', 'fx/explosion.png'] });
  assert.deepEqual(neededArt(all, ['mars', 'jupiter'], ['mars']), ['assets/characters/mars_right.webp', 'assets/characters/jupiter_right.webp', 'assets/enemies/enemy_mars_right.webp', 'assets/fx/explosion.png']);
  assert.deepEqual(neededArt(all, [], []), ['assets/fx/explosion.png']);
});
test('読み込みの時間切れ：止まったままでも ms 後に fallback で進む。失敗しても進む。早く終われば結果を返す', async () => {
  const t0 = Date.now();
  assert.equal(await withTimeout(new Promise(() => { }), 30, 'late'), 'late', '永久に止まる読み込み');
  assert.ok(Date.now() - t0 < 500);
  assert.equal(await withTimeout(Promise.reject(new Error('x')), 1000, 'failed'), 'failed', '失敗');
  assert.equal(await withTimeout(Promise.resolve('ok'), 1000, 'late'), 'ok', '間に合った');
});
