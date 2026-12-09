import * as B from '../battle.js';
import {N} from '../rules.js';
export function compareCaptains(B,N){
 const K=(x,z)=>z*N+x,T=Array.from({length:N*N},(_,k)=>{const x=k%N,z=Math.floor(k/N);return x>=4&&x<=21&&z>=4&&z<=21?'grass':'sea';});
 const islands=[['starter',[['hut',13,13],['farm',11,13],['tower',13,10]],{mars:1,diana:0,inf:1}],['mid',[['hut',13,13],['farm',11,13],['house',15,13],['tower',13,9],['tower',13,17],['store',12,12],['barracks',14,12]],{mars:4,diana:4,inf:4}]];
 const out=[];
 for(const [island,buildings,def] of islands)for(const cap of ['jupiter','neptune','hayabusa'])for(const [formation,troops] of [['starter',{mars:3,diana:0,inf:0}],['mixed',{mars:4,diana:4,inf:4}]]){
 let wins=0,pct=0,injuries=0,loss=0;
 for(let seed=1;seed<=10;seed++){
 const snap=B.snapshot({blds:buildings.map(([t,x,z])=>({t,k:K(x,z)})),troops:def},T),army={troops,cap},b=B.createBattle(snap,seed,army),cmds=[];
 const capTile=cap==='neptune'?K(13,22):cap==='hayabusa'?K(13,13):K(13,4);
 if(!B.canDeploy(b,cap,capTile))throw Error('invalid captain position');
 cmds.push({c:0,a:'put',u:cap,k:capTile});
 for(const u of ['mars','diana','inf'])for(let i=0;i<troops[u];i++)cmds.push({c:2+cmds.length*2,a:'put',u,k:K(12+i%3,4)});
 const s=B.summary(B.run(snap,seed,army,cmds));wins+=Number(s.pct>=50);pct+=s.pct;injuries+=Number(s.capDown);loss+=Object.values(s.lost).reduce((a,b)=>a+b,0);
 }
 out.push({island,formation,cap,wins,pct:pct/10,injuries,loss:loss/10});
 }return out;
}
console.table(compareCaptains(B,N));
