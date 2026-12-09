import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {N,BD} from '../rules.js';
import * as B from '../battle.js';
test('client/server byte equality',()=>assert.equal(readFileSync(new URL('../battle.js',import.meta.url),'utf8'),readFileSync(new URL('../supabase/functions/island/battle.js',import.meta.url),'utf8')));
const K=(x,z)=>z*N+x;
const T=Array.from({length:N*N},(_,k)=>Math.floor(k/N)===0?'sea':'grass');
test('all facilities have HP and wall damage does not count',()=>{
 for(const t of Object.keys(BD))assert.ok(B.DEFS[t]?.hp>0,t);
 const b=B.createBattle(B.snapshot({blds:[{t:'farm',k:K(5,5)},{t:'wall',k:K(6,5)}]},T),1,{troops:{mars:1}});
 b.blds[1].hp=0;assert.equal(B.summary(b).pct,0);b.blds[0].hp=0;assert.equal(B.summary(b).pct,100);
});
test('snapshot HP is preserved',()=>{
 const b=B.createBattle({T,blds:[{i:0,t:'hut',k:K(5,5),hp:300}]},1,{troops:{mars:1}});
 assert.equal(b.blds[0].max,300);assert.equal(B.summary(b).pct,0);
});
test('fuel return is not injury',()=>{
 const b=B.createBattle(B.snapshot({blds:[{t:'hut',k:K(12,12)}]},T),1,{cap:'hayabusa'});
 b.fallen.push({id:1,u:'hayabusa',side:'atk',why:'fuel'});assert.equal(B.summary(b).capDown,false);assert.equal(B.summary(b).used.cap,'hayabusa');
 b.fallen[0].why='down';assert.equal(B.summary(b).capDown,true);
});
test('defender archer misses',()=>{
 const s=B.snapshot({blds:[{t:'hut',k:K(6,3)}],troops:{diana:1}},T);let missed=false;
 for(let seed=1;seed<=20;seed++){const b=B.createBattle(s,seed,{troops:{mars:1}});B.command(b,{c:0,a:'put',u:'mars',k:K(6,1)});for(let i=0;i<60&&!B.isOver(b);i++){B.step(b);if(b.fx.some(f=>f.t==='bird'))missed=true;}}
 assert.ok(missed);
});
test('defender does not walk across water',()=>{
 const terrain=T.slice();for(let x=0;x<N;x++)terrain[K(x,3)]='water';
 const b=B.createBattle(B.snapshot({blds:[{t:'hut',k:K(6,5)}],troops:{mars:1}},terrain),1,{troops:{mars:1}});
 B.command(b,{c:0,a:'put',u:'mars',k:K(6,1)});
 for(let i=0;i<100&&!B.isOver(b);i++){B.step(b);for(const u of b.units.filter(u=>u.side==='def'))assert.ok(Math.floor(u.z/100)>=4);}
});
test('walls around hut do not suppress defenders',()=>{
 const b=B.createBattle(B.snapshot({blds:[{t:'hut',k:K(6,6)},...[K(5,6),K(7,6),K(6,5),K(6,7)].map(k=>({t:'wall',k}))],troops:{mars:3,diana:2,inf:1}},T),1,{troops:{mars:1}});
 assert.equal(b.units.filter(u=>u.side==='def').length,6);for(const u of b.units)assert.equal(b.at[u.tile],-1);
});
