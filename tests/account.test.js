import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DELETE_TABLES, deletionProblem } from '../supabase/functions/island/account.js';

const now = Date.parse('2026-12-05T00:00:00Z');
const row = { name: '島の名前', secret_hash: 'hash', battle_until: null };
test('本人の合言葉と島名の完全一致が必要', () => {
  assert.equal(deletionProblem(row, 'hash', '島の名前', now), null);
  assert.equal(deletionProblem(row, '違う', '島の名前', now), 'auth');
  assert.equal(deletionProblem(null, 'hash', '島の名前', now), 'auth');
  for (const name of ['島の名前 ', ' 島の名前', '', null, 123]) {
    assert.equal(deletionProblem(row, 'hash', name, now), 'confirm');
  }
});
test('攻撃側・防衛側の戦闘中は削除を拒否する', () => {
  assert.equal(deletionProblem({...row, battle_until: new Date(now+1).toISOString()}, 'hash', row.name, now), 'battle');
  assert.equal(deletionProblem(row, 'hash', row.name, now, true), 'battle');
  assert.equal(deletionProblem({...row, battle_until: new Date(now).toISOString()}, 'hash', row.name, now), null);
});
test('SQLに削除対象4表と実行権限制限がある', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261205_isl_delete_account.sql', import.meta.url), 'utf8');
  assert.deepEqual(DELETE_TABLES, ['isl_battles', 'isl_raids', 'isl_code_uses', 'isl_players']);
  for (const table of DELETE_TABLES) assert.ok(sql.includes('delete from public.'+table));
  assert.match(sql, /for update/i);
  assert.match(sql, /revoke execute/i);
  assert.match(sql, /grant execute.*service_role/i);
});
