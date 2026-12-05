import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkName,foldName} from '../names.js';
test('通常名、12文字以内を許可',()=>{
  for(const s of ['ローマの島',' 勝浦 ', 'Scunthorpe','Sussex','島'.repeat(12)]) assert.equal(checkName(s).ok,true,s);
  for(const s of ['',null,123,'島'.repeat(13)]) assert.equal(checkName(s).ok,false);
});
test('制御文字、連絡先、URL、電話を拒否',()=>{
  for(const s of ['島\u200b','島\n','<島>','＜島＞','a@b.jp','abc.com','ｗｗｗ．ｘ','090-12345678','０９０１２３４５６７８']) assert.equal(checkName(s).ok,false,s);
});
test('表記揺れ・禁止語の拒否',()=>{
  assert.equal(foldName('ＳＨＩＴ'),'shit');
  for(const s of ['シネ','ｼﾈ','し・ね','ＦＵＣＫ','f.u.c.k']) assert.equal(checkName(s).ok,false,s);
});
test('ブラウザとサーバーの共有ファイルが一致',()=>{
  for(const f of ['names.js','names-ng.js']) assert.deepEqual(readFileSync(new URL('../'+f,import.meta.url)),readFileSync(new URL('../supabase/functions/island/'+f,import.meta.url)));
});
