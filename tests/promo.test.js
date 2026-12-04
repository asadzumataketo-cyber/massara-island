// プロモコードの判定（純粋な部分）と、サーバー・移行ファイルの形の検証
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { newState, migrate, COIN_MAX, CUR } from '../rules.js';
import { normalizeCode, validReward, clipReward, codeProblem, takeToken, logText } from '../supabase/functions/island/promo.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('normalizeCode 前後の空白を取り大文字にする', () => {
  assert.equal(normalizeCode('  abc-123 '), 'ABC-123');
  assert.equal(normalizeCode('Hello'), 'HELLO');
});

test('normalizeCode 4〜20文字の英数字とハイフン以外は null', () => {
  for (const bad of ['abc', 'a'.repeat(21), 'ab cd', 'あいうえお', 'ab_cd', 'ab;--', '', '   ', null, undefined, 123, {}, ['ABCD']]) {
    assert.equal(normalizeCode(bad), null, JSON.stringify(bad));
  }
  assert.equal(normalizeCode('abcd'), 'ABCD');
  assert.equal(normalizeCode('a'.repeat(20)), 'A'.repeat(20));
});

test('validReward 鍵は w s f i e だけ・値は正の整数', () => {
  assert.equal(validReward({ w: 100, e: 20 }), true);
  assert.equal(validReward({ w: 1, s: 1, f: 1, i: 1, e: 1 }), true);
  for (const bad of [{}, null, undefined, [], 'w', { x: 5 }, { w: 5, army: 1 }, { w: 0 }, { w: -3 }, { w: 1.5 }, { w: '10' }, { w: NaN }, { w: Infinity }, { w: 1e9 }]) {
    assert.equal(validReward(bad), false, JSON.stringify(bad));
  }
});

test('clipReward 倉庫の上限で切り、エネルギーはエネルギー上限で切る', () => {
  const r = { w: 40, s: 0, f: 10, i: 3, e: 55 };
  // 木は上限50まであと10、エネルギーは上限60まであと5
  assert.deepEqual(clipReward(r, { w: 100, e: 20 }, 50, 60), { w: 10, e: 5 });
  // 満タンの素材は got に含めない
  assert.deepEqual(clipReward({ w: 50, e: 60 }, { w: 5, e: 5 }, 50, 60), {});
  // 上限に収まるなら全部もらえる。もらえない種類（0）は got に含めない
  assert.deepEqual(clipReward(r, { s: 30, i: 10 }, 150, 60), { s: 30, i: 10 });
  // 上限より多く持っている（倉庫を壊した等）時にマイナスにならない
  assert.deepEqual(clipReward({ w: 80 }, { w: 10 }, 50, 60), {});
});

test('validReward アウルム c と fill:true を許す', () => {
  assert.equal(validReward({ c: 50000, fill: true }), true);
  assert.equal(validReward({ fill: true }), true);
  assert.equal(validReward({ c: 1 }), true);
  for (const bad of [{ fill: false }, { fill: 1 }, { fill: 'true' }, { c: 0 }, { c: 1.5 }, { c: 1e8 }, { fill: true, z: 1 }]) {
    assert.equal(validReward(bad), false, JSON.stringify(bad));
  }
});

test('clipReward アウルムは上限 COIN_MAX で切る', () => {
  assert.equal(COIN_MAX, 9999999);
  assert.deepEqual(clipReward({}, { c: 50000 }, 50, 60, 0), { c: 50000 });
  assert.deepEqual(clipReward({}, { c: 50000 }, 50, 60, 9990000), { c: 9999 });
  assert.deepEqual(clipReward({}, { c: 50000 }, 50, 60, COIN_MAX), {});
});

test('clipReward fill は 木・石・鉄・食料を倉庫上限まで、エネルギーをエネルギー上限まで満たす', () => {
  const r = { w: 10, s: 50, f: 0, i: 7, e: 20 };
  assert.deepEqual(clipReward(r, { fill: true }, 150, 100, 0), { w: 140, f: 150, i: 143, e: 80, s: 100 });
  // アウルムは fill では増えない
  assert.deepEqual(clipReward(r, { c: 5, fill: true }, 50, 60, 3), { w: 40, f: 50, i: 43, e: 40, c: 5 });
});

test('clipReward fill と個別量は大きい方（個別が大きくても上限で切る）', () => {
  // 個別量 w:30 は room(40) より小さい → fill の 40。個別 s:500 は s の room が 0 なので出ない
  assert.deepEqual(clipReward({ w: 10, s: 50 }, { w: 30, s: 500, fill: true }, 50, 60, 0), { w: 40, f: 50, i: 50, e: 60 });
});

test('newState と migrate: アウルム c は無ければ 0', () => {
  assert.equal(newState(1, 'x').c, 0);
  const st = newState(1, 'x'); delete st.c;
  assert.equal(migrate(st).c, 0);
  st.c = 123; assert.equal(migrate(st).c, 123);
});

test('codeProblem 無い・期限切れ・上限・正常を見分ける', () => {
  const now = Date.parse('2026-12-04T00:00:00Z');
  assert.equal(codeProblem(null, now), 'none');
  assert.equal(codeProblem({ uses: 0, max_uses: null, expires_at: null }, now), null);
  assert.equal(codeProblem({ uses: 999, max_uses: null, expires_at: null }, now), null);
  assert.equal(codeProblem({ uses: 4, max_uses: 5, expires_at: null }, now), null);
  assert.equal(codeProblem({ uses: 5, max_uses: 5, expires_at: null }, now), 'full');
  assert.equal(codeProblem({ uses: 0, max_uses: null, expires_at: '2026-12-03T23:59:59Z' }, now), 'expired');
  assert.equal(codeProblem({ uses: 0, max_uses: null, expires_at: '2026-12-04T00:00:01Z' }, now), null);
  // 期限切れと上限の両方なら期限切れを先に言う
  assert.equal(codeProblem({ uses: 5, max_uses: 5, expires_at: '2020-01-01T00:00:00Z' }, now), 'expired');
});

