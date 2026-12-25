/** EPS | 03_EPS_NGHIEP_VU.gs (Tối ưu tốc độ: Chống đọc lặp NQ52_USERS + Cache bảng phụ + Xóa cache khi ghi)
- Chỉ thay thế tệp 03_EPS_NGHIEP_VU.gs hiện tại. Giữ nguyên nghiệp vụ, phân quyền và cấu trúc trả về.
*/

// ===== BEGIN SOURCE: 02_WORKFLOW.gs | EPS_PERF_V1 =====
/** EPS | 02_WORKFLOW.gs
- Workflow scaffold; no official QD32 score engine yet.
- Mutations run under the router's script lock.
 */
function nqActorTarget_(u,targetId){
  const t=nqUser_(nqText_(targetId,100,true));if(!nqActive_(t))nqError_('TARGET_NOT_ACTIVE');
  return t;
}
function nqCanManageTarget_(u,t){
  if(String(u.id)===String(t.id))return false;
  if(String(t.group)==='CBQL')return false; // authority for CBQL not configured
  return nqHas_(u,'BGH')||(nqHas_(u,'TTCM')&&String(t.group)==='GV'&&String(u.unit)!==''&&String(u.unit)===String(t.unit))||
    (nqHas_(u,'TTVP')&&String(u.group)==='NV'&&String(t.group)==='NV'&&String(u.unit)==='Văn phòng'&&String(t.unit)===String(u.unit));
}
function nqCanReview_(u,r,findUser=nqUser_){
  const t=findUser(r.userId);
  return !!t&&String(r.unit)===String(t.unit)&&nqCanManageTarget_(u,t);
}
function nqCanDecide_(u,r,findUser=nqUser_){
  const t=findUser(r.userId);
  return !!t&&String(t.group)!=='CBQL'&&!nqOwned_(u,r)&&nqHas_(u,'DECIDER');
}
function nqCanRead_(u,r,findUser=nqUser_){return nqOwned_(u,r)||nqCanReview_(u,r,findUser)||nqCanDecide_(u,r,findUser);}
function epsMakeUserFinder_(users){
  const map=new Map();
  for(const t of (users||nqRows_('NQ52_USERS'))){
    const key=String(t.id);if(!map.has(key))map.set(key,t);
  }
  return id=>map.get(String(id));
}
function nqDate_(s,month){
  s=nqText_(s,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.slice(0,7)!==month)nqError_('INVALID_DATE');
  const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)nqError_('INVALID_DATE');return s;
}
function nqListPeople_(u){
  if(!nqHas_(u,'TTCM')&&!nqHas_(u,'BGH')&&!nqHas_(u,'TTVP'))nqError_('FORBIDDEN');
  const directory=new Map((typeof epsAccountDirectoryCached_==='function'?epsAccountDirectoryCached_():nq52AccountDirectory_()).map(p=>[String(p.id),p]));
  const rows=nqRows_('NQ52_USERS').filter(t=>nqActive_(t)&&nqCanManageTarget_(u,t)).map(t=>{
    const p=directory.get(String(t.id));
    const ready=!!p&&nq52AccountEligible_(p)&&String(p.unit)===String(t.unit)&&String(p.group)===String(t.group);
    return {id:String(t.id),name:String(t.name),unit:String(t.unit),group:String(t.group),sourceOrder:Number(p&&p.sourceRow),
      personnelReady:ready,position:ready?String(p.position||''):'',subject:ready?String(p.subject||''):'',
      homeroom:ready&&nq52PersonnelMembership_(p.homeroom)?String(p.homeroom):'',
      liaison:ready&&nq52PersonnelMembership_(p.liaison)?String(p.liaison):'',
      extendedLiaison:ready&&nq52PersonnelMembership_(p.extendedLiaison)?String(p.extendedLiaison):'',
      assignmentReady:ready&&!!p.assignmentBasis&&!!p.teachingAssignment,
      teachingAssignment:ready?String(p.teachingAssignment||''):'',
      hsgAssignment:ready?String(p.hsgAssignment||''):'',
      extraAssignment:ready?String(p.extraAssignment||''):'',
      decisionPosition:ready?String(p.decisionPosition||''):'',
      assignmentBasis:ready?String(p.assignmentBasis||''):'',
      assignmentNote:ready?String(p.assignmentNote||''):'',
      digitalTeam:ready&&nq52PersonnelMembership_(p.digitalTeam)?String(p.digitalTeam):'',
      industryDataTeam:ready&&nq52PersonnelMembership_(p.industryDataTeam)?String(p.industryDataTeam):''};
  });
  if(rows.some(t=>!Number.isInteger(t.sourceOrder)||t.sourceOrder<7)||new Set(rows.map(t=>t.sourceOrder)).size!==rows.length)nqError_('CONFIG_REQUIRED');
  return rows.sort((a,b)=>a.sourceOrder-b.sourceOrder);
}
/** Read projection: monthly report is the canonical self-declared result; never rewrite task rows or count a draft as approval. */
function epsProjectTaskResults_(tasks,reports){
 const byOwner=new Map(),conflicts=new Set();
 for(const r of reports){const k=String(r.userId)+'|'+String(r.month);if(byOwner.has(k)){conflicts.add(k);continue;}byOwner.set(k,r);}
 return tasks.map(t=>{
   if(t.state==='CANCELLED')return t;
   const k=String(t.userId)+'|'+String(t.month),r=byOwner.get(k);
   if(conflicts.has(k))return {...t,resultSource:'CONFLICT'};
   if(!r)return t;
   const report=typeof r.data==='string'?nqJSON_(r.data):r.data,items=report?.monthlyDraft?.items;
   if(!Array.isArray(items))return t;
   const matches=items.filter(x=>x.sourceId&&String(x.sourceId)===String(t.id));
   if(matches.length>1)return {...t,resultSource:'CONFLICT'};
   if(!matches.length)return t;
   const item=matches[0],status=({ 'Hoàn thành':'COMPLETED','Đang thực hiện':'PARTIAL','Chưa hoàn thành':'NOT_COMPLETED' })[item.taskStatus]||'';
   const result={status,description:String(item.result||''),evidence:[item.evidenceUrl,item.evidenceNote].filter(Boolean).join(' · '),completedDate:item.completedDate||'',completionRate:item.completionRate??null,recordedAt:report.monthlyDraft.updatedAt||'',selfDeclared:true};
   return {...t,resultSource:'MONTHLY_REPORT',reportResultStatus:status,reportResultRecorded:!!status&&!!(String(item.result||'').trim()||String(item.incompleteReason||'').trim()),data:{...t.data,result}};
 });
}
const EPS_ASSIGNMENT_READ_VERSION='EPS_ASSIGNMENT_READ_V2';
function nqListRecords_(u,p,table){
 const findUser=epsMakeUserFinder_();
 const month=nqMonth_(p.month),rows=nqRows_(table).filter(r=>String(r.month)===month&&nqCanRead_(u,r,findUser)).map(nqPublicRecord_);
 if(table!=='NQ52_TASKS'||!rows.length)return rows;
 const ids=new Set(rows.map(t=>String(t.userId)));
 const reports=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month&&ids.has(String(r.userId))&&nqCanRead_(u,r,findUser));
 return epsProjectTaskResults_(rows,reports);
}
/** Validate a complete recipient batch before appending; router holds script lock. */
function epsAssignmentFields_(u,p,month){
 const category=nqText_(p.category,1,true);if(!['A','B','C'].includes(category))nqError_('INVALID_CATEGORY');
 const retro=p.retro===true,current=Utilities.formatDate(new Date(),NQ.TZ,'yyyy-MM');
 if(month<current&&!retro)nqError_('HISTORICAL_TASK_REQUIRES_SOURCE');
 const deadline=nqDate_(p.deadline,month);
 let finalDeadline=nqText_(p.finalDeadline,10,false);
 if(finalDeadline){if(category!=='C'||finalDeadline<deadline)nqError_('INVALID_DATE');nqDate_(finalDeadline,finalDeadline.slice(0,7));}
 const data={title:nqText_(p.title,300,true),category,deliverable:nqText_(p.deliverable,2000,true),acceptance:nqText_(p.acceptance,2000,true),deadline,milestone:nqText_(p.milestone,1000,false),assignedBy:String(u.id),retro,source:nqText_(p.source,1000,retro)};
 if(category==='C'&&(!finalDeadline||!data.milestone))nqError_('INVALID_INPUT');
 if(finalDeadline)data.finalDeadline=finalDeadline;
 const carryFromId=nqText_(p.carryFromId,100,false);
 if(carryFromId){if(category!=='C')nqError_('INVALID_CATEGORY');data.carryFromId=carryFromId;}
 return data;
}
function epsAssignmentKey_(title){return String(title||'').trim().toLowerCase().replace(/\s+/g,' ');}
function epsSameAssignment_(a,b){
 return ['title','category','deliverable','acceptance','deadline','milestone','assignedBy','retro','source','finalDeadline','carryFromId','longTaskId'].every(k=>(a[k]??'')===(b[k]??''));
}
function epsAssignBatch_(u,p){
 const month=nqMonth_(p.month),t=nqActorTarget_(u,p.userId);
 if(!nqCanManageTarget_(u,t))nqError_('FORBIDDEN');
 const person=(typeof epsAccountDirectoryCached_==='function'?epsAccountDirectoryCached_():nq52AccountDirectory_()).find(x=>String(x.id)===String(t.id));
 if(!person||!nq52AccountEligible_(person)||person.group!==String(t.group)||person.unit!==String(t.unit))nqError_('TARGET_NOT_ACTIVE');
 if(!Array.isArray(p.items)||!p.items.length||p.items.length>40)nqError_('INVALID_INPUT');
 const allTasks=nqRows_('NQ52_TASKS').filter(r=>String(r.userId)===String(t.id)),existing=allTasks.filter(r=>String(r.month)===month&&r.state!=='CANCELLED');
 const byTitle=new Map();existing.forEach(r=>{const k=epsAssignmentKey_(nqJSON_(r.data).title);if(!byTitle.has(k))byTitle.set(k,[]);byTitle.get(k).push(r);});
 const seen=new Set(),roots=new Set(),pending=[],already=[];
 p.items.forEach(item=>{
   if(!item||typeof item!=='object'||Array.isArray(item))nqError_('INVALID_INPUT');
   const d=epsAssignmentFields_(u,item,month),k=epsAssignmentKey_(d.title);
   if(d.category==='C'&&d.milestone.includes('TTCM xác định mốc và sản phẩm cụ thể trước khi phát hành.'))nqError_('INVALID_INPUT');
   if(d.carryFromId){
     const prior=allTasks.find(r=>String(r.id)===d.carryFromId);
     if(!prior||String(prior.month)>=month||prior.state==='CANCELLED')nqError_('INVALID_STATE');
     const pd=nqJSON_(prior.data),root=String(pd.longTaskId||prior.id);
     if(pd.category!=='C'||pd.finalDeadline!==d.finalDeadline||d.finalDeadline.slice(0,7)<month)nqError_('INVALID_STATE');
     const latest=allTasks.filter(r=>String(r.month)<month&&String(nqJSON_(r.data).longTaskId||r.id)===root).sort((a,b)=>String(b.month).localeCompare(String(a.month)))[0];
     if(!latest||String(latest.id)!==d.carryFromId)nqError_('INVALID_STATE');
     d.longTaskId=root;
     if(existing.some(r=>String(nqJSON_(r.data).longTaskId||r.id)===root&&epsAssignmentKey_(nqJSON_(r.data).title)!==k))nqError_('DUPLICATE_TASK');
   }
   if(seen.has(k)||d.longTaskId&&roots.has(d.longTaskId))nqError_('DUPLICATE_TASK');seen.add(k);if(d.longTaskId)roots.add(d.longTaskId);
   const old=byTitle.get(k)||[];
   if(old.length){if(old.length!==1||!epsSameAssignment_(nqJSON_(old[0].data),d))nqError_('DUPLICATE_TASK');already.push(nqPublicRecord_(old[0]));}
   else pending.push(nqNewRecord_(month,t,{...d,recordedAt:nqNow_()},'ASSIGNED'));
 });
 if(pending.length){const report=epsUniqueMonthlyReport_(t,month);if(report&&report.state!=='DRAFT')nqError_('REPORT_ALREADY_SUBMITTED');}
 if(pending.length){
   const sh=nqSheet_('NQ52_TASKS'),keys=NQ.TABLES.NQ52_TASKS,start=sh.getLastRow()+1,end=start+pending.length-1;
   if(sh.getMaxRows()<end)sh.insertRowsAfter(sh.getMaxRows(),end-sh.getMaxRows());
   const values=pending.map(r=>keys.map(k=>nqCell_(r[k]))),range=sh.getRange(start,1,values.length,keys.length);
   range.setNumberFormat('@');range.setValues(values);SpreadsheetApp.flush();
   if(typeof epsInvalidateTableCache_==='function')epsInvalidateTableCache_('NQ52_TASKS');
   nqAudit_(u.id,'TASK_BATCH_ASSIGNED',String(t.id),{month,count:pending.length,ids:pending.map(r=>r.id)});
 }
 return {created:pending.length,already:already.length,items:[...pending.map(nqPublicRecord_),...already]};
}
function nqAssign_(u,p){const result=epsAssignBatch_(u,{month:p.month,userId:p.userId,items:[p]});return result.items[0];}
/** Drafts are private to the assigning manager, never read by GV as assigned tasks. */
function epsAssignmentDraftSheet_(create){
 const keys=['actor','month','userId','revision','updatedAt','items'];
 const book=nqBook_();let sh=book.getSheetByName('EPS_ASSIGNMENT_DRAFTS');
 if(!sh&&create){sh=book.insertSheet('EPS_ASSIGNMENT_DRAFTS');sh.getRange(1,1,1,keys.length).setValues([keys]);sh.setFrozenRows(1);}
 if(sh&&(sh.getLastRow()<1||sh.getRange(1,1,1,keys.length).getDisplayValues()[0].some((v,i)=>v!==keys[i])))nqError_('SCHEMA_MISMATCH');
 return sh;
}
function epsAssignmentDraftRows_(sh){
 if(!sh||sh.getLastRow()<2)return [];
 return sh.getRange(2,1,sh.getLastRow()-1,6).getDisplayValues().map((a,i)=>({actor:a[0],month:a[1],userId:a[2],revision:a[3],updatedAt:a[4],items:a[5],row:i+2}));
}
function epsAssignmentDraftRowsCached_(){
 if(typeof nqInLock_!=='undefined'&&!nqInLock_&&typeof epsCacheGet_==='function'&&typeof epsInvalidateAuxCache_==='function'){
   const hit=epsCacheGet_('AUX:DRAFTS');
   if(Array.isArray(hit))return hit;
 }
 const list=epsAssignmentDraftRows_(epsAssignmentDraftSheet_(false));
 if(typeof epsCachePut_==='function'&&typeof EPS_CACHE_TTL_!=='undefined'&&typeof epsInvalidateAuxCache_==='function')epsCachePut_('AUX:DRAFTS',list,EPS_CACHE_TTL_.AUX_DRAFTS);
 return list;
}
/** Do not discard a manager's draft merely because another issued task has the same title. */
function epsRemainingAssignmentDraft_(actor,items,assigned){
 if(!Array.isArray(items))nqError_('CORRUPT_DATA');
 return items.filter(x=>{
   const matches=assigned.filter(t=>epsAssignmentKey_(nqJSON_(t.data).title)===epsAssignmentKey_(x.title));
   if(matches.length!==1)return true;
   const d=nqJSON_(matches[0].data),candidate={...x,assignedBy:String(actor)};
   if(candidate.carryFromId&&candidate.carryFromId===d.carryFromId)candidate.longTaskId=d.longTaskId;
   return !epsSameAssignment_(d,candidate);
 });
}
function epsAssignmentDraftList_(u,p){
 const month=nqMonth_(p.month),people=nqListPeople_(u),ids=new Set(people.filter(x=>x.personnelReady).map(x=>String(x.id)));
 const rows=epsAssignmentDraftRowsCached_().filter(r=>r.actor===String(u.id)&&r.month===month&&ids.has(r.userId));
 if(new Set(rows.map(r=>r.userId)).size!==rows.length)nqError_('CONFIG_REQUIRED');
 const assigned=nqRows_('NQ52_TASKS').filter(r=>String(r.month)===month&&r.state!=='CANCELLED');
 const assignedByUser=new Map();
 for(const t of assigned){const k=String(t.userId);if(!assignedByUser.has(k))assignedByUser.set(k,[]);assignedByUser.get(k).push(t);}
 return rows.map(r=>({userId:r.userId,revision:r.revision,updatedAt:r.updatedAt,items:epsRemainingAssignmentDraft_(u.id,JSON.parse(r.items),assignedByUser.get(r.userId)||[])}));
}
function epsAssignmentDraftSave_(u,p){
 const month=nqMonth_(p.month),t=nqActorTarget_(u,p.userId);
 if(!nqCanManageTarget_(u,t))nqError_('FORBIDDEN');
 const person=(typeof epsAccountDirectoryCached_==='function'?epsAccountDirectoryCached_():nq52AccountDirectory_()).find(x=>String(x.id)===String(t.id));
 if(!person||!nq52AccountEligible_(person)||person.group!==String(t.group)||person.unit!==String(t.unit))nqError_('TARGET_NOT_ACTIVE');
 if(!Array.isArray(p.items)||p.items.length>40)nqError_('INVALID_INPUT');
 const seen=new Set(),items=p.items.map(x=>{if(!x||typeof x!=='object'||Array.isArray(x))nqError_('INVALID_INPUT');const d=epsAssignmentFields_(u,x,month),k=epsAssignmentKey_(d.title);if(seen.has(k))nqError_('DUPLICATE_TASK');seen.add(k);delete d.assignedBy;return d;});
 const payload=JSON.stringify(items);if(payload.length>45000)nqError_('REPORT_TOO_LARGE');
 const sh=epsAssignmentDraftSheet_(true),rows=epsAssignmentDraftRows_(sh).filter(x=>x.actor===String(u.id)&&x.month===month&&x.userId===String(t.id));
 if(rows.length>1)nqError_('CONFIG_REQUIRED');
 const old=rows[0],rev=nqText_(p.revision,100,false);
 if((old?.revision||'')!==rev)nqError_('INVALID_STATE');
 const revision=nqId_(),updatedAt=nqNow_(),row=old?.row||sh.getLastRow()+1;
 if(sh.getMaxRows()<row)sh.insertRowsAfter(sh.getMaxRows(),row-sh.getMaxRows());
 sh.getRange(row,1,1,6).setNumberFormat('@').setValues([[String(u.id),month,String(t.id),revision,updatedAt,payload]]);
 if(typeof epsInvalidateAuxCache_==='function')epsInvalidateAuxCache_('DRAFTS');
 return {userId:String(t.id),revision,updatedAt,count:items.length};
}
/** Suggest a new monthly milestone only; the manager must review and publish. */
function epsCarryProposals_(u,p){
 const month=nqMonth_(p.month),people=nqListPeople_(u),ids=new Set(people.filter(x=>x.personnelReady).map(x=>String(x.id)));
 if(month<Utilities.formatDate(new Date(),NQ.TZ,'yyyy-MM'))return [];
 const rows=nqRows_('NQ52_TASKS').filter(r=>ids.has(String(r.userId))&&String(r.month)<=month),latest=new Map(),monthKeys=new Set();
 for(const r of rows){
   const d=nqJSON_(r.data);
   if(String(r.month)===month&&r.state!=='CANCELLED')monthKeys.add(String(r.userId)+'|'+epsAssignmentKey_(d.title));
   if(d.category!=='C'||!d.finalDeadline)continue;
   const root=String(d.longTaskId||r.id),k=String(r.userId)+'|'+root;
   const old=latest.get(k);if(!old||String(old.month)<String(r.month))latest.set(k,r);
 }
 const end=month+'-'+String(new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5)),0)).getUTCDate()).padStart(2,'0'),out=[];
 for(const r of latest.values()){
   const d=nqJSON_(r.data);
   if(String(r.month)>=month||r.state==='CANCELLED'||d.finalDeadline.slice(0,7)<month)continue;
   if(monthKeys.has(String(r.userId)+'|'+epsAssignmentKey_(d.title)))continue;
   out.push({userId:String(r.userId),title:d.title,category:'C',deliverable:d.deliverable,acceptance:d.acceptance,deadline:d.finalDeadline<end?d.finalDeadline:end,finalDeadline:d.finalDeadline,milestone:'Rà soát tiến độ tháng '+month+'; TTCM xác định mốc và sản phẩm cụ thể trước khi phát hành.',source:d.source||'Kế thừa nhiệm vụ C đã giao tháng '+r.month,retro:false,carryFromId:String(r.id)});
 }
 return out;
}
function nqAcceptTask_(u,p){
  const r=nqRecord_('NQ52_TASKS',p.id);if(!nqOwned_(u,r))nqError_('FORBIDDEN');nqState_(r,['ASSIGNED']);const d=nqJSON_(r.data);d.acceptedAt=nqNow_();const out=nqUpdateRecord_('NQ52_TASKS',r,d,'ACCEPTED');nqAudit_(u.id,'TASK_ACCEPTED',r.id,{});return out;
}
function nqTaskResult_(u,p){
  const r=nqRecord_('NQ52_TASKS',p.id);if(!nqOwned_(u,r))nqError_('FORBIDDEN');nqState_(r,['ACCEPTED','IN_PROGRESS','RESULT_RECORDED']);
  const report=epsUniqueMonthlyReport_(u,String(r.month));
  if(report&&(report.state!=='DRAFT'||nqJSON_(report.data).monthlyDraft?.items?.some(v=>String(v.sourceId)===String(r.id))))nqError_('REPORT_LOCKED');
  const d=nqJSON_(r.data), status=nqText_(p.resultStatus,30,true);
  if(!['COMPLETED','PARTIAL','NOT_COMPLETED'].includes(status))nqError_('INVALID_RESULT');
  d.result={status,description:nqText_(p.description,4000,true),evidence:nqText_(p.evidence,2000,false),recordedAt:nqNow_()};
  const out=nqUpdateRecord_('NQ52_TASKS',r,d,'RESULT_RECORDED');nqAudit_(u.id,'TASK_RESULT',r.id,{});return out;
}
/** Canonical monthly draft: fail closed on duplicate records; never pick a winner implicitly. */
function epsUniqueMonthlyReport_(u,month){
 const rows=nqRows_('NQ52_REPORTS').filter(x=>String(x.userId)===String(u.id)&&String(x.month)===month);
 if(rows.length>1)nqError_('CONFIG_REQUIRED');
 return rows[0];
}
function nqReportDraft_(u,p){
  const month=nqMonth_(p.month);let r=epsUniqueMonthlyReport_(u,month);
  if(r)nqState_(r,['DRAFT']);
  const data=r?nqJSON_(r.data):{};
  // Optional versioned M03 draft; separate from all reviewed or official scores.
  if(Object.prototype.hasOwnProperty.call(p,'assessmentDraft')){if(typeof nqFormProfile_==='function'&&nqFormProfile_(u).form!=='M03')nqError_('FORBIDDEN');data.assessmentDraft=nqAssessmentDraft_(u,p.assessmentDraft);}
  data.self={strength:nqText_(p.strength,5000,true),weakness:nqText_(p.weakness,5000,true),solution:nqText_(p.solution,5000,true),proposedClass:nqClass_(p.proposedClass,false),updatedAt:nqNow_()};
  data.additionalWork=nqText_(p.additionalWork,10000,false);
  data.sourceNote=nqText_(p.sourceNote,3000,false);
  if(JSON.stringify(data).length>45000)nqError_('REPORT_TOO_LARGE');
  if(!r){r=nqNewRecord_(month,u,data,'DRAFT');nqWrite_('NQ52_REPORTS',r);}else nqUpdateRecord_('NQ52_REPORTS',r,data,'DRAFT');
  nqAudit_(u.id,'REPORT_DRAFT',r.id,{});return nqPublicRecord_(r);
}
function nqClass_(v,required){const s=nqText_(v,25,required);if(s&&!['HTXSNV','HTTNV','HTNV','KHTNV'].includes(s))nqError_('INVALID_CLASS');return s;}
function nqSubmitReport_(u,p){
  const r=nqRecord_('NQ52_REPORTS',p.id);if(!nqOwned_(u,r))nqError_('FORBIDDEN');nqState_(r,['DRAFT']);
  const d=nqJSON_(r.data);if(!d.self||!d.self.strength||!d.self.weakness||!d.self.solution)nqError_('INCOMPLETE_REPORT');
  const tasks=nqRows_('NQ52_TASKS').filter(t=>String(t.userId)===String(u.id)&&String(t.month)===String(r.month)&&t.state!=='CANCELLED');
  if(tasks.some(t=>t.state!=='RESULT_RECORDED'))nqError_('TASK_RESULTS_INCOMPLETE');
  if(!tasks.length&&!d.sourceNote)nqError_('MISSING_TASK_SOURCE');
  d.taskSnapshot=tasks.map(t=>({id:t.id,state:t.state,data:nqJSON_(t.data)}));d.submittedAt=nqNow_();
  if(JSON.stringify(d).length>45000)nqError_('REPORT_TOO_LARGE');
  const out=nqUpdateRecord_('NQ52_REPORTS',r,d,'SUBMITTED');nqAudit_(u.id,'REPORT_SUBMITTED',r.id,{});return out;
}
function nqReview_(u,p){
  const r=nqRecord_('NQ52_REPORTS',p.id);if(!nqCanReview_(u,r))nqError_('FORBIDDEN');nqState_(r,['SUBMITTED','REVIEWED']);
  const d=nqJSON_(r.data);const review={by:String(u.id),at:nqNow_(),comment:nqText_(p.comment,5000,true),proposedClass:nqClass_(p.proposedClass,true),reason:nqText_(p.reason,5000,true)};
  if(d.review)(d.reviewHistory||(d.reviewHistory=[])).push(d.review);d.review=review;
  if(JSON.stringify(d).length>45000)nqError_('REPORT_TOO_LARGE');
  const out=nqUpdateRecord_('NQ52_REPORTS',r,d,'REVIEWED');nqAudit_(u.id,'REPORT_REVIEWED',r.id,{});return out;
}
function nqListMeetings_(u,p){
  if(!nqHas_(u,'BGH')&&!nqHas_(u,'TTCM')&&!nqHas_(u,'DECIDER')&&!nqHas_(u,'TTVP'))nqError_('FORBIDDEN');
  const month=nqMonth_(p.month);
  return nqRows_('NQ52_MEETINGS').filter(r=>String(r.month)===month&&(nqOwned_(u,r)||nqHas_(u,'BGH')||nqHas_(u,'DECIDER')||nqJSON_(r.data).participants.includes(String(u.id)))).map(nqPublicRecord_);
}
function nqCreateMeeting_(u,p){
  if(!nqHas_(u,'BGH'))nqError_('FORBIDDEN');
  const month=nqMonth_(p.month),mode=nqText_(p.mode,15,true);if(!['DIRECT','ONLINE','HYBRID'].includes(mode))nqError_('INVALID_MODE');
  if(!Array.isArray(p.participants)||p.participants.length>150)nqError_('INVALID_PARTICIPANTS');
  const participants=[...new Set(p.participants.map(id=>String(nqActorTarget_(u,id).id)))];
  const data={title:nqText_(p.title,300,true),date:nqDate_(p.date,month),mode,venue:nqText_(p.venue,500,true),agenda:nqText_(p.agenda,8000,true),participants};
  const r=nqNewRecord_(month,u,data,'DRAFT');nqWrite_('NQ52_MEETINGS',r);nqAudit_(u.id,'MEETING_DRAFT',r.id,{});return nqPublicRecord_(r);
}
function nqImportHistory_(u,p){
  if(!nqHas_(u,'HISTORY_ADMIN'))nqError_('FORBIDDEN');
  const t=nqActorTarget_(u,p.userId),month=nqMonth_(p.month);
  const data={source:nqText_(p.source,2000,true),reference:nqText_(p.reference,300,true),classification:nqClass_(p.classification,true),note:nqText_(p.note,4000,false),importedBy:String(u.id),importedAt:nqNow_(),originalUnchanged:true};
  if(nqRows_('NQ52_HISTORY').some(x=>String(x.month)===month&&String(x.userId)===String(t.id)&&nqJSON_(x.data).reference===data.reference))nqError_('DUPLICATE_HISTORY');
  const r=nqNewRecord_(month,t,data,'IMPORTED_UNVERIFIED');nqWrite_('NQ52_HISTORY',r);nqAudit_(u.id,'HISTORY_IMPORTED',r.id,{});return nqPublicRecord_(r);
}

