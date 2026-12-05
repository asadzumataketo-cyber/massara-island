import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {shouldRender} from '../power.js';
const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
test('PWA manifestの必須項目とアイコン指定',()=>{
 const m=JSON.parse(read('manifest.webmanifest'));
 assert.equal(m.name,'レギオニス・アイランド');assert.equal(m.display,'standalone');assert.equal(m.orientation,'portrait');assert.equal(m.theme_color,'#14213d');
 for(const size of ['192x192','512x512']) assert.ok(m.icons.some(i=>i.sizes===size&&i.purpose==='any'));
 assert.ok(m.icons.some(i=>i.purpose==='maskable'));
});
test('保存リストは公開静的ファイルのみ',()=>{
 const s=read('sw.js'); const m=s.match(/const PRECACHE = (\[[\s\S]*?\]);/);
 assert.ok(m); const paths=JSON.parse(m[1]);
 for(const p of paths) assert.ok(p.startsWith('./')&&!/tests\/|supabase\/|docs\/|tools\/|https?:/.test(p),p);
 assert.match(s,/req.method!=='GET'/);assert.match(s,/url.origin!==self.location.origin/);assert.match(s,/!staticURLs.has/);
});
test('非表示時は描画を止める',()=>{assert.equal(shouldRender({hidden:true}),false);assert.equal(shouldRender({hidden:false}),true);});
