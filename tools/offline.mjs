// 既存の確認スクリプトを、本番のサーバーにつながずに動かす包み。
// 使い方：node tools/offline.mjs battle-check.mjs layout
//   Playwright のブラウザが作る画面すべてで、島の API（functions/v1/island）への通信を tools/fake-island.mjs の返事に差し替えてから、
//   tools/<スクリプト> を同じ引数で読み込む。資格情報と攻め先は偽のものを渡す（本物は要らない）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { api, setFoe } from './fake-island.mjs';
setFoe('みかん畑'); // 家のある島（固定の島の上で battle-check の quit・ext・layout が通ることを確かめた攻め先）

const require = createRequire(import.meta.url);
const pw = require('playwright');
const [script, mode] = process.argv.slice(2);
const cred = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'offline-')), 'cred.json');
fs.writeFileSync(cred, JSON.stringify({ id: 'b07b07b0-0000-4000-8000-0000000000aa', secret: 'x' }));
const fake = r => { const b = JSON.parse(r.request().postData() || '{}'); r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(api(b)) }); };
const launch = pw.chromium.launch.bind(pw.chromium);
pw.chromium.launch = async (...a) => {
  const br = await launch(...a), nc = br.newContext.bind(br), np = br.newPage.bind(br);
  br.newContext = async o => { const c = await nc(o); await c.route('**/functions/v1/island', fake); return c; };
  br.newPage = async o => { const p = await np(o); await p.route('**/functions/v1/island', fake); return p; };
  return br;
};
process.argv = [process.argv[0], path.join(path.dirname(fileURLToPath(import.meta.url)), script), mode, cred, 'b07b07b0-0000-4000-8000-000000000002'];
await import(pathToFileURL(process.argv[1]).href);