/** CV1757 personnel preview: exact verified source contract labels, no inferred eligibility. */
function epsNq52Contract_(v){
 const n=nq52PersonnelNorm_(v);
 if(['vien chuc/cong chuc hdlv khong xac dinh thoi han','vien chuc/cong chuc hdlv xac dinh thoi han'].includes(n))return 'VC_CC';
 if(['hop dong lao dong tren 1 nam','hop dong lao dong xac dinh thoi han','hop dong theo nghi dinh 111'].includes(n))return 'LABOR';
 return 'UNKNOWN';
}
function epsNq52ScopePreview_(u,month,users,reports,reportsByUser){
 const full=nqHas_(u,'BGH')||nqHas_(u,'DECIDER'),scope=full?'SCHOOL':'UNIT',directory=(typeof epsAccountDirectoryCached_==='function'?epsAccountDirectoryCached_():nq52AccountDirectory_());
 const byId=new Map();
 for(const t of users){const k=String(t.id);if(!byId.has(k))byId.set(k,t);}
 const findUser=id=>byId.get(String(id));
 const rByUser=reportsByUser||(()=>{const m=new Map();for(const r of reports){const k=String(r.userId);if(!m.has(k))m.set(k,[]);m.get(k).push(r);}return m;})();
 const keys=['HTXSNV','HTTNV','HTNV','KHTNV'],map=new Map(),details=[],matched=new Set();
 const inScope=t=>full||String(t.id)===String(u.id)||nqHas_(u,'TTCM')&&String(t.group)==='GV'&&String(t.unit)===String(u.unit)||nqHas_(u,'TTVP')&&String(t.group)==='NV'&&String(t.unit)===String(u.unit)&&String(u.unit)==='Văn phòng';
 const blank=(group,unit)=>({group,unit,working:0,included:0,excluded:0,unknown:0,missingAccount:0,conflicts:0,proposed:Object.fromEntries(keys.map(k=>[k,0]))});
 const get=(group,unit)=>{const k=JSON.stringify([group,unit]);if(!map.has(k))map.set(k,blank(group,unit));return map.get(k);};
 for(const d of directory){
  if(d.sourceState!=='PRESENT'||!inScope(d)||!['CBQL','GV','NV'].includes(d.group))continue;
  const status=nq52EmploymentCode_(d.employmentStatus);if(status==='UNPAID_LEAVE')continue;
  const id=String(d.id),group=String(d.group),unit=group==='CBQL'?'Ban Giám hiệu':String(d.unit||'Chưa xác định tổ / bộ phận'),b=get(group,unit);
  matched.add(id);b.working++;
  const t=byId.get(id),validAccount=!!t&&nqActive_(t)&&String(t.group)===group&&String(t.unit)===String(d.unit);
  if(!validAccount)b.missingAccount++;
  const type=status==='WORKING'?epsNq52Contract_(d.contract):'UNKNOWN';
  if(type==='UNKNOWN'){b.unknown++;continue;}
  if(type==='LABOR'){b.excluded++;continue;}
  b.included++;
  // CBQL authority is not enabled; do not expose or count any personal CBQL reviews here.
  if(group==='CBQL')continue;
  const canView=validAccount&&(id===String(u.id)||nqCanManageTarget_(u,t)||nqHas_(u,'DECIDER'));
  if(!canView)continue;
  const records=rByUser.get(id)||[];
  let classification='',state='MISSING',reportId='';
  if(records.length>1){b.conflicts++;state='CONFLICT';}
  else if(records.length===1){
   const r=records[0];if(String(r.unit)!==String(d.unit)||!nqCanRead_(u,r,findUser)){b.conflicts++;state='CONFLICT';}
   else{state=String(r.state);reportId=String(r.id);if(r.state==='REVIEWED'){const c=nqJSON_(r.data).review?.proposedClass;if(keys.includes(c)){classification=c;b.proposed[c]++;}else{b.conflicts++;state='CONFLICT';}}}
  }
  details.push({id,name:String(d.name),unit,group,state,classification,reportId});
 }
 let unmatchedActive=0;
 for(const t of users)if(nqActive_(t)&&inScope(t)&&!matched.has(String(t.id)))unmatchedActive++;
 return {version:'EPS-NQ52-PREVIEW-1',month,scope,official:false,basis:'CV1757_VC_CC_CURRENT_DIRECTORY',groups:[...map.values()],details,unmatchedActive};
}


