import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {targetProblem,reportProblem,blockedTargets,hideBlocked} from '../supabase/functions/island/safety.js';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',c='33333333-3333-4333-8333-333333333333';
test('通報の自己指定、無効なID、理由、長文を拒否',()=>{
 assert.equal(reportProblem(a,b,'name',''),null);
 for(const target of [a,'x',null]) assert.ok(targetProblem(a,target));
 assert.ok(reportProblem(a,b,'spam',''));
 assert.ok(reportProblem(a,b,'other','a'.repeat(301)));
});
test('ブロックは双方を対戦から除外しランキングの名前を隠す',()=>{
 const ids=blockedTargets(a,[{player:a,target:b},{player:c,target:a}]);
 assert.deepEqual([...ids],[b,c]);
 assert.deepEqual(hideBlocked([{id:a,name:'A'},{id:b,name:'B'}],ids),[{id:a,name:'A'},{id:b,name:'（ブロック中）'}]);
});
test('日単位の二重通報防止とRLS、削除連動',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20261205_isl_safety.sql',import.meta.url),'utf8');
 assert.match(sql,/unique\(reporter,target,report_day\)/);
 assert.match(sql,/primary key\(player,target\)/);
 assert.match(sql,/isl_reports enable row level security/);
 assert.match(sql,/isl_blocks enable row level security/);
 assert.equal((sql.match(/on delete cascade/g)||[]).length,4);
});
