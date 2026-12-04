// 画面用とサーバー用の共有ファイルが、バイト単位で同じことを確認する
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const serverDir = join(root, 'supabase', 'functions', 'island');

for (const name of ['rules.js', 'battle.js']) {
  test(`${name} がサーバー側と同じバイト列である`, () => {
    const client = readFileSync(join(root, name));
    const server = readFileSync(join(serverDir, name));
    assert.ok(client.equals(server), `${name} の画面用とサーバー用が一致しない`);
  });
}