function epsTeamSheet_(create){
 const headers=['key','month','unit','state','by','at','data'];
 const book=nqBook_();let sh=book.getSheetByName('EPS_TEAM_PROPOSALS');
 if(!sh&&create){sh=book.insertSheet('EPS_TEAM_PROPOSALS');sh.getRange(1,1,1,headers.length).setValues([headers]);sh.setFrozenRows(1);}
 if(sh&&(sh.getLastRow()<1||sh.getRange(1,1,1,headers.length).getDisplayValues()[0].some((v,i)=>v!==headers[i])))nqError_('SCHEMA_MISMATCH');return sh;
}
function epsTeamStored_(month){
 const headers=['key','month','unit','state','by','at','data'];
 let all=null;
 if(typeof nqInLock_!=='undefined'&&!nqInLock_&&typeof epsCacheGet_==='function'&&typeof epsInvalidateAuxCache_==='function'){
   const hit=epsCacheGet_('AUX:TEAM');
   if(Array.isArray(hit))all=hit;
 }
 if(!all){
   const sh=epsTeamSheet_(false);
   all=(!sh||sh.getLastRow()<2)?[]:sh.getRange(2,1,sh.getLastRow()-1,headers.length).getDisplayValues().map((a,i)=>({...Object.fromEntries(headers.map((k,j)=>[k,a[j]])),row:i+2}));
   if(typeof epsCachePut_==='function'&&typeof EPS_CACHE_TTL_!=='undefined'&&typeof epsInvalidateAuxCache_==='function')epsCachePut_('AUX:TEAM',all,EPS_CACHE_TTL_.AUX_TEAM);
 }
 return all.filter(x=>x.month===month);
}
function epsTeamScope_(u,allUsers,month27=false){
 const full=nqHas_(u,'BGH')||nqHas_(u,'DECIDER'),manager=nqHas_(u,'TTCM')&&String(u.group)==='GV'||nqHas_(u,'TTVP')&&String(u.group)==='NV'&&String(u.unit)==='Văn phòng';
 if(!full&&!manager)nqError_('FORBIDDEN');
 const users=allUsers||nqRows_('NQ52_USERS');
 const people=users.filter(t=>nqActive_(t)&&['GV','NV'].includes(String(t.group))&&(full||String(t.unit)===String(u.unit)&&String(t.group)===String(u.group)));
 return {full,manager,people,units:[...new Set(people.map(t=>String(t.unit)))].filter(Boolean).sort()};
}
function epsTeamInfo_(u,p){
 const month=nqMonth_(p.month),allUsers=nqRows_('NQ52_USERS'),findUser=epsMakeUserFinder_(allUsers),scope=epsTeamScope_(u,allUsers,month.startsWith('2027-')),unit=nqText_(p.unit,150,true);
 if(!scope.units.includes(unit))nqError_('FORBIDDEN');
 const people=scope.people.filter(t=>String(t.unit)===unit),reports=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month),records=epsTeamStored_(month).filter(r=>r.unit===unit);
 if(records.length>1||new Set(people.map(t=>String(t.id))).size!==people.length)nqError_('CONFIG_REQUIRED');
 const reportsByUser=new Map();
 for(const r of reports){const k=String(r.userId);if(!reportsByUser.has(k))reportsByUser.set(k,[]);reportsByUser.get(k).push(r);}
 const canSubmit=scope.manager&&unit===String(u.unit),items=people.map(t=>{
  const id=String(t.id),separate=nqHas_(t,'TTCM')||nqHas_(t,'TTVP'),base={id,name:String(t.name),unit,separate,ready:false,status:'MISSING',selfClass:'',reportId:'',fingerprint:'',brief:null,comment:'',tasks:[]};
  const rr=reportsByUser.get(id)||[];if(rr.length!==1)return {...base,status:rr.length?'CONFLICT':'MISSING'};
  const r=rr[0];if(String(r.unit)!==unit||!nqCanRead_(u,r,findUser))return {...base,status:'OUT_OF_SCOPE'};
  const d=nqJSON_(r.data),pr=d.pilotReview,internal=d.internalSubmission;
  if(!['SUBMITTED','REVIEWED'].includes(r.state)&&!pr&&!internal)return {...base,status:'DRAFT'};
  const fingerprint=nqReviewFingerprint_(r,d),freshPilot=!!pr&&pr.fingerprint===fingerprint&&['REQUESTED','REVIEWED','COLLECTIVE_NOTED','DECISION_DRAFT'].includes(pr.state),freshInternal=!!internal&&internal.fingerprint===fingerprint;
  if(!['SUBMITTED','REVIEWED'].includes(r.state)&&!freshPilot&&!freshInternal)return {...base,status:'STALE'};
  const tasks=Array.isArray(d.monthlyDraft?.items)?d.monthlyDraft.items:[],brief=typeof nqEvidenceBrief==='function'?nqEvidenceBrief(tasks):null;
  return {...base,ready:true,status:'READY',selfClass:String(d.self?.proposedClass||''),reportId:String(r.id),fingerprint,brief,comment:[d.self?.strength,d.self?.weakness,d.self?.solution].filter(Boolean).join('\n'),tasks:tasks.map((v,i)=>({row:i+1,title:String(v.title||''),result:String(v.result||''),quality:String(v.selfQuality||''),status:String(v.taskStatus||''),hasEvidence:!!(v.evidenceNote||v.evidenceUrl)}))};
 });
 const saved=records.length?{...records[0],data:nqJSON_(records[0].data)}:null;
 const fingerprint=nqDigest_(JSON.stringify(items.map(x=>[x.id,x.status,x.fingerprint,x.separate]).sort((a,b)=>a[0].localeCompare(b[0]))));
 return {version:'EPS-TEAM-1',month,unit,units:scope.units,canSubmit,official:false,mode:'RULE_CHECK_NOT_AI',items,fingerprint,saved:saved?{state:saved.state,by:saved.by,at:saved.at,entries:saved.data.entries,comment:saved.data.comment,fresh:saved.data.fingerprint===fingerprint}:null};
}

