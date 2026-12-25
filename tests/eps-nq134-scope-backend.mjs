import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
class Sheet{
 rows=[];
 getLastRow(){return this.rows.length}
 setFrozenRows(){}
 getRange(row,col,n,m){const s=this;return{
  getDisplayValues(){return Array.from({length:n},(_,i)=>Array.from({length:m},(_,j)=>String(s.rows[row+i-1]?.[col+j-1]??'')))},
  setValues(vals){for(let i=0;i<vals.length;i++){const r=s.rows[row+i-1]??(s.rows[row+i-1]=[]);for(let j=0;j<vals[i].length;j++)r[col+j-1]=String(vals[i][j])}return this},
  setNumberFormats(){return this}
 }}
}
const sheets=new Map(),book={getSheetByName:n=>sheets.get(n)||null,insertSheet:n=>{const s=new Sheet();sheets.set(n,s);return s}};
const u={id:'pht',roles:['BGH']},dec={id:'ht',roles:['BGH','DECIDER']},gv={id:'g1',roles:['GV']};
let users=Array.from({length:7},(_,i)=>({id:'g'+i,name:'Giáo viên '+i,group:'GV',unit:'Toán',active:true})).concat(Array.from({length:3},(_,i)=>({id:'b'+i,name:'BGH '+i,group:'CBQL',unit:'Ban Giám hiệu',active:true})));
let num=0,ctx=vm.createContext({nqHas_:(u,r)=>u.roles.includes(r),nqError_:s=>{throw Error(s)},nqText_:(x,n,req)=>{if(typeof x!=='string'||x.trim().length>n||req&&!x.trim())throw Error('INVALID_INPUT');return x.trim()},nqRows_:()=>users,nqActive_:u=>u.active,nqDigest_:s=>crypto.createHash('sha256').update(s).digest('hex'),nqBook_:()=>book,nqCell_:x=>String(x),nqNow_:()=>new Date().toISOString(),Utilities:{getUuid:()=>('uuid-'+(++num))},SpreadsheetApp:{flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:()=>''})},ContentService:{createTextOutput:s=>({setMimeType:()=>JSON.parse(s)}),MimeType:{JSON:'JSON'}},nqAuth_:token=>{if(token==='u')return u;if(token==='dec')return dec;if(token==='gv')return gv;throw Error('AUTH_REQUIRED')},nqLock_:f=>f(),epsAuthMode_:()=> 'EPS_PERSONNEL'});
vm.runInContext(fs.readFileSync('backend/compact/03_EPS_NGHIEP_VU.gs','utf8')+'\n'+fs.readFileSync('backend/compact/01_EPS_ROUTER.gs','utf8'),ctx);
const post=(action,p={},token='u')=>ctx.doPost({postData:{contents:JSON.stringify({action,token,...p})}});
const success=(action,p,token)=>{const x=post(action,p,token);assert.equal(x.ok,true,JSON.stringify(x));return x.data};
const fail=(action,p,token,code)=>{const x=post(action,p,token);assert.equal(x.ok,false,JSON.stringify(x));assert.equal(x.code,code)};

