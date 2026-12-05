import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {notifySettings,notificationText,pushConfig,normalizeToken,sendNotification} from '../supabase/functions/island/push.js';
test('通知の既定と個別のオフ',()=>{assert.deepEqual(notifySettings(),{attacked:true,troops:true,shield:true});assert.equal(notifySettings({attacked:false}).attacked,false);});
test('短い日本語通知と破壊率',()=>{assert.equal(notificationText('attacked',{name:'ローマ',pct:32}).body,'ローマに攻め込まれた！ 32%壊された');assert.ok(notificationText('troops'));assert.ok(notificationText('shield'));assert.equal(notificationText('x'),null);});
test('鍵がなければ通信しない',async()=>{let called=0;const result=await sendNotification({env:()=>undefined,kind:'attacked',tokens:[],fetcher:()=>{called++;throw Error();}});assert.equal(result.skipped,true);assert.equal(called,0);assert.equal(pushConfig(()=>undefined),null);});
test('通知オフなら通信しない',async()=>{let called=0;const result=await sendNotification({env:()=> 'dummy',settings:{attacked:false},kind:'attacked',tokens:[{platform:'ios',token:'ab'.repeat(32)}],fetcher:()=>{called++;throw Error();}});assert.equal(result.skipped,true);assert.equal(called,0);});
test('トークンを検証し、登録表はRLSと削除連動を持つ',()=>{assert.equal(normalizeToken('AB'.repeat(32),'ios'),'ab'.repeat(32));assert.equal(normalizeToken('abc/def','ios'),null);assert.equal(normalizeToken('abc','unknown'),null);const sql=readFileSync(new URL('../supabase/migrations/20261205_isl_push.sql',import.meta.url),'utf8');assert.match(sql,/enable row level security/);assert.match(sql,/on delete cascade/);});