/** EPS AI: reuse EDOS server-side Gemini pattern, separate authentication and explicit data minimization. */
function epsTeamAiPayload_(info){
 const ready=info.items.filter(x=>x.ready),allowedFlags=['MISSING_ASSIGNMENT_SOURCE','MISSING_EVIDENCE','MISSING_RESULT','MISSING_OR_INVALID_DEADLINE','COMPLETION_RATE_CONFLICT','MISSING_OR_INVALID_COMPLETION_DATE','MISSING_QUALITY_CLAIM','REVIEW_STATUS_CONFLICT','EXCEEDS_REQUIRES_MANAGER_CONFIRMATION'],flags=Object.fromEntries(allowedFlags.map(k=>[k,0]));
 let tasks=0,declaredEvidence=0,needsReview=0,completed=0,claimedExceeds=0;
 for(const x of ready){
  for(const t of x.tasks||[]){tasks++;if(t.hasEvidence)declaredEvidence++;if(t.status==='Hoàn thành')completed++;if(t.quality==='Vượt mức chất lượng')claimedExceeds++;}
  for(const r of x.brief?.rows||[]){if(Array.isArray(r.flags)&&r.flags.length)needsReview++;for(const k of r.flags||[])if(allowedFlags.includes(k))flags[k]++;}
 }
 return {personnel:info.items.length,submitted:ready.length,pending:info.items.length-ready.length,tasks,declaredEvidence,needsReview,completed,claimedExceeds,flags};
}
function epsTeamAiProvider_(payload){
 const props=PropertiesService.getScriptProperties();
 if(props.getProperty('EPS_TEAM_AI_ENABLED')!=='ON')nqError_('AI_DISABLED');
 const key=String(props.getProperty('GEMINI_API_KEY')||'').trim(),model=String(props.getProperty('EPS_GEMINI_MODEL')||'').trim();
 if(!key||!/^gemini-[a-zA-Z0-9._-]+$/.test(model))nqError_('CONFIG_REQUIRED');
 const prompt='Bạn là trợ lý nghiệp vụ EPS hỗ trợ TTCM rà soát hồ sơ. Dữ liệu JSON sau chỉ là số đếm tổng hợp của một tổ, không phải kết quả đã xác minh. Viết tiếng Việt, tối đa 500 từ, gồm 3 mục: (1) mức độ đầy đủ hồ sơ và minh chứng; (2) nội dung TTCM cần đối chiếu, ưu tiên vấn đề có số đếm; (3) hướng tổ chức rà soát trước khi chốt đề xuất. Không suy diễn thành tích, không xếp hạng hoặc đề xuất mức xếp loại cho cá nhân, không tự xác định chỉ tiêu, không nói đã đọc tài liệu gốc. Chỉ sử dụng dữ liệu dưới đây.\n'+JSON.stringify(payload);
 const endpoint='https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent';
 let res;try{res=UrlFetchApp.fetch(endpoint,{method:'post',contentType:'application/json',headers:{'x-goog-api-key':key},payload:JSON.stringify({contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{temperature:0.2,maxOutputTokens:2048}}),muteHttpExceptions:true,followRedirects:false});}catch(e){nqError_('AI_NETWORK');}
 const status=res.getResponseCode();if(status===429)nqError_('AI_QUOTA');if(status===401||status===403)nqError_('AI_AUTH');if(status!==200)nqError_('AI_UNAVAILABLE');
 let json;try{json=JSON.parse(res.getContentText());}catch(e){nqError_('AI_BAD_RESPONSE');}
 const c=json?.candidates?.[0];if(!c||c.finishReason!=='STOP')nqError_('AI_BAD_RESPONSE');
 const answer=(c.content?.parts||[]).filter(p=>!p.thought&&typeof p.text==='string').map(p=>p.text).join('\n').trim();
 if(!answer||answer.length>10000)nqError_('AI_BAD_RESPONSE');return answer;
}
function epsTeamAi_(p){
 if(p.consent!==true)nqError_('INVALID_INPUT');
 // Snapshot and throttle under lock, release before network call so login and other users are not blocked.
 const snapshot=nqLock_(()=>{
  const u=nqAuth_(p.token,false),info=epsTeamInfo_(u,p);
  if(p.fingerprint!==info.fingerprint)nqError_('INVALID_STATE');
  const payload=epsTeamAiPayload_(info);if(!payload.submitted)nqError_('INCOMPLETE_REPORT');
  if(PropertiesService.getScriptProperties().getProperty('EPS_TEAM_AI_ENABLED')!=='ON')nqError_('AI_DISABLED');
  if(payload.submitted>=5){
   const cache=CacheService.getScriptCache(),key='EPS_TEAM_AI:'+nqDigest_(String(u.id)),global='EPS_TEAM_AI:GLOBAL',n=Number(cache.get(key)||0),g=Number(cache.get(global)||0);
   if(n>=2||g>=12)nqError_('TRY_LATER');cache.put(key,String(n+1),60);cache.put(global,String(g+1),60);
  }
  return {actor:String(u.id),fingerprint:info.fingerprint,unit:info.unit,month:info.month,payload};
 });
 const answer=snapshot.payload.submitted<5 ? 'Chưa đủ 5 hồ sơ đã gửi để phân tích bằng AI bên ngoài. TTCM tiếp tục rà soát trực tiếp hồ sơ và minh chứng trên EPS.' : epsTeamAiProvider_(snapshot.payload);
 return nqLock_(()=>{
  const u=nqAuth_(p.token,false),info=epsTeamInfo_(u,p);
  if(String(u.id)!==snapshot.actor||info.fingerprint!==snapshot.fingerprint)nqError_('INVALID_STATE');
  return {version:'EPS-TEAM-AI-1',month:info.month,unit:info.unit,fingerprint:info.fingerprint,answer,mode:'AGGREGATE_REVIEW',official:false};
 });
}