const month='2027-01';
const items=[
 ['a','GV biên chế','GV','Toán – Tin','Giáo viên','Toán','Viên chức/công chức HĐLV không xác định thời hạn'],
 ['h','GV hợp đồng','GV','Toán – Tin','Giáo viên','Toán','Hợp đồng lao động xác định thời hạn'],
 ['b','Bảo vệ Mẫu','NV','Văn phòng','Nhân viên','Bảo vệ','Hợp đồng theo Nghị định 111'],
 ['c','Phục vụ Mẫu','NV','Văn phòng','Phục vụ','','Hợp đồng lao động trên 1 năm'],
 ['v','Văn thư Mẫu','NV','Văn phòng','Văn thư','','Viên chức/công chức HĐLV không xác định thời hạn'],
 ['q','BGH Mẫu','CBQL','Ban Giám hiệu','Phó Hiệu trưởng','','Viên chức/công chức HĐLV không xác định thời hạn'],
 ['x','Chưa có tài khoản','GV','Toán – Tin','Giáo viên','Tin','']
];
let directory=items.map(([id,name,group,unit,position,subject,contract])=>({id,name,group,unit,position,subject,contract,sourceState:'PRESENT',employmentStatus:'Đang làm việc'}));
users=directory.filter(d=>d.id!=='x').map(d=>({...d,active:true}));
const reports=[{userId:'b',month,unit:'Văn phòng',state:'REVIEWED',data:{review:{proposedClass:'HTTNV'}}},{userId:'a',month,unit:'Toán – Tin',state:'REVIEWED',data:{review:{proposedClass:'HTXSNV'}}}];
Object.assign(ctx,{nqRows_:n=>n==='NQ52_USERS'?users:n==='NQ52_REPORTS'?reports:[],nq52AccountDirectory_:()=>directory,nqMonth_:v=>{if(!/^\d{4}-\d{2}$/.test(v))throw Error('INVALID_MONTH');return v;},nq52PersonnelNorm_:s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim(),nq52EmploymentCode_:s=>s==='Đang làm việc'?'WORKING':'OTHER_REVIEW',nqJSON_:x=>x});
ctx.nqOwned_=(u,r)=>u.id===r.userId;
const g=success('getNq134Scope',{month});
assert.equal(g.rows.length,7);assert.deepEqual(g.excluded,[]);
assert.deepEqual(g.rows.filter(r=>r.suggested).map(r=>r.id).sort(),['b','c','h']);
assert.equal(g.rows.find(r=>r.id==='x').account,'MISSING');
assert.equal(g.rows.find(r=>r.id==='b').classification,'HTTNV');
assert.equal(g.rows.find(r=>r.id==='q').reportState,'SEPARATE_AUTHORITY');
assert.equal(sheets.size,0);
const team=ctx.epsTeamScope_(u,users,true);assert.equal(team.people.length,5);
assert.equal(team.people.filter(r=>r.group==='NV').length,3);
const internal=success('getMonthlySummary',{month});
assert.equal(internal.internalPopulation.groups.reduce((s,g)=>s+g.active,0),6);
assert.equal(internal.groups.find(r=>r.group==='NV').active,3);
assert.equal(internal.groups.find(r=>r.group==='NV').reviewed,1);
const plan=success('getPlan2027');assert.equal(plan.members.length,5);assert.equal(plan.population.groups.reduce((s,g)=>s+g.active,0),6);
const saved=success('saveNq134Scope',{month,roster:g.roster,revision:g.revision,excluded:['b','c','h']});
assert.deepEqual(saved.excluded,['b','c','h']);assert.equal(saved.official,false);
assert.deepEqual(success('getNq134Scope',{month}).excluded,['b','c','h']);
assert.deepEqual(success('getNq134Scope',{month:'2027-02'}).excluded,[]);
assert.equal(success('getMonthlySummary',{month}).groups.find(r=>r.group==='NV').active,3);
assert.equal(success('getPlan2027').members.length,5);
fail('getNq134Scope',{month},'gv','FORBIDDEN');fail('saveNq134Scope',{month,roster:g.roster,revision:saved.revision,excluded:[]},'gv','FORBIDDEN');
fail('getNq134Scope',{month:'2026-12'},'u','INVALID_MONTH');
fail('saveNq134Scope',{month,roster:g.roster,revision:g.revision,excluded:[]},'u','INVALID_STATE');
fail('saveNq134Scope',{month,roster:g.roster,revision:saved.revision,excluded:['unknown']},'u','INVALID_INPUT');
fail('saveNq134Scope',{month,roster:g.roster,revision:saved.revision,excluded:['b','b']},'u','INVALID_INPUT');
directory=directory.concat({...directory[0],id:'new',name:'GV mới'});const changed=success('getNq134Scope',{month});assert.equal(changed.changed,true);assert.equal(changed.rows.length,8);assert.ok(!changed.excluded.includes('new'));
fail('saveNq134Scope',{month,roster:g.roster,revision:saved.revision,excluded:[]},'u','INVALID_STATE');
assert.deepEqual([...sheets.keys()],['EPS_NQ134_SCOPE']);assert.equal(sheets.get('EPS_NQ134_SCOPE').rows.length,2);
console.log('PASS: directory + missing-account coverage, three suggestion groups, all internal personnel, month-specific isolated save, BGH authentication, invalid IDs/duplicates, stale roster and revision protection, no evaluation data mutated.');
