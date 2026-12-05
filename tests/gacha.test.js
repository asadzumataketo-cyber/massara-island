import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newState, migrate, firstGacha, gachaRoll, TROOP_MAX, COIN_MAX, GACHA_REFUND, GACHA_FAVOR, rng, army, settle, genIsland, HOME } from '../rules.js';
const draws = (...values) => () => { assert.ok(values.length); return values.shift(); };
function ready() { const st=migrate(newState(1,'島')); firstGacha(st,()=>0); st.c=1000; Object.assign(st.r,{w:50,s:50,i:50,f:50}); return st; }
test('初回は無料・旧データの所有隊長を移行',()=>{
 const st=migrate(newState(1,'島')); assert.throws(()=>gachaRoll(st,()=>0,'c')); assert.equal(st.c,0);
 firstGacha(st,()=>0); assert.deepEqual(st.caps,['jupiter']); assert.equal(st.troops.mars,3);
 delete st.caps; migrate(st); assert.deepEqual(st.caps,['jupiter']); migrate(st); assert.deepEqual(st.caps,['jupiter']);
});
test('不足・不明な支払いは変化なし',()=>{
 const st=ready(); st.c=499; st.r.w=29; const before=JSON.stringify(st);
 for(const p of ['c','mat','other']) assert.throws(()=>gachaRoll(st,()=>0,p));
 assert.equal(JSON.stringify(st),before);
});
test('500アウルムで新隊長・選択中隊長は維持',()=>{
 const st=ready(); assert.deepEqual(gachaRoll(st,draws(0,.5),'c'),{kind:'captain',key:'neptune',n:1,refund:0});
 assert.equal(st.c,500); assert.deepEqual(st.caps,['jupiter','neptune']); assert.equal(st.captain,'jupiter');
});
test('重複隊長は得意な兵5人',()=>{
 const st=ready(); assert.deepEqual(gachaRoll(st,draws(0,0),'c'),{kind:'troops',key:GACHA_FAVOR.jupiter,n:5,refund:0});
 assert.equal(st.troops.mars,8);
});
test('素材払い、兵1〜3人、超過換金',()=>{
 const st=ready(); st.troops.mars=TROOP_MAX-1;
 assert.deepEqual(gachaRoll(st,draws(.99,0,.99),'mat'),{kind:'troops',key:'mars',n:1,refund:2*GACHA_REFUND});
 assert.equal(army(st),TROOP_MAX); assert.equal(st.c,1100);
 assert.deepEqual([st.r.w,st.r.s,st.r.i,st.r.f],[20,20,40,20]);
});
test('通貨上限を超えない',()=>{
 const st=ready(); st.troops.mars=TROOP_MAX; st.c=COIN_MAX-1;
 assert.equal(gachaRoll(st,draws(.9,0,.9),'mat').refund,1); assert.equal(st.c,COIN_MAX);
});
test('新隊長確率およそ10%、兵種は均等',()=>{
 const random=rng(123); let cap=0; const n={mars:0,diana:0,inf:0};
 for(let i=0;i<20000;i++){const st=ready(); st.caps=[]; st.captain='jupiter'; const out=gachaRoll(st,random,'c'); if(out.kind==='captain'||out.n===5)cap++; else n[out.key]++;}
 assert.ok(cap>1800&&cap<2200, String(cap)); for(const k in n) assert.ok(n[k]>5600&&n[k]<6400,k);
});
test('兵舎の訓練でも上限を超えず、既存の超過兵は削除しない',()=>{
 const st=ready(); st.troops.mars=TROOP_MAX+1; st.blds.push({t:'barracks',k:HOME+1,train:'mars'});
 const now=st.last+60000; settle(st,genIsland(st.seed),now,()=>.99); assert.equal(st.troops.mars,TROOP_MAX+1);
});

test('旧形式のボット島生成器には余分な所有一覧を追加しない',()=>{
 const st=newState(1,'bot'); firstGacha(st,()=>0); assert.equal(Object.hasOwn(st,'caps'),false); migrate(st); assert.deepEqual(st.caps,['jupiter']);
});

test('ログイン不能の固定ボットは旧形式のまま読み込める',()=>{const st=newState(1,'bot');firstGacha(st,()=>0);st.bot=true;const before=JSON.stringify(st);migrate(st);assert.equal(JSON.stringify(st),before);});