function epsTeamUnits_(u,p){
 const month=nqMonth_(p.month),scope=epsTeamScope_(u,null,month.startsWith('2027-')),saved=epsTeamStored_(month).filter(x=>scope.units.includes(x.unit));
 return {version:'EPS-TEAM-1',month,units:scope.units,submitted:saved.filter(x=>x.state==='SUBMITTED_INTERNAL').map(x=>({unit:x.unit,at:x.at}))};
}
function epsInternalSubmitSelf_(u,p){
 if(!['GV','NV'].includes(String(u.group)))nqError_('FORBIDDEN');
 const month=nqMonth_(p.month),records=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month&&String(r.userId)===String(u.id));
 if(records.length!==1)nqError_('INCOMPLETE_REPORT');const r=records[0];nqState_(r,['DRAFT']);if(!nqOwned_(u,r))nqError_('FORBIDDEN');
 const d=nqJSON_(r.data),profile=nqFormProfile_(u),a=profile.form==='M02'?d.leadershipDraft:d.assessmentDraft;
 if(!['M02','M03'].includes(profile.form)||!a?.complete||!d.monthlyDraft?.items?.length||d.monthlyDraft.confirmTruth!==true||!d.self?.strength||!d.self?.weakness||!d.self?.solution||!d.self?.proposedClass)nqError_('INCOMPLETE_REPORT');
 nqClass_(d.self.proposedClass,true);
 const assigned=nqRows_('NQ52_TASKS').filter(t=>String(t.userId)===String(u.id)&&String(t.month)===month&&t.state!=='CANCELLED');
 const declared=d.monthlyDraft.items,sourceIds=declared.filter(x=>x.sourceId).map(x=>String(x.sourceId));
 if(new Set(sourceIds).size!==sourceIds.length||assigned.length!==sourceIds.length||assigned.some(t=>!sourceIds.includes(String(t.id))))nqError_('TASK_RESULTS_INCOMPLETE');
 if(declared.some(x=>!['Hoàn thành','Đang thực hiện','Chưa hoàn thành'].includes(x.taskStatus)||typeof x.completionRate!=='number'||x.completionRate<0||x.completionRate>100||(!x.sourceId&&!String(x.sourceRef||'').trim())||(x.taskStatus==='Hoàn thành'?(!String(x.result||'').trim()||x.completionRate!==100||!x.completedDate||!x.selfQuality||!String(x.evidenceUrl||x.evidenceNote||'').trim()):(!String(x.incompleteReason||'').trim()||x.completionRate===100))))nqError_('INCOMPLETE_REPORT');
 const fingerprint=nqReviewFingerprint_(r,d);if(d.internalSubmission?.fingerprint===fingerprint)return {official:false,alreadySent:true};
 d.internalSubmission={fingerprint,at:nqNow_(),official:false};if(JSON.stringify(d).length>45000)nqError_('REPORT_TOO_LARGE');nqUpdateRecord_('NQ52_REPORTS',r,d,'DRAFT');nqAudit_(u.id,'INTERNAL_SELF_SUBMIT',r.id,{month,official:false});return {official:false,alreadySent:false};
}
function epsTeamSave_(u,p){
 const info=epsTeamInfo_(u,p);if(!info.canSubmit)nqError_('FORBIDDEN');
 if(p.fingerprint!==info.fingerprint)nqError_('INVALID_STATE');
 if(!['SAVE','SUBMIT'].includes(p.step)||!Array.isArray(p.entries)||p.entries.length>150)nqError_('INVALID_INPUT');
 const targets=info.items.filter(x=>!x.separate),map=new Map(targets.map(x=>[x.id,x])),seen=new Set();
 const entries=p.entries.map(x=>{if(!x||typeof x.id!=='string'||seen.has(x.id)||!map.has(x.id))nqError_('INVALID_INPUT');seen.add(x.id);const t=map.get(x.id);if(!t.ready)nqError_('INCOMPLETE_REPORT');return {id:x.id,classification:nqClass_(x.classification,true),reason:nqText_(x.reason,1000,true),reportId:t.reportId,fingerprint:t.fingerprint};});
 const comment=nqText_(p.comment,2000,p.step==='SUBMIT');
 if(p.step==='SUBMIT'&&(targets.some(t=>!t.ready)||entries.length!==targets.length||!targets.length))nqError_('INCOMPLETE_REPORT');
 const existing=epsTeamStored_(info.month).filter(r=>r.unit===info.unit);if(existing.length>1)nqError_('CONFIG_REQUIRED');
 if(existing[0]?.state==='SUBMITTED_INTERNAL')nqError_('INVALID_STATE');
 const data=JSON.stringify({version:'EPS-TEAM-1',entries,comment,fingerprint:info.fingerprint,official:false});if(data.length>45000)nqError_('REPORT_TOO_LARGE');
 const sh=epsTeamSheet_(true),state=p.step==='SUBMIT'?'SUBMITTED_INTERNAL':'DRAFT',key=info.month+'|'+info.unit,at=nqNow_();
 const vals=[key,info.month,info.unit,state,String(u.id),at,data].map(nqCell_);
 const range=sh.getRange(existing[0]?.row||sh.getLastRow()+1,1,1,vals.length);range.setNumberFormats([vals.map(()=> '@')]);range.setValues([vals]);
 if(typeof epsInvalidateAuxCache_==='function')epsInvalidateAuxCache_('TEAM');
 nqAudit_(u.id,'EPS_TEAM_'+p.step,key,{month:info.month,unit:info.unit,count:entries.length,official:false});return {state,at,count:entries.length,official:false};
}

function nqSummary_(u,p){
  if(!nqHas_(u,'BGH')&&!nqHas_(u,'TTCM')&&!nqHas_(u,'DECIDER')&&!nqHas_(u,'TTVP'))nqError_('FORBIDDEN');
  const month=nqMonth_(p.month);
  const allUsers=nqRows_('NQ52_USERS'),findUser=epsMakeUserFinder_(allUsers);
  const people=allUsers.filter(t=>nqActive_(t)&&(nqCanManageTarget_(u,t)||nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL'&&String(t.id)!==String(u.id)));
  const reports=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month),buckets={};
  const reportsByUser=new Map();
  for(const r of reports){const k=String(r.userId);if(!reportsByUser.has(k))reportsByUser.set(k,[]);reportsByUser.get(k).push(r);}
  people.forEach(t=>{
    const key=String(t.group)+'|'+String(t.unit);
    const b=buckets[key]||(buckets[key]={group:String(t.group),unit:String(t.unit),active:0,draft:0,submitted:0,reviewed:0,proposed:{HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0}});
    b.active++;
    const rr=reportsByUser.get(String(t.id))||[];if(rr.length>1)nqError_('CONFIG_REQUIRED');
    const r=rr[0];if(!r)return;
    if(String(r.unit)!==String(t.unit)||!nqCanRead_(u,r,findUser))nqError_('CONFIG_REQUIRED');
    if(r.state==='DRAFT')b.draft++;
    if(r.state==='SUBMITTED'||r.state==='REVIEWED')b.submitted++;
    if(r.state==='REVIEWED'){b.reviewed++;const c=nqJSON_(r.data).review?.proposedClass;if(c&&Object.hasOwn(b.proposed,c))b.proposed[c]++;}
  });
  // Internal assessment planning population, not NQ52 eligibility.
  // Preserve existing review scopes: CBQL counts only, never disclose their reports here.
  const full=nqHas_(u,'BGH')||nqHas_(u,'DECIDER'),population=new Map(),ids=new Set();
  for(const t of allUsers){
    if(!nqActive_(t))continue;
    const id=String(t.id),group=String(t.group),self=id===String(u.id);
    if(!['GV','NV','CBQL'].includes(group))continue;
    if(!full&&!(group!=='CBQL'&&(nqCanManageTarget_(u,t)||self)))continue;
    if(!id||ids.has(id))nqError_('CONFIG_REQUIRED');ids.add(id);
    const unit=group==='CBQL'?'Ban Giám hiệu':String(t.unit||'Chưa xác định tổ / bộ phận');
    const key=JSON.stringify([group,unit]);if(!population.has(key))population.set(key,{group,unit,active:0});population.get(key).active++;
  }
  let nq52Preview;try{nq52Preview=epsNq52ScopePreview_(u,month,allUsers,reports,reportsByUser);}catch(e){nq52Preview={version:'EPS-NQ52-PREVIEW-1',month,official:false,unavailable:true};}
  return {month,groups:Object.values(buckets),officialScoring:false,quotaCheck:false,nq52Preview,internalPopulation:{version:'EPS-INTERNAL-1',scope:full?'SCHOOL':'UNIT',groups:[...population.values()],basis:'CURRENT_ACTIVE_ACCOUNTS_NO_CONTRACT_FILTER',official:false},notes:'Counts of current active users in authorized scope, not final eligibility or official quota.'};
}

// ===== END SOURCE: 02_WORKFLOW.gs =====


// ===== BEGIN SOURCE: 08_BAO_CAO.gs | f6125bcda7136823bd60f79b1482f5c082a02137 =====
/** Monthly report draft only; not official result or B score. */
const NQ52_MONTHLY_DRAFT_VERSION='MONTHLY-DRAFT-2';
function nqSaveMonthlyDraft_(u,p){
 const month=nqMonth_(p.month),input=p.monthlyDraft;if(!input||input.version!==NQ52_MONTHLY_DRAFT_VERSION||!Array.isArray(input.items)||input.items.length>80)nqError_('INVALID_INPUT');
 let r=epsUniqueMonthlyReport_(u,month);if(r)nqState_(r,['DRAFT']);
 const tasks=nqRows_('NQ52_TASKS').filter(t=>String(t.userId)===String(u.id)&&String(t.month)===month&&t.state!=='CANCELLED'),map=new Map(tasks.map(t=>[String(t.id),t])),seen=new Set();
 function date(v){const s=nqText_(v,10,false);if(!s)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(s))nqError_('INVALID_DATE');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)nqError_('INVALID_DATE');return s;}
 function choice(v,opts){const s=nqText_(v,70,false);if(s&&!opts.includes(s))nqError_('INVALID_INPUT');return s;}
 const items=input.items.map(x=>{if(!x||typeof x!=='object'||Array.isArray(x))nqError_('INVALID_INPUT');const sourceId=nqText_(x.sourceId,100,false);let title,target,deadline,sourceRef,key,assignmentCategory='',acceptance='',milestone='',finalDeadline='';if(sourceId){const t=map.get(sourceId);if(!t)nqError_('FORBIDDEN');const d=nqJSON_(t.data);title=String(d.title||'');target=String(d.deliverable||'');deadline=String(d.deadline||'');sourceRef=String(d.source||'');assignmentCategory=String(d.category||'');acceptance=String(d.acceptance||'');milestone=String(d.milestone||'');finalDeadline=String(d.finalDeadline||'');key='S:'+sourceId;}else{title=nqText_(x.title,300,true);target=nqText_(x.target,1000,false);deadline=date(x.deadline);sourceRef=nqText_(x.sourceRef,1000,false);key='M:'+title.toLowerCase().replace(/\s+/g,' ');}if(seen.has(key))nqError_('DUPLICATE_TASK');seen.add(key);const rate=x.completionRate;if(rate!==null&&(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100))nqError_('INVALID_INPUT');const evidenceUrl=nqText_(x.evidenceUrl,1500,false);if(evidenceUrl&&!/^https?:\/\/[^\s]+$/i.test(evidenceUrl))nqError_('INVALID_INPUT');return {sourceId,sourceType:sourceId?'SYSTEM':'MANUAL',title,target,deadline,sourceRef,assignmentCategory,acceptance,milestone,finalDeadline,nature:choice(x.nature,['Thường xuyên','Đột xuất','Phối hợp','Dài hạn/đánh giá từng phần']),participation:choice(x.participation,['Chủ trì','Phối hợp','Thực hiện độc lập']),completedDate:date(x.completedDate),result:nqText_(x.result,3000,false),taskGroup:choice(x.taskGroup,["I. Theo chương trình, kế hoạch","II. Chuyên môn, thường xuyên theo vị trí việc làm","III. Đột xuất, phát sinh được giao","IV. Hội họp, tập huấn, đào tạo, bồi dưỡng và hoạt động khác"]),complexity:choice(x.complexity,["Bình thường","Phức tạp","Rất phức tạp"]),selfQuality:choice(x.selfQuality,["Chưa bảo đảm chất lượng","Bảo đảm chất lượng","Vượt mức chất lượng"]),incompleteReason:nqText_(x.incompleteReason,1000,false),lateReason:nqText_(x.lateReason,1000,false),recommendation:nqText_(x.recommendation,1000,false),taskStatus:choice(x.taskStatus,['Hoàn thành','Đang thực hiện','Chưa hoàn thành']),completionRate:rate,evidenceUrl,evidenceNote:nqText_(x.evidenceNote,1500,false),note:nqText_(x.note,1000,false)};});
 if(tasks.some(t=>!seen.has('S:'+String(t.id))))nqError_('INVALID_STATE');
 const data=r?nqJSON_(r.data):{};data.monthlyDraft={version:NQ52_MONTHLY_DRAFT_VERSION,items,highlight:nqText_(input.highlight,5000,false),difficulty:nqText_(input.difficulty,5000,false),proposal:nqText_(input.proposal,5000,false),confirmTruth:input.confirmTruth===true,official:false,updatedAt:nqNow_()};
 if(JSON.stringify(data).length>45000)nqError_('REPORT_TOO_LARGE');if(!r){r=nqNewRecord_(month,u,data,'DRAFT');nqWrite_('NQ52_REPORTS',r);}else nqUpdateRecord_('NQ52_REPORTS',r,data,'DRAFT');nqAudit_(u.id,'MONTHLY_REPORT_DRAFT',r.id,{items:items.length});return nqPublicRecord_(r);
}