test('takeToken 1分に10回まで。窓が過ぎたら数え直す', () => {
  let w;
  for (let i = 0; i < 10; i++) { w = takeToken(w, 1000 + i); assert.ok(w, `${i + 1}回目は通る`); }
  assert.equal(takeToken(w, 1000 + 10), null, '11回目は止まる');
  assert.equal(takeToken(w, 1000 + 59999), null);
  const again = takeToken(w, 1000 + 60000);
  assert.deepEqual(again, [61000, 1]);
  // 壊れた値でも落ちない
  assert.deepEqual(takeToken('x', 5), [5, 1]);
});

test('logText 増えた分を「木+100」「50000アウルム」の形で書く', () => {
  assert.equal(logText('SPRING-1', { w: 100, e: 20 }, { w: 100, e: 20 }), 'プロモコード SPRING-1 で 木+100・エネルギー+20');
  assert.equal(logText('TAKEMIN', { w: 5, c: 50000 }, { w: 5, c: 50000 }), 'プロモコード TAKEMIN で 木+5・50000アウルム');
});

test('logText fill は「倉庫いっぱいの素材」と書く', () => {
  assert.equal(logText('TAKEMIN', { w: 40, f: 50, c: 50000 }, { c: 50000, fill: true }), 'プロモコード TAKEMIN で 50000アウルム・倉庫いっぱいの素材');
  assert.equal(logText('TAKEMIN', { c: 50000 }, { c: 50000, fill: true }), 'プロモコード TAKEMIN で 50000アウルム');
});

test('logText 何も増えなかった時', () => {
  assert.equal(logText('ABCD', {}, { w: 5 }), 'プロモコード ABCD を使った（増えるものがありませんでした）');
});

test('表に出る文言に「コイン」を使わない', () => {
  assert.equal(CUR.c, 'アウルム');
  assert.ok(!/コイン/.test(logText('ABCD', { c: 5 }, { c: 5 })));
  for (const f of ['rules.js', 'supabase/functions/island/promo.js', 'supabase/functions/island/index.ts']) {
    assert.ok(!/コイン/.test(readFileSync(join(root, f), 'utf8')), f + ' に「コイン」がある');
  }
});

// ---- サーバーと移行ファイルの形 ----
const src = readFileSync(join(root, 'supabase', 'functions', 'island', 'index.ts'), 'utf8');
const code = src.replace(/\/\/[^\n]*/g, '');

test('サーバーに redeem の受け口があり、promo.js を読み込んでいる', () => {
  assert.ok(code.includes("act === 'redeem'"));
  assert.match(code, /import \* as P from '\.\/promo\.js';/);
});

test('redeem は 使用記録→uses加算→素材保存 の順で、失敗したら使用記録を消す', () => {
  const fn = code.slice(code.indexOf('async function redeem('), code.indexOf('Deno.serve('));
  const iUse = fn.indexOf("from('isl_code_uses').insert"), iUp = fn.indexOf("from('isl_codes').update"), iSave = fn.indexOf('retrySave(');
  assert.ok(iUse > 0 && iUp > iUse && iSave > iUp, '順番が違う');
  assert.match(fn, /from\('isl_code_uses'\)\.delete\(\)/, '巻き戻しがない');
  assert.match(fn, /\.eq\('uses', /, 'uses の加算が条件付きでない');
  assert.match(fn, /23505/, '主キー違反（もう使った）を見ていない');
});

test('redeem は保存が成功した後は巻き戻さない（load は try の外・巻き戻しは保存前だけ）', () => {
  const fn = code.slice(code.indexOf('async function redeem('), code.indexOf('Deno.serve('));
  const iSaved = fn.indexOf('saved = true'), iCatch = fn.indexOf('catch (e)'), iLoad = fn.indexOf('view(await load(id))');
  assert.ok(iSaved > 0, '保存成功の印がない');
  assert.ok(iSaved < iCatch, '印は catch より前に立てる');
  assert.ok(iLoad > iCatch, '返す状態の load が try の中にある');
  const catchPart = fn.slice(iCatch, iLoad);
  assert.match(catchPart, /if \(saved\) throw e;/, 'saved の時は巻き戻さず投げ直す');
  assert.ok(catchPart.indexOf('if (saved) throw e;') < catchPart.indexOf('undoUse'), '巻き戻しより前に saved を見る');
  assert.match(catchPart, /try \{ await undoUse\(\); \} catch/, '使用記録の削除失敗で後続の戻しが飛ばない');
});

test('移行ファイル: 2つの表があり、RLS を有効にしてポリシーは作らない', () => {
  const sql = readFileSync(join(root, 'supabase', 'migrations', '20261204_isl_codes.sql'), 'utf8');
  assert.match(sql, /create table isl_codes/);
  assert.match(sql, /create table isl_code_uses/);
  assert.match(sql, /alter table isl_codes enable row level security;/);
  assert.match(sql, /alter table isl_code_uses enable row level security;/);
  assert.ok(!/create policy/i.test(sql), 'ポリシーを作ってはいけない');
  assert.match(sql, /primary key \(player, code\)/);
  assert.match(sql, /references isl_players\(id\) on delete cascade/);
  assert.match(sql, /references isl_codes\(code\) on delete cascade/);
});
