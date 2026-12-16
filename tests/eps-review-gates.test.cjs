const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname,'../backend/compact/04_EPS_DANH_GIA.gs'),'utf8');
// The compact backend uses an unindented closing brace for top-level functions.
const match = source.match(/^function nqPilotReviewInfo_\([^\n]*\{[\s\S]*?^\}/m);
assert.ok(match, 'Missing review function');
const script = new vm.Script(match[0]);
const cases = [
 ['requested','REQUESTED',true,false,true,true,true,'DRAFT',[true,false,false]],
 ['reviewed','REVIEWED',true,false,true,true,true,'DRAFT',[false,true,false]],
 ['collective','COLLECTIVE_NOTED',true,false,true,true,true,'DRAFT',[false,false,true]],
 ['stale','REQUESTED',false,false,true,true,true,'DRAFT',[false,false,false]],
 ['wrong step','DECISION_DRAFT',true,false,true,true,true,'DRAFT',[false,false,false]],
 ['no review right','REQUESTED',true,false,false,true,true,'DRAFT',[false,false,false]],
 ['not BGH','REVIEWED',true,false,true,false,true,'DRAFT',[false,false,false]],
 ['no decide right','COLLECTIVE_NOTED',true,false,true,true,false,'DRAFT',[false,false,false]],
 ['own','REQUESTED',true,true,true,true,true,'DRAFT',[false,false,false]],
 ['locked','REQUESTED',true,false,true,true,true,'LOCKED',null],
];
for(const [name,state,fresh,own,review,bgh,decide,rowState,expected] of cases){
 const row={id:'fake',userId:'fake-user',month:'2026-12',state:rowState,data:{pilotReview:{state,fingerprint:fresh?'current':'old'}}};
 const ctx={PropertiesService:{getScriptProperties:()=>({getProperty:()=> 'ON'})},nqMonth_:x=>x,nqHas_:()=>bgh,nqSchoolPolicyStatus_:()=>({officialEnabled:false}),nqRows_:()=>[row],nqCanRead_:()=>true,nqJSON_:x=>x,nqUser_:()=>({name:'Fake',unit:'Fake',group:'GV'}),nqOwned_:()=>own,nqActive_:()=>true,nqReviewFingerprint_:()=> 'current',nqCanReview_:()=>review,nqCanDecide_:()=>decide,nqMayShowEvidenceBrief_:()=>false,nqError_:x=>{throw Error(x)}};
 vm.createContext(ctx); script.runInContext(ctx);
 const result=ctx.nqPilotReviewInfo_({}, {month:'2026-12'});
 if(expected===null) assert.equal(result.items.length,0,name);
 else {assert.equal(result.items.length,1,name); const x=result.items[0]; assert.deepEqual([x.canReview,x.canCollective,x.canDecide],expected,name);}
 console.log('PASS '+name);
}
console.log(`${cases.length}/${cases.length} passed (mocked dependencies)`);