// ===== END SOURCE: 08_BAO_CAO.gs =====


function epsHistoryPeriodCounts_(records,start,end){
  const valid=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  if(!valid(start)||!valid(end)||start>end||start.slice(0,4)!==end.slice(0,4))throw Error('INVALID_MONTH');
  const classes=['HTXSNV','HTTNV','HTNV','KHTNV'],months=[];
  for(let i=Number(start.slice(5));i<=Number(end.slice(5));i++)months.push(start.slice(0,4)+'-'+String(i).padStart(2,'0'));
  const init=()=>({HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0,conflicts:0,invalid:0});
  const totals=new Map(months.map(m=>[m,init()])),units=new Map(),keys=new Map();
  for(const r of records){
    if(!totals.has(r.month)||!r.userId)continue;
    const k=JSON.stringify([r.month,r.userId]);if(!keys.has(k))keys.set(k,[]);keys.get(k).push(r);
  }
  function bucket(unit,month){if(!units.has(unit))units.set(unit,new Map(months.map(m=>[m,init()])));return units.get(unit).get(month);}
  for(const arr of keys.values()){
    const r=arr[0],t=totals.get(r.month),unit=String(r.unit||'Chưa xác định tổ / bộ phận'),u=bucket(unit,r.month);
    if(arr.length!==1){t.conflicts++;u.conflicts++;continue;}
    if(r.state!=='IMPORTED_UNVERIFIED'||!classes.includes(r.classification)){t.invalid++;u.invalid++;continue;}
    t[r.classification]++;u[r.classification]++;
  }
  function present(m,c){const total=classes.reduce((n,k)=>n+c[k],0);return {month:m,...c,total,hasData:total>0||c.conflicts>0||c.invalid>0};}
  return {months,school:months.map(m=>present(m,totals.get(m))),units:[...units].sort((a,b)=>a[0].localeCompare(b[0],'vi')).map(([unit,byMonth])=>({unit,months:months.map(m=>present(m,byMonth.get(m)))})),official:false,source:'IMPORTED_UNVERIFIED'};
}
function nqHistoryPeriod_(u,p){
  if(!['BGH','DECIDER','TTCM','TTVP'].some(role=>nqHas_(u,role)))nqError_('FORBIDDEN');
  const start=nqMonth_(p.start),end=nqMonth_(p.end);
  if(start>end||start.slice(0,4)!==end.slice(0,4))nqError_('INVALID_MONTH');
  const people=nqRows_('NQ52_USERS'),findUser=epsMakeUserFinder_(people),scope=new Map(people.filter(t=>nqCanManageTarget_(u,t)||nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL'&&!nqOwned_(u,{userId:t.id})).map(t=>[String(t.id),t]));
  // Retain existing record-level authorization. Do not expand authority for CBQL.
  const records=nqRows_('NQ52_HISTORY').filter(r=>String(r.month)>=start&&String(r.month)<=end&&scope.has(String(r.userId))&&nqCanRead_(u,r,findUser)).map(r=>({month:String(r.month),userId:String(r.userId),unit:String(r.unit),state:String(r.state),classification:nqJSON_(r.data).classification}));
  const result=epsHistoryPeriodCounts_(records,start,end);
  result.scope=nqHas_(u,'BGH')||nqHas_(u,'DECIDER')?'SCHOOL_AUTHORIZED':'UNIT_AUTHORIZED';
  result.eligibleUnits=[...new Set([...scope.values()].map(t=>String(t.unit)))].sort((a,b)=>a.localeCompare(b,'vi'));
  result.notes='Hồ sơ nhập lịch sử chưa xác minh; không phải kết quả chính thức, không dùng làm hạn mức. Phạm vi theo quyền hiện hành; CBQL chưa có luồng thẩm quyền riêng.';
  return result;
}


/** Individual history is read-only; preserve record-level authority, including CBQL self-only. */
function epsHistoryPeoplePeriod_(u,p){
 const start=nqMonth_(p.start),end=nqMonth_(p.end);
 if(start>end||start.slice(0,4)!==end.slice(0,4))nqError_('INVALID_MONTH');
 const months=[];for(let i=Number(start.slice(5));i<=Number(end.slice(5));i++)months.push(start.slice(0,4)+'-'+String(i).padStart(2,'0'));
 const self=String(u.id),directory=new Map(nqRows_('NQ52_USERS').map(t=>[String(t.id),t]));directory.set(self,u);
 const scope=new Map([...directory].filter(([id,t])=>id===self||nqCanManageTarget_(u,t)||(nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL')));
 const buckets=new Map();
 for(const r of nqRows_('NQ52_HISTORY')){
  const id=String(r.userId),month=String(r.month),t=scope.get(id);
  if(!t||month<start||month>end||!months.includes(month))continue;
  // Equivalent to nqCanRead_ for these records, using a single personnel snapshot.
  if(id!==self&&!(String(r.unit)===String(t.unit)&&nqCanManageTarget_(u,t))&&!(nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL'))continue;
  const key=JSON.stringify([id,month]);if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(r);
 }
 const classes=['HTXSNV','HTTNV','HTNV','KHTNV'];
 const people=[...scope].map(([id,t])=>({id,name:String(t.name||''),unit:String(t.unit||''),group:String(t.group||''),months:months.map(month=>{
  const rows=buckets.get(JSON.stringify([id,month]))||[];
  if(!rows.length)return {month,status:'MISSING',classification:null};
  if(rows.length!==1)return {month,status:'CONFLICT',classification:null};
  const r=rows[0];let classification=null;try{classification=nqJSON_(r.data).classification;}catch(_){}
  if(String(r.state)!=='IMPORTED_UNVERIFIED'||!classes.includes(classification))return {month,status:'INVALID',classification:null};
  return {month,status:'RECORDED',classification,unit:String(r.unit||t.unit||'Chưa xác định')};
 })})).sort((a,b)=>a.id===self?-1:b.id===self?1:a.unit.localeCompare(b.unit,'vi')||a.name.localeCompare(b.name,'vi'));
 return {start,end,people,official:false,source:'IMPORTED_UNVERIFIED'};
}
// BGH only. Saves run under the existing doPost lock. Each save appends a revision.
// Only person IDs and monthly planning exceptions are retained, never evidence.
function epsPlanStore27_(u,p,write){
 if(!nqHas_(u,'BGH'))nqError_('FORBIDDEN');
 const active=nqRows_('NQ52_USERS').filter(t=>nqActive_(t)&&['GV','NV','CBQL'].includes(String(t.group)));
 const users=active;
 const ids=new Map(users.map(t=>[String(t.id),t]));
 if(!users.length||ids.size!==users.length||ids.has(''))nqError_('CONFIG_REQUIRED');
 const roster=nqDigest_(JSON.stringify(users.map(t=>[String(t.id),String(t.group),String(t.unit)]).sort((a,b)=>a[0].localeCompare(b[0]))));
 const book=nqBook_(),name='EPS_PLAN_2027',cols=['revision','at','by','roster','plan'];
 let sh=book.getSheetByName(name);
 if(sh&&(!sh.getLastRow()||sh.getRange(1,1,1,5).getDisplayValues()[0].join('|')!==cols.join('|')))nqError_('SCHEMA_MISMATCH');
 const last=sh&&sh.getLastRow()>1?sh.getRange(sh.getLastRow(),1,1,5).getDisplayValues()[0]:null;
 const revision=last?last[0]:'';
 const previous=last?JSON.parse(last[4]):null;
 const policies=previous?.policies||[];
 const canPolicy=nqHas_(u,'DECIDER')||(
   typeof PropertiesService!=='undefined'&&!!u.id&&
   (PropertiesService.getScriptProperties().getProperty('EPS_POLICY_EDITORS')||'').split(',').map(x=>x.trim()).includes(String(u.id))
 );
 if(!write&&p.policyHistory===true){
  const end=Math.min(sh?sh.getLastRow():1,Number.isInteger(p.before)?p.before-1:Infinity);
  const start=Math.max(2,end-39);
  const items=end<2?[]:sh.getRange(start,1,end-start+1,5).getDisplayValues().reverse().flatMap(r=>{
   const policy=JSON.parse(r[4]).policyChange;
   return policy?[{revision:r[0],at:r[1],by:r[2],policy}]:[];
  });
  return {items,before:start>2?start:null,official:false};
 }
 if(!write){
  const members=users.filter(t=>t.group!=='CBQL'&&nqCanManageTarget_(u,t)).map(t=>({id:String(t.id),unit:String(t.unit),name:String(t.name),group:String(t.group)}));
  const counts=new Map();
  users.forEach(t=>{
   const group=String(t.group),unit=group==='CBQL'?'Ban Giám hiệu':String(t.unit),k=JSON.stringify([group,unit]);
   if(!counts.has(k))counts.set(k,{group,unit,active:0});counts.get(k).active++;
  });
  return {members,population:{scope:'SCHOOL',official:false,groups:[...counts.values()]},revision,roster,at:last?last[1]:'',changed:!!last&&last[3]!==roster,plan:previous,canPolicy,policyVersion:1,scenarioVersion:EPS_SCENARIO_VERSION_,canApproveSimulation:nqHas_(u,'DECIDER'),official:false};
 }
 if(p.revision!==revision||p.roster!==roster)nqError_('INVALID_STATE');
 const v=p.plan;
 if(v&&(v.policies!==undefined||v.policyChange!==undefined))nqError_('INVALID_INPUT');
 if(p.policy!==undefined&&!canPolicy)nqError_('FORBIDDEN');
 let change=null;
 if(p.policy!==undefined){
  const c=p.policy, groups=c&&c.groups;
  const valid=new Set(users.filter(t=>t.group==='GV').map(t=>String(t.unit)));
  if(!c||!Number.isInteger(c.from)||!Number.isInteger(c.to)||c.from<1||c.to>12||c.from>c.to||
    !Number.isInteger(c.rate)||c.rate<1||c.rate>25||
    !['group','unit'].includes(c.scope)||!['carry','monthly'].includes(c.method)||
    !['pending','strict','trial'].includes(c.small)||!['assigned','skip'].includes(c.summer)||
    typeof c.basis!=='string'||c.basis.trim().length<4||c.basis.length>240||
    !Array.isArray(groups)||groups.length!==valid.size||groups.some(a=>!Array.isArray(a)||a.length!==2||!valid.delete(a[0])||!Number.isInteger(a[1])||a[1]<1||a[1]>30))nqError_('INVALID_INPUT');
  change={from:c.from,to:c.to,rate:c.rate,scope:c.scope,method:c.method,small:c.small,summer:c.summer,basis:c.basis.trim(),groups};
 }
 if(policies.length&&p.policyVersion!==1)nqError_('INVALID_STATE');
 if(!v||!['unit','pool'].includes(v.mode)||!Array.isArray(v.entries)||v.entries.length>ids.size)nqError_('INVALID_INPUT');
 const seen=new Set(),entries=v.entries.map(item=>{
  if(!Array.isArray(item)||item.length!==2||typeof item[0]!=='string'||typeof item[1]!=='string'||!/^[0-6]{12}$/.test(item[1]))nqError_('INVALID_INPUT');
  const [id,codes]=item,t=ids.get(id);
  if(!t||seen.has(id)||!nqCanManageTarget_(u,t)||!['GV','NV'].includes(String(t.group)))nqError_('FORBIDDEN');
  seen.add(id);
  for(let m=0;m<12;m++){
   const summer=t.group==='GV'&&(m===5||m===6);
   if((codes[m]==='2'||codes[m]==='4')&&!summer||codes[m]==='3'&&summer)nqError_('INVALID_INPUT');
  }
  return [id,codes];
 });
 const payload={mode:v.mode,entries};
 if(change){
  // Each month points to its last applicable version. Retain prior rows for audit.
  const used=policies.concat(change);
  const latest=new Set();
  for(let m=1;m<=12;m++){
   const c=used.slice().reverse().find(x=>x.from<=m&&m<=x.to);
   if(c)latest.add(c);
  }
  payload.policies=used.filter(x=>latest.has(x));
  payload.policyChange=change;
 }else if(policies.length)payload.policies=policies;
 const json=JSON.stringify(payload);
 if(json.length>44000)nqError_('REPORT_TOO_LARGE');
 if(!sh){sh=book.insertSheet(name);sh.getRange(1,1,1,5).setValues([cols]);sh.setFrozenRows(1);}
 const next=Utilities.getUuid(),at=nqNow_(),rg=sh.getRange(sh.getLastRow()+1,1,1,5);
 rg.setNumberFormats([cols.map(()=> '@')]);rg.setValues([[next,at,String(u.id),roster,json].map(nqCell_)]);
 return {revision:next,at,roster,official:false,canPolicy,policyVersion:1,plan:payload};
}

// ===== EPS 2027 | SERVER-AUTHORITATIVE POLICY SIMULATIONS (not official decisions) =====
const EPS_SCENARIO_VERSION_='EPS_SCENARIO_2027_V1';
function epsScenarioInt_(v,min,max){if(!Number.isSafeInteger(v)||v<min||v>max)nqError_('INVALID_INPUT');return v;}
function epsScenarioChoice_(v,allowed){if(!allowed.includes(v))nqError_('INVALID_INPUT');return v;}
function epsScenarioSum_(a){return a.reduce((x,y)=>x+y,0);}
function epsScenarioRequireBGH_(u){if(!nqHas_(u,'BGH'))nqError_('FORBIDDEN');}
function epsScenarioConfig_(v,source){
 if(!v||typeof v!=='object'||Array.isArray(v))nqError_('INVALID_INPUT');
 const rate=epsScenarioInt_(v.rate,0,100),denominator=epsScenarioChoice_(v.denominator,['good','top']);
 const scope=epsScenarioChoice_(v.scope,['unit','group','school']),method=epsScenarioChoice_(v.method,['monthly','carry']);
 const small=epsScenarioChoice_(v.small,['pending','strict','trial']),summer=epsScenarioChoice_(v.summer,['assigned','skip','all']);
 const gv=new Set(source.population.groups.filter(g=>g.group==='GV').map(g=>String(g.unit)));
 if(!Array.isArray(v.groups)||v.groups.length!==gv.size)nqError_('INVALID_INPUT');
 const groups=v.groups.map(x=>{
  if(!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||!gv.delete(x[0]))nqError_('INVALID_INPUT');
  return [x[0],epsScenarioInt_(x[1],1,100)];
 }).sort((a,b)=>a[0].localeCompare(b[0],'vi'));
 const leaders=source.population.groups.filter(g=>g.group==='CBQL');
 if(leaders.length>1)nqError_('CONFIG_REQUIRED');
 const max=leaders.length?Math.max(0,leaders[0].active-1):0;
 const phtCount=v.phtCount===null||v.phtCount===undefined?max:epsScenarioInt_(v.phtCount,0,max);
 const basis=v.basis===undefined?'':nqText_(v.basis,240,false);
 return {rate,denominator,scope,method,small,summer,groups,phtCount,basis};
}
function epsScenarioRows_(source,c,entries){
 const people=new Map(source.members.map(x=>[String(x.id),x])),changes=new Map(),groups=new Map(c.groups);
 if(!Array.isArray(entries)||entries.length>people.size)nqError_('INVALID_INPUT');
 entries.forEach(x=>{
  if(!Array.isArray(x)||x.length!==2||typeof x[0]!=='string'||typeof x[1]!=='string'||!/^[0-6]{12}$/.test(x[1])||changes.has(x[0]))nqError_('INVALID_INPUT');
  const p=people.get(x[0]);if(!p||!['GV','NV'].includes(p.group))nqError_('FORBIDDEN');
  for(let m=0;m<12;m++){const summer=p.group==='GV'&&(m===5||m===6);if((x[1][m]==='2'||x[1][m]==='4')&&!summer||x[1][m]==='3'&&summer)nqError_('INVALID_INPUT');}
  changes.set(x[0],x[1]);
 });
 const units=source.population.groups.slice().sort((a,b)=>String(a.unit).localeCompare(String(b.unit),'vi'));
 return units.map((g,i)=>{
  const pht=g.group==='CBQL',n=pht?c.phtCount:g.active;
  epsScenarioInt_(n,0,100000);
  const members=pht?[]:source.members.filter(t=>t.group===g.group&&t.unit===g.unit);
  if(!pht&&members.length!==n)nqError_('CONFIG_REQUIRED');
  const name=pht?'PHT (giả định, không gồm HT)':String(g.unit);
  const groupKey=g.group==='GV'?'GV:'+groups.get(g.unit):pht?'PHT':'NV:'+g.unit;
  const groupName=g.group==='GV'?'GV '+groups.get(g.unit):pht?'PHT':'NV '+g.unit;
  const eligible=Array.from({length:12},(_,m)=>pht?n:members.filter(t=>{
   const v=changes.get(String(t.id))?.[m]||'0',summer=g.group==='GV'&&(m===5||m===6);
   if(!summer)return v==='0';return c.summer==='all'?v==='0'||v==='2':c.summer==='assigned'&&v==='2';
  }).length);
  return {id:JSON.stringify([g.group,g.unit,i]),name,groupKey,groupName,headcounts:Array(12).fill(n),eligible};
 });
}
// The server computes independently from validated personnel and planning exceptions.
function epsScenarioCalculate_(rows,c){
 const d=c.denominator==='good'?100+c.rate:100,buckets=new Map();
 rows.forEach(row=>{
  const id=c.scope==='school'?'SCHOOL':c.scope==='unit'?row.id:row.groupKey;
  if(!buckets.has(id))buckets.set(id,{id,name:c.scope==='school'?'Toàn trường (không gồm HT)':c.scope==='unit'?row.name:row.groupName,rows:[]});
  buckets.get(id).rows.push(row);
 });
 const groups=[...buckets.values()].map(b=>{
  let remainder=0;
  const months=Array.from({length:12},(_,m)=>{
   const headcount=epsScenarioSum_(b.rows.map(r=>r.headcounts[m])),n=epsScenarioSum_(b.rows.map(r=>r.eligible[m]));
   const amount=n*c.rate,strict=Math.floor(amount/d),prior=c.method==='carry'?remainder:0;
   const candidate=Math.floor((amount+prior)/d);
   remainder=c.method==='carry'?(amount+prior)%d:0;
   const ordinary=Math.min(n,candidate),exception=c.small==='trial'&&headcount>0&&headcount<5&&n>0,slots=exception?Math.max(ordinary,1):ordinary;
   return {headcount,n,strict,slots,prior,remainder,divisor:d,smallPending:c.small==='pending'&&headcount>0&&headcount<5,exception:slots>ordinary,aboveMonthly:slots>strict};
  });
  return {id:b.id,name:b.name,months,annual:epsScenarioSum_(months.map(x=>x.slots))};
 });
 const months=Array.from({length:12},(_,m)=>{
  const n=epsScenarioSum_(groups.map(g=>g.months[m].n)),slots=epsScenarioSum_(groups.map(g=>g.months[m].slots)),schoolStrict=Math.floor(n*c.rate/d);
  return {n,slots,schoolStrict,aboveSchool:slots>schoolStrict,aboveGroups:groups.filter(g=>g.months[m].aboveMonthly).map(g=>g.name),pending:groups.filter(g=>g.months[m].smallPending).map(g=>g.name)};
 });
 return {official:false,groups,months,annual:epsScenarioSum_(months.map(x=>x.slots)),aboveSchoolMonths:months.filter(x=>x.aboveSchool).length};
}
function epsScenarioResult_(snapshot){
 return ['unit','group','school'].flatMap(scope=>['monthly','carry'].map(method=>({scope,method,result:epsScenarioCalculate_(snapshot.rows,{...snapshot.config,scope,method})})));
}
function epsScenarioSnapshot_(u,p){
 epsScenarioRequireBGH_(u);
 const source=epsPlanStore27_(u,{},false);
 if(source.official!==false||p.roster!==source.roster||p.revision!==source.revision)nqError_('INVALID_STATE');
 const config=epsScenarioConfig_(p.config,source);
 const entries=p.entries===undefined?(source.plan?.entries||[]):p.entries;
 const rows=epsScenarioRows_(source,config,entries);
 if(!rows.length)nqError_('CONFIG_REQUIRED');
 // No names of individuals, tokens, or raw entries in this new audit sheet.
 return {engine:EPS_SCENARIO_VERSION_,official:false,status:'SIMULATION',roster:source.roster,planRevision:source.revision,config,rows,source:'CURRENT_ROSTER_WITH_PLANNING_EXCEPTIONS',calculatedAt:nqNow_()};
}
function epsScenarioSimulate_(u,p){
 const snapshot=epsScenarioSnapshot_(u,p);
 return {version:EPS_SCENARIO_VERSION_,official:false,snapshot,scenarios:epsScenarioResult_(snapshot)};
}
const EPS_SCENARIO_COLS_=Object.freeze(['id','eventId','at','by','event','key','requestDigest','payload']);
function epsScenarioSheet_(create){
 const book=nqBook_();let sh=book.getSheetByName('EPS_POLICY_SCENARIOS_2027');
 if(!sh&&create){sh=book.insertSheet('EPS_POLICY_SCENARIOS_2027');sh.getRange(1,1,1,EPS_SCENARIO_COLS_.length).setValues([EPS_SCENARIO_COLS_]);sh.setFrozenRows(1);}
 if(sh&&(!sh.getLastRow()||sh.getRange(1,1,1,EPS_SCENARIO_COLS_.length).getDisplayValues()[0].join('|')!==EPS_SCENARIO_COLS_.join('|')))nqError_('SCHEMA_MISMATCH');
 return sh;
}
function epsScenarioEvents_(sh){
 if(!sh||sh.getLastRow()<2)return [];
 return sh.getRange(2,1,sh.getLastRow()-1,EPS_SCENARIO_COLS_.length).getDisplayValues().map(a=>({id:a[0],eventId:a[1],at:a[2],by:a[3],event:a[4],key:a[5],requestDigest:a[6],payload:a[7]}));
}
function epsScenarioKey_(p){if(typeof p.idempotencyKey!=='string'||!/^[A-Za-z0-9_-]{12,100}$/.test(p.idempotencyKey))nqError_('INVALID_INPUT');return p.idempotencyKey;}
function epsScenarioAppend_(sh,record,payload){
 const json=JSON.stringify(payload);if(json.length>44000)nqError_('REPORT_TOO_LARGE');
 const rg=sh.getRange(sh.getLastRow()+1,1,1,EPS_SCENARIO_COLS_.length);
 rg.setNumberFormats([EPS_SCENARIO_COLS_.map(()=> '@')]);rg.setValues([[record.id,record.eventId,record.at,record.by,record.event,record.key,record.requestDigest,json].map(nqCell_)]);
 SpreadsheetApp.flush();
 return record;
}
function epsScenarioView_(events,id,full){
 const a=events.filter(r=>r.id===id);if(!a.length||a[0].event!=='SIMULATION')nqError_('NOT_FOUND');
 const first=a[0],last=a[a.length-1];let snapshot;
 try{snapshot=JSON.parse(first.payload);}catch(_){nqError_('INVALID_STATE');}
 if(snapshot.official!==false||snapshot.engine!==EPS_SCENARIO_VERSION_)nqError_('INVALID_STATE');
 const base={id,revision:last.eventId,status:last.event,createdAt:first.at,createdBy:first.by,updatedAt:last.at,updatedBy:last.by,config:snapshot.config,roster:snapshot.roster,planRevision:snapshot.planRevision,official:false};
 if(!full)return base;
 return {...base,snapshot,scenarios:epsScenarioResult_(snapshot),history:a.map(r=>({revision:r.eventId,at:r.at,by:r.by,status:r.event}))};
}
function epsScenarioFindRetry_(events,u,key,digest,event){
 const prior=events.find(r=>r.by===String(u.id)&&r.key===key);
 if(!prior)return null;
 if(prior.requestDigest!==digest||prior.event!==event)nqError_('INVALID_STATE');
 return epsScenarioView_(events,prior.id,true);
}
function epsScenarioSave_(u,p){
 epsScenarioRequireBGH_(u);
 const key=epsScenarioKey_(p),digest=nqDigest_(JSON.stringify([p.roster,p.revision,p.config,p.entries??null]));
 let sh=epsScenarioSheet_(false),events=epsScenarioEvents_(sh);
 const retry=epsScenarioFindRetry_(events,u,key,digest,'SIMULATION');if(retry)return retry;
 const snapshot=epsScenarioSnapshot_(u,p);
 if(!sh)sh=epsScenarioSheet_(true);
 const record={id:Utilities.getUuid(),eventId:Utilities.getUuid(),at:nqNow_(),by:String(u.id),event:'SIMULATION',key,requestDigest:digest};
 epsScenarioAppend_(sh,record,snapshot);events.push({...record,payload:JSON.stringify(snapshot)});
 return epsScenarioView_(events,record.id,true);
}
function epsScenarioTransition_(u,p,event){
 epsScenarioRequireBGH_(u);
 if(event==='APPROVED_SIMULATION'&&!nqHas_(u,'DECIDER'))nqError_('FORBIDDEN');
 const id=nqText_(p.id,100,true),revision=nqText_(p.expectedRevision,100,true),key=epsScenarioKey_(p);
 const digest=nqDigest_(JSON.stringify([id,revision,event])),sh=epsScenarioSheet_(false),events=epsScenarioEvents_(sh);
 const retry=epsScenarioFindRetry_(events,u,key,digest,event);if(retry)return retry;
 const old=epsScenarioView_(events,id,false);
 if(revision!==old.revision||old.status!==(event==='PROPOSED'?'SIMULATION':'PROPOSED'))nqError_('INVALID_STATE');
 // Proposals/approvals are only for internal simulation. No official activation.
 const source=epsPlanStore27_(u,{},false);
 if(source.roster!==old.roster||source.revision!==old.planRevision)nqError_('INVALID_STATE');
 const record={id,eventId:Utilities.getUuid(),at:nqNow_(),by:String(u.id),event,key,requestDigest:digest};
 const payload={official:false};
 epsScenarioAppend_(sh,record,payload);events.push({...record,payload:JSON.stringify(payload)});
 return epsScenarioView_(events,id,true);
}
function epsScenarioList_(u,p){
 epsScenarioRequireBGH_(u);
 const events=epsScenarioEvents_(epsScenarioSheet_(false)),latest=new Map();
 events.forEach(r=>latest.set(r.id,r));
 const ids=[...latest.values()].reverse().map(r=>r.id);
 const offset=p.offset===undefined?0:epsScenarioInt_(p.offset,0,Math.max(0,ids.length)),limit=p.limit===undefined?30:epsScenarioInt_(p.limit,1,100);
 return {version:EPS_SCENARIO_VERSION_,official:false,items:ids.slice(offset,offset+limit).map(id=>epsScenarioView_(events,id,false)),nextOffset:offset+limit<ids.length?offset+limit:null,canApproveSimulation:nqHas_(u,'DECIDER')};
}
function epsScenarioGet_(u,p){
 epsScenarioRequireBGH_(u);return epsScenarioView_(epsScenarioEvents_(epsScenarioSheet_(false)),nqText_(p.id,100,true),true);
}

// EPS: danh mục đối chiếu NQ134 là bản lựa chọn riêng, không thay đổi hồ sơ nội bộ.
const EPS_NQ134_SCOPE_VERSION_='EPS-NQ134-SCOPE-1';
function epsNq134Suggestion_(d){
 const job=nq52PersonnelNorm_([d.position,d.subject].filter(Boolean).join(' '));
 if(d.group==='NV'&&/(^|[^a-z])(bao ve|tap vu|phuc vu)([^a-z]|$)/.test(job))return 'Bảo vệ / phục vụ / tạp vụ';
 if(d.group==='GV'&&(epsNq52Contract_(d.contract)==='LABOR'||/^hop dong lao dong(?: |$)/.test(nq52PersonnelNorm_(d.contract))))return 'Giáo viên hợp đồng lao động';
 return '';
}
function epsNq134Roster_(u,month){
 if(!nqHas_(u,'BGH'))nqError_('FORBIDDEN');
 const users=nqRows_('NQ52_USERS'),active=users.filter(t=>nqActive_(t)&&['CBQL','GV','NV'].includes(String(t.group))),byId=new Map(active.map(t=>[String(t.id),t]));
 if(byId.size!==active.length||byId.has(''))nqError_('CONFIG_REQUIRED');
 const directory=typeof epsAccountDirectoryCached_==='function'?epsAccountDirectoryCached_():nq52AccountDirectory_(),persons=new Map();
 const reports=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month),byPerson=new Map(),findUser=epsMakeUserFinder_(users);
 for(const r of reports){const id=String(r.userId);if(!byPerson.has(id))byPerson.set(id,[]);byPerson.get(id).push(r);}
 const add=(d,t)=>{
  const id=String(d?.id||t?.id||''),group=String(d?.group||t?.group||''),unit=group==='CBQL'?'Ban Giám hiệu':String(d?.unit||t?.unit||'Chưa xác định');
  if(!id||persons.has(id))nqError_('CONFIG_REQUIRED');
  const matched=!!d&&!!t&&String(d.group)===String(t.group)&&String(d.unit)===String(t.unit),employment=d?nq52EmploymentCode_(d.employmentStatus):'OTHER_REVIEW',contract=d?epsNq52Contract_(d.contract):'UNKNOWN';
  let classification='',reportState=group==='CBQL'?'SEPARATE_AUTHORITY':'MISSING';
  if(group!=='CBQL'&&matched&&nqCanManageTarget_(u,t)){
   const rr=byPerson.get(id)||[];
   if(rr.length>1)reportState='CONFLICT';
   else if(rr.length===1){const r=rr[0];if(!nqCanRead_(u,r,findUser)||String(r.unit)!==String(t.unit))reportState='CONFLICT';else{reportState=String(r.state);if(r.state==='REVIEWED'){const c=nqJSON_(r.data).review?.proposedClass;if(['HTXSNV','HTTNV','HTNV','KHTNV'].includes(c))classification=c;else reportState='CONFLICT';}}}
  }
  persons.set(id,{id,name:String(d?.name||t?.name||'Chưa xác định'),group,unit,position:[...new Set([d?.position,d?.subject].filter(Boolean).map(String))].join(' · '),contractLabel:String(d?.contract||''),employment,contract,account:matched?'MATCHED':t?'UNMATCHED':'MISSING',suggested:d?epsNq134Suggestion_(d):'',reportState,classification});
 };
 for(const d of directory){if(d.sourceState!=='PRESENT'||!['CBQL','GV','NV'].includes(String(d.group)))continue;add(d,byId.get(String(d.id)));}
 for(const t of active)if(!persons.has(String(t.id)))add(null,t);
 if(!persons.size)nqError_('CONFIG_REQUIRED');
 const rows=[...persons.values()].sort((a,b)=>a.unit.localeCompare(b.unit,'vi')||a.name.localeCompare(b.name,'vi')||a.id.localeCompare(b.id));
 const roster=nqDigest_(JSON.stringify(rows.map(r=>[r.id,r.name,r.group,r.unit,r.position,r.contractLabel,r.employment,r.account,r.suggested]).sort((a,b)=>a[0].localeCompare(b[0]))));
 return {rows,roster};
}
function epsNq134Scope_(u,p,write){
 if(!nqHas_(u,'BGH'))nqError_('FORBIDDEN');
 const month=nqMonth_(p.month);if(month<'2027-01'||month>'2029-12')nqError_('INVALID_MONTH');
 const {rows,roster}=epsNq134Roster_(u,month),ids=new Set(rows.map(r=>r.id));
 const book=nqBook_(),sheetName='EPS_NQ134_SCOPE',headers=['month','revision','at','by','roster','excluded'];let sh=book.getSheetByName(sheetName);
 if(sh&&(!sh.getLastRow()||sh.getRange(1,1,1,headers.length).getDisplayValues()[0].join('|')!==headers.join('|')))nqError_('SCHEMA_MISMATCH');
 const last=sh&&sh.getLastRow()>1?sh.getRange(2,1,sh.getLastRow()-1,headers.length).getDisplayValues().reverse().find(r=>r[0]===month):null;
 const revision=last?last[1]:'',stored=last?JSON.parse(last[5]):[];
 if(!Array.isArray(stored)||stored.some(x=>typeof x!=='string')||new Set(stored).size!==stored.length)nqError_('CONFIG_REQUIRED');
 const result={version:EPS_NQ134_SCOPE_VERSION_,month,roster,revision,at:last?.[2]||'',changed:!!last&&last[4]!==roster,excluded:stored.filter(x=>ids.has(x)),rows,official:false};
 if(!write)return result;
 if(p.roster!==roster||p.revision!==revision)nqError_('INVALID_STATE');
 if(!Array.isArray(p.excluded)||p.excluded.length>rows.length||new Set(p.excluded).size!==p.excluded.length||p.excluded.some(x=>typeof x!=='string'||!ids.has(x)))nqError_('INVALID_INPUT');
 const next=Utilities.getUuid(),at=nqNow_(),excluded=p.excluded.slice().sort(),json=JSON.stringify(excluded);if(json.length>44000)nqError_('REPORT_TOO_LARGE');
 if(!sh){sh=book.insertSheet(sheetName);sh.getRange(1,1,1,headers.length).setValues([headers]);sh.setFrozenRows(1);}
 const rg=sh.getRange(sh.getLastRow()+1,1,1,headers.length);rg.setNumberFormats([headers.map(()=> '@')]);rg.setValues([[month,next,at,String(u.id),roster,json].map(nqCell_)]);
 return {...result,revision:next,at,changed:false,excluded};
}
