import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('iOS設定は配布フォルダと仮IDを使う',()=>{const c=JSON.parse(read('capacitor.config.json'));assert.equal(c.appId,'com.example.insulalegionis');assert.equal(c.webDir,'www');assert.equal(c.appName,'レギオニス・アイランド');});
test('配布スクリプトは同梱ライブラリと元画面非変更を守る',()=>{const s=read('scripts/build-www.mjs');assert.match(s,/three\/build\/three.min.js/);assert.match(s,/join\(dest,'index.html'\)/);assert.ok(!s.includes("['tests'"));});
test('ネイティブ通知と振動の接続口がある',()=>{const s=read('native/bridge.js');for(const k of ['push_register','push_unregister','Haptics.notification','requestPermissions'])assert.ok(s.includes(k));});
