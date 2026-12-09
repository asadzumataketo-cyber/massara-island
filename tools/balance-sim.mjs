import * as B from '../battle.js';
import {N} from '../rules.js';
export function simulate(B,N){
 const K=(x,z)=>z*N+x,T=Array.from({length:N*N},(_,k)=>{const x=k%N,z=Math.floor(k/N);return x>=4&&x<=21&&z>=4&&z<=21?'grass':'sea';});
 const core=[['hut',13,13],['farm',11,13],['house',15,13],['tower',13,9],['tower',13,17],['store',12,12],['barracks',14,12]];
 const scenarios=[['starter',core.slice(0,4),{mars:1,diana:1,inf:1}],['mid',core,{mars:4,diana:4,inf:4}],['fort',[...core,['wall',13,12],['wall',12,13],['wall',14,13],['wall',13,14]],{mars:7,diana:5,inf:8}]];
 const results=[];
 for(const [island,buildings,def] of scenarios)for(const n of [6,12])for(const [lineup,troops] of [['mars',{mars:n,diana:0,inf:0}],['diana',{mars:0,diana:n,inf:0}],['inf',{mars:0,diana:0,inf:n}],['mixed',{mars:n/3,diana:n/3,inf:n/3}]]){
 let wins=0,pct=0,loss=0;
 for(let seed=1;seed<=10;seed++){
 const snap=B.snapshot({blds:buildings.map(([t,x,z])=>({t,k:K(x,z)})),troops:def},T),army={troops,cap:'jupiter'},b=B.createBattle(snap,seed,army),cmds=[];
 for(const u of ['mars','diana','inf','jupiter'])for(let i=0;i<(u==='jupiter'?1:troops[u]);i++){const k=K(9+cmds.length%8,4);if(!B.canDeploy(b,u,k))throw Error('invalid deploy');cmds.push({c:cmds.length*2,a:'put',u,k});}
 const sum=B.summary(B.run(snap,seed,army,cmds));if(sum.pct<0||sum.pct>100)throw Error('invalid pct');wins+=Number(sum.pct>=50);pct+=sum.pct;loss+=Object.values(sum.lost).reduce((x,y)=>x+y,0);
 }results.push({island,n,lineup,wins,avgPct:pct/10,avgLost:loss/10});
 }return results;
}
console.table(simulate(B,N));
