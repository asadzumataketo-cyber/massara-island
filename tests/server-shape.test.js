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
