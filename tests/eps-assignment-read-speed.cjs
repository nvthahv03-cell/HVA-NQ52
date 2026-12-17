// EPS: synthetic list permission/performance regression. No external services.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=['00_EPS_CORE','03_EPS_NGHIEP_VU'].map(f=>fs.readFileSync(path.join(root,'backend/compact',f+'.gs'),'utf8')).join('\n');
const fixture=`
const month='2026-12';
const person=(id,unit,group,roles)=>({id,unit,group,roles,active:true});
const manager=person('M','Math','GV','TTCM'),teacher=person('T','Math','GV','GV'),other=person('O','Other','GV','GV'),
leader=person('B','Leadership','CBQL','BGH'),decider=person('D','Leadership','CBQL','DECIDER'),office=person('V','Văn phòng','NV','TTVP'),staff=person('S','Văn phòng','NV','NV');
const additional=Array.from({length:60},(_,i)=>person('P'+i,i%2?'Math':'Other','GV','GV'));
const users=[manager,teacher,other,leader,decider,office,staff,...additional,person('O','Math','GV','GV')]; // preserve first-match on duplicates
const targets=[...users.slice(0,-1),person('MISSING','Math','GV','GV')];
const rows=targets.flatMap(t=>Array.from({length:9},(_,i)=>({id:t.id+'-'+i,userId:t.id,month,unit:i===8?'Former unit':t.unit,state:'ASSIGNED',data:JSON.stringify({title:'Synthetic '+i})})));
rows.push({...rows[0],id:'other-month',month:'2026-11'});
const reports=targets.map(t=>({id:'R-'+t.id,userId:t.id,unit:t.unit,month,state:'DRAFT',data:JSON.stringify({monthlyDraft:{items:[{sourceId:t.id+'-0',taskStatus:'Hoàn thành',result:'Synthetic result'}]}})}));
let reads=0;function nqRows_(table){if(table==='NQ52_USERS'){reads++;return users;}if(table==='NQ52_TASKS')return rows;if(table==='NQ52_REPORTS')return reports;throw Error('Unexpected table');}
function legacy(u,table){const isVisible=r=>r.month===month&&nqCanRead_(u,r);const visible=(table==='NQ52_TASKS'?rows:reports).filter(isVisible).map(nqPublicRecord_);if(table!=='NQ52_TASKS'||!visible.length)return visible;const ids=new Set(visible.map(t=>String(t.userId)));return epsProjectTaskResults_(visible,reports.filter(r=>ids.has(String(r.userId))&&isVisible(r)));}
const result=[];
for(const actor of [manager,teacher,other,leader,decider,office,staff])for(const table of ['NQ52_TASKS','NQ52_REPORTS']){
  reads=0;const expected=legacy(actor,table),baseline=reads;reads=0;
  const actual=nqListRecords_(actor,{month},table),optimized=reads;
  assert.deepEqual(actual,expected);
  assert.ok(optimized<=1,'More than one personnel table read');
  if(actor===manager&&table==='NQ52_TASKS'){
    assert.ok(actual.some(t=>t.userId==='T'&&t.resultSource==='MONTHLY_REPORT'));
    assert.ok(!actual.some(t=>['O','B','MISSING','S'].includes(t.userId)));
    assert.ok(!actual.some(t=>t.userId==='T'&&t.unit==='Former unit'));
  }
  if(actor===teacher)assert.ok(actual.every(t=>t.userId==='T'));
  if(actor===office)assert.ok(actual.every(t=>['V','S'].includes(t.userId)));
  if(actor===decider)assert.ok(!actual.some(t=>t.userId==='B'));
  result.push({actor:actor.roles,table,baseline,optimized,records:actual.length});
}
// No cross-request caching: changed personnel scope is reflected on next request.
const before=nqListRecords_(manager,{month},'NQ52_TASKS');teacher.unit='Other';
const after=nqListRecords_(manager,{month},'NQ52_TASKS');
assert.ok(before.some(t=>t.userId==='T')&&!after.some(t=>t.userId==='T'));
return {status:'PASS',tests:result.length+1,fixtureTasks:rows.length,baselineMax:Math.max(...result.map(x=>x.baseline)),optimizedMax:Math.max(...result.map(x=>x.optimized)),realDatabaseWrites:0,results:result};
`;
console.log(JSON.stringify(new Function('assert',source+'\n'+fixture)(assert)));
