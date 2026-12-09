// サーバー（Deno）はここでは動かせないので、index.ts の文字列で最低限の形だけ確かめる
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = readFileSync(join(root, 'supabase', 'functions', 'island', 'index.ts'), 'utf8');
// コメントを除いた本文（コメント中の語に反応しないように）
const code = src.replace(/\/\/[^\n]*/g, '');

test('新しい4つの受け口がある', () => {
  for (const act of ['gacha0', 'train', 'battle_start', 'battle_end']) {
    assert.ok(code.includes(`act === '${act}'`), `act '${act}' がない`);
  }
});

test('battle.js を読み込んでいる', () => {
  assert.match(code, /import \* as B from '\.\/battle\.js';/);
});

test('読み込み（load）で必ず migrate をかける', () => {
  const load = code.slice(code.indexOf('async function load('), code.indexOf('async function saveRow('));
  assert.ok(load.includes('G.migrate('), 'load() の中に G.migrate( がない');
});

test('読み込み（load）で migrate のあとに migrateBlds をかけ、固定の島の草地へ建物を移す（state で保存される）', () => {
  const load = code.slice(code.indexOf('async function load('), code.indexOf('async function saveRow('));
  assert.ok(load.includes('G.migrateBlds('), 'load() の中に G.migrateBlds( がない');
  assert.ok(load.indexOf('G.migrate(') < load.indexOf('G.migrateBlds('), 'migrate より先に migrateBlds をかけている');
});

test('st の .army を直接読まない（army( 関数だけを使う）', () => {
  // 島の状態（A・D・st・x.st）の .army だけを禁止する。戦闘の行（bt.army）は別物
  const bad = code.match(/(\b(A|D|st)|\.st)\.army\b/g) || [];
  assert.deepEqual(bad, [], '.army の直接参照が残っている');
});

test('view に troops・captain・capRest・g0 を含める', () => {
  const v = code.slice(code.indexOf('function view('), code.indexOf('async function mine('));
  for (const k of ['troops:', 'captain:', 'capRest:', 'g0:']) assert.ok(v.includes(k), `view に ${k} がない`);
});

test('train は TROOPS の鍵だけを受け付ける', () => {
  assert.match(code, /Object\.hasOwn\(G\.TROOPS, /);
});

test('マイグレーションのSQLがある', () => {
  const sql = readFileSync(join(root, 'supabase', 'migrations', '20261204_isl_battles.sql'), 'utf8');
  assert.match(sql, /create table isl_battles/);
  assert.match(sql, /alter table isl_battles enable row level security;/);
  assert.match(sql, /alter table isl_players add column battle_until timestamptz/);
});

test('view が返す st にだけ army を足す（互換用）', () => {
  assert.match(code, /st: \{ \.\.\.st, army: G\.army\(st\) \}/);
});

test('攻める側に未完了の戦闘があれば battle_start を断る', () => {
  assert.match(code, /\.eq\('attacker', id\)\.eq\('done', false\)/);
});

test('守る側に段階の保護を付ける（Task 11 で pct>=50 固定から置き換え）', () => {
  assert.match(code, /const sh = G\.shieldMin\(sum\.pct\); if \(sh > 0\) dExtra\.shield_until = iso\(now \+ sh \* 60e3\)/);
});

test('守る側へ反映した後は done=false に戻さない', () => {
  assert.match(code, /if \(!defSaved\) await sb\.from\('isl_battles'\)\.update\(\{ done: false \}\)/);
});

test('締め切り後の battle_end は指示を使わない', () => {
  assert.match(code, /expired\(bt as BRow, Date\.now\(\)\) \? \[\] : b\.cmds/);
});

// ---- Task 11 ----
test('保護は段階（G.shieldMin）で付ける', () => {
  const fin = code.slice(code.indexOf('async function finishBattle('), code.indexOf('async function sweepExpired('));
  assert.match(fin, /G\.shieldMin\(sum\.pct\)/);
  assert.ok(!fin.includes('RAID_SHIELD_MIN'), '直接戦闘で RAID_SHIELD_MIN が残っている');
});

test('battle_start はエネルギーを確かめて使う', () => {
  const st = code.slice(code.indexOf('async function battleStart('), code.indexOf('async function retrySave('));
  assert.ok(st.includes("fail('エネルギーが足りません（フルメンで作れます）')"));
  assert.match(st, /G\.ENERGY\.battle/);
});

test('古い raid はエネルギーを見ない', () => {
  const at = code.slice(code.indexOf('async function attack('), code.indexOf('const BATTLE_MS'));
  assert.ok(!at.includes('ENERGY'));
});

test('延長は再現で効いていたらエネルギー15、足りなければ ext を除いて再現し直す', () => {
  const fin = code.slice(code.indexOf('async function finishBattle('), code.indexOf('async function sweepExpired('));
  assert.match(fin, /G\.ENERGY\.ext/);
  assert.match(fin, /\.a !== 'ext'/);
});

test('締めの長さは 偵察＋戦闘＋延長 のコマから', () => {
  assert.match(code, /BATTLE_MS = \(B\.SCOUT_TICKS \+ B\.BATTLE_TICKS \+ B\.EXT_TICKS\) \* 1000 \/ B\.TICK_HZ/);
});

test('power 列は総合力、ランキングは power→trophies の順', () => {
  assert.ok(!code.includes('G.power('), 'G.power が残っている');
  assert.match(code, /power: G\.total\(row\.st\)/);
  assert.match(code, /power: G\.total\(st\)/);
  assert.match(code, /\.order\('power', \{ ascending: false \}\)\.order\('trophies', \{ ascending: false \}\)/);
  assert.match(code, /myP = G\.total\(me\.st\)/);
});
