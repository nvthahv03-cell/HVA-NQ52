/** HVA–EPS | Bộ mã gom nhóm từ 9305cd3d9fa1b10bde00ea0937587073782c861c.
 * Chỉ dùng thay thế bộ 13 file gốc, không nạp đồng thời. Giữ nguyên nghiệp vụ và chế độ xác thực hiện có.
  * Tên nhận diện: HVA - EPS. Giữ định danh NQ52 nội bộ để tương thích dữ liệu, API và Script Properties hiện có.
 * Chưa tích hợp xác thực chung EDOS; không dùng để mở vận hành chính thức.
*/

// ===== BEGIN SOURCE: 02_WORKFLOW.gs | 8ba37d49a5a2c29888f2a55fd9b15e37871079e5 =====
/** HVA - EPS | 02_WORKFLOW.gs
 * Workflow scaffold; no official QD32 score engine yet.
 * Mutations run under the router's script lock.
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
function nqCanReview_(u,r){
  const t=nqUser_(r.userId);
  return !!t&&String(r.unit)===String(t.unit)&&nqCanManageTarget_(u,t);
}
function nqCanDecide_(u,r){
  const t=nqUser_(r.userId);
  return !!t&&String(t.group)!=='CBQL'&&!nqOwned_(u,r)&&nqHas_(u,'DECIDER');
}
function nqCanRead_(u,r){return nqOwned_(u,r)||nqCanReview_(u,r)||nqCanDecide_(u,r);}
function nqDate_(s,month){
  s=nqText_(s,10,true);if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.slice(0,7)!==month)nqError_('INVALID_DATE');
  const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)nqError_('INVALID_DATE');return s;
}
function nqListPeople_(u){
  if(!nqHas_(u,'TTCM')&&!nqHas_(u,'BGH')&&!nqHas_(u,'TTVP'))nqError_('FORBIDDEN');
  const directory=new Map(nq52AccountDirectory_().map(p=>[String(p.id),Number(p.sourceRow)]));
  const rows=nqRows_('NQ52_USERS').filter(t=>nqActive_(t)&&nqCanManageTarget_(u,t)).map(t=>({id:String(t.id),name:String(t.name),unit:String(t.unit),group:String(t.group),sourceOrder:directory.get(String(t.id))}));
  if(rows.some(t=>!Number.isInteger(t.sourceOrder)||t.sourceOrder<7)||new Set(rows.map(t=>t.sourceOrder)).size!==rows.length)nqError_('CONFIG_REQUIRED');
  return rows.sort((a,b)=>a.sourceOrder-b.sourceOrder);
}
function nqListRecords_(u,p,table){
  const month=nqMonth_(p.month);return nqRows_(table).filter(r=>String(r.month)===month&&nqCanRead_(u,r)).map(nqPublicRecord_);
}
function nqAssign_(u,p){
  const month=nqMonth_(p.month),t=nqActorTarget_(u,p.userId);if(!nqCanManageTarget_(u,t))nqError_('FORBIDDEN');
  const category=nqText_(p.category,1,true);if(!['A','B','C'].includes(category))nqError_('INVALID_CATEGORY');
  const retro=p.retro===true, current=Utilities.formatDate(new Date(),NQ.TZ,'yyyy-MM');
  if(month<current&&!retro)nqError_('HISTORICAL_TASK_REQUIRES_SOURCE');
  const data={title:nqText_(p.title,300,true),category,deliverable:nqText_(p.deliverable,2000,true),acceptance:nqText_(p.acceptance,2000,true),deadline:nqDate_(p.deadline,month),milestone:nqText_(p.milestone,1000,false),assignedBy:String(u.id),recordedAt:nqNow_(),retro,source:nqText_(p.source,1000,retro)};
  if(nqRows_('NQ52_REPORTS').some(r=>String(r.month)===month&&String(r.userId)===String(t.id)&&r.state!=='DRAFT'))nqError_('REPORT_ALREADY_SUBMITTED');
  if(nqRows_('NQ52_TASKS').some(r=>String(r.month)===month&&String(r.userId)===String(t.id)&&r.state!=='CANCELLED'&&nqJSON_(r.data).title.toLowerCase()===data.title.toLowerCase()))nqError_('DUPLICATE_TASK');
  const r=nqNewRecord_(month,t,data,'ASSIGNED');nqWrite_('NQ52_TASKS',r);nqAudit_(u.id,'TASK_ASSIGNED',r.id,{retro,month,userId:t.id});return nqPublicRecord_(r);
}
function nqAcceptTask_(u,p){
  const r=nqRecord_('NQ52_TASKS',p.id);if(!nqOwned_(u,r))nqError_('FORBIDDEN');nqState_(r,['ASSIGNED']);const d=nqJSON_(r.data);d.acceptedAt=nqNow_();const out=nqUpdateRecord_('NQ52_TASKS',r,d,'ACCEPTED');nqAudit_(u.id,'TASK_ACCEPTED',r.id,{});return out;
}
function nqTaskResult_(u,p){
  const r=nqRecord_('NQ52_TASKS',p.id);if(!nqOwned_(u,r))nqError_('FORBIDDEN');nqState_(r,['ACCEPTED','IN_PROGRESS','RESULT_RECORDED']);
  if(nqRows_('NQ52_REPORTS').some(x=>String(x.userId)===String(u.id)&&String(x.month)===String(r.month)&&x.state!=='DRAFT'))nqError_('REPORT_LOCKED');
  const d=nqJSON_(r.data), status=nqText_(p.resultStatus,30,true);
  if(!['COMPLETED','PARTIAL','NOT_COMPLETED'].includes(status))nqError_('INVALID_RESULT');
  d.result={status,description:nqText_(p.description,4000,true),evidence:nqText_(p.evidence,2000,false),recordedAt:nqNow_()};
  const out=nqUpdateRecord_('NQ52_TASKS',r,d,'RESULT_RECORDED');nqAudit_(u.id,'TASK_RESULT',r.id,{});return out;
}
function nqReportDraft_(u,p){
  const month=nqMonth_(p.month);let r=nqRows_('NQ52_REPORTS').find(x=>String(x.userId)===String(u.id)&&String(x.month)===month);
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
function epsNq52ScopePreview_(u,month,users,reports){
 const full=nqHas_(u,'BGH')||nqHas_(u,'DECIDER'),scope=full?'SCHOOL':'UNIT',directory=nq52AccountDirectory_(),byId=new Map(users.map(t=>[String(t.id),t]));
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
  const records=reports.filter(r=>String(r.userId)===id);
  let classification='',state='MISSING',reportId='';
  if(records.length>1){b.conflicts++;state='CONFLICT';}
  else if(records.length===1){
   const r=records[0];if(String(r.unit)!==String(d.unit)||!nqCanRead_(u,r)){b.conflicts++;state='CONFLICT';}
   else{state=String(r.state);reportId=String(r.id);if(r.state==='REVIEWED'){const c=nqJSON_(r.data).review?.proposedClass;if(keys.includes(c)){classification=c;b.proposed[c]++;}else{b.conflicts++;state='CONFLICT';}}}
  }
  details.push({id,name:String(d.name),unit,group,state,classification,reportId});
 }
 let unmatchedActive=0;
 for(const t of users)if(nqActive_(t)&&inScope(t)&&!matched.has(String(t.id)))unmatchedActive++;
 return {version:'EPS-NQ52-PREVIEW-1',month,scope,official:false,basis:'CV1757_VC_CC_CURRENT_DIRECTORY',groups:[...map.values()],details,unmatchedActive};
}

function nqSummary_(u,p){
  if(!nqHas_(u,'BGH')&&!nqHas_(u,'TTCM')&&!nqHas_(u,'DECIDER')&&!nqHas_(u,'TTVP'))nqError_('FORBIDDEN');
  const month=nqMonth_(p.month), people=nqRows_('NQ52_USERS').filter(t=>nqActive_(t)&&(nqCanManageTarget_(u,t)||nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL'&&String(t.id)!==String(u.id)));
  const reports=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month), buckets={};
  people.forEach(t=>{const key=String(t.group)+'|'+String(t.unit);const b=buckets[key]||(buckets[key]={group:String(t.group),unit:String(t.unit),active:0,draft:0,submitted:0,reviewed:0,proposed:{HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0}});b.active++;const r=reports.find(x=>String(x.userId)===String(t.id));if(!r)return;if(r.state==='DRAFT')b.draft++;if(r.state==='SUBMITTED'||r.state==='REVIEWED')b.submitted++;if(r.state==='REVIEWED'){b.reviewed++;const c=nqJSON_(r.data).review?.proposedClass;if(c&&Object.hasOwn(b.proposed,c))b.proposed[c]++;}});
  // Internal assessment planning population, not NQ52 eligibility.
  // Preserve existing review scopes: CBQL counts only, never disclose their reports here.
  const full=nqHas_(u,'BGH')||nqHas_(u,'DECIDER'),population=new Map(),ids=new Set();
  for(const t of nqRows_('NQ52_USERS')){
    if(!nqActive_(t))continue;
    const id=String(t.id),group=String(t.group),self=id===String(u.id);
    if(!['GV','NV','CBQL'].includes(group))continue;
    if(!full&&!(group!=='CBQL'&&(nqCanManageTarget_(u,t)||self)))continue;
    if(!id||ids.has(id))nqError_('CONFIG_REQUIRED');ids.add(id);
    const unit=group==='CBQL'?'Ban Giám hiệu':String(t.unit||'Chưa xác định tổ / bộ phận');
    const key=JSON.stringify([group,unit]);if(!population.has(key))population.set(key,{group,unit,active:0});population.get(key).active++;
  }
  let nq52Preview;try{nq52Preview=epsNq52ScopePreview_(u,month,nqRows_('NQ52_USERS'),reports);}catch(e){nq52Preview={version:'EPS-NQ52-PREVIEW-1',month,official:false,unavailable:true};}
  return {month,groups:Object.values(buckets),officialScoring:false,quotaCheck:false,nq52Preview,internalPopulation:{version:'EPS-INTERNAL-1',scope:full?'SCHOOL':'UNIT',groups:[...population.values()],basis:'CURRENT_ACTIVE_ACCOUNTS_NO_CONTRACT_FILTER',official:false},notes:'Counts of current active users in authorized scope, not final eligibility or official quota.'};
}

// ===== END SOURCE: 02_WORKFLOW.gs =====


// ===== BEGIN SOURCE: 08_BAO_CAO.gs | f6125bcda7136823bd60f79b1482f5c082a02137 =====
/** Monthly report draft only; not official result or B score. */
const NQ52_MONTHLY_DRAFT_VERSION='MONTHLY-DRAFT-2';
function nqSaveMonthlyDraft_(u,p){
 const month=nqMonth_(p.month),input=p.monthlyDraft;if(!input||input.version!==NQ52_MONTHLY_DRAFT_VERSION||!Array.isArray(input.items)||input.items.length>80)nqError_('INVALID_INPUT');
 let r=nqRows_('NQ52_REPORTS').find(x=>String(x.userId)===String(u.id)&&String(x.month)===month);if(r)nqState_(r,['DRAFT']);
 const tasks=nqRows_('NQ52_TASKS').filter(t=>String(t.userId)===String(u.id)&&String(t.month)===month&&t.state!=='CANCELLED'),map=new Map(tasks.map(t=>[String(t.id),t])),seen=new Set();
 function date(v){const s=nqText_(v,10,false);if(!s)return '';if(!/^\d{4}-\d{2}-\d{2}$/.test(s))nqError_('INVALID_DATE');const d=new Date(s+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)nqError_('INVALID_DATE');return s;}
 function choice(v,opts){const s=nqText_(v,70,false);if(s&&!opts.includes(s))nqError_('INVALID_INPUT');return s;}
 const items=input.items.map(x=>{if(!x||typeof x!=='object'||Array.isArray(x))nqError_('INVALID_INPUT');const sourceId=nqText_(x.sourceId,100,false);let title,target,deadline,sourceRef,key;if(sourceId){const t=map.get(sourceId);if(!t)nqError_('FORBIDDEN');const d=nqJSON_(t.data);title=String(d.title||'');target=String(d.deliverable||'');deadline=String(d.deadline||'');sourceRef=String(d.source||'');key='S:'+sourceId;}else{title=nqText_(x.title,300,true);target=nqText_(x.target,1000,false);deadline=date(x.deadline);sourceRef=nqText_(x.sourceRef,1000,false);key='M:'+title.toLowerCase().replace(/\s+/g,' ');}if(seen.has(key))nqError_('DUPLICATE_TASK');seen.add(key);const rate=x.completionRate;if(rate!==null&&(typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100))nqError_('INVALID_INPUT');const evidenceUrl=nqText_(x.evidenceUrl,1500,false);if(evidenceUrl&&!/^https?:\/\/[^\s]+$/i.test(evidenceUrl))nqError_('INVALID_INPUT');return {sourceId,sourceType:sourceId?'SYSTEM':'MANUAL',title,target,deadline,sourceRef,nature:choice(x.nature,['Thường xuyên','Đột xuất','Phối hợp','Dài hạn/đánh giá từng phần']),participation:choice(x.participation,['Chủ trì','Phối hợp','Thực hiện độc lập']),completedDate:date(x.completedDate),result:nqText_(x.result,3000,false),taskGroup:choice(x.taskGroup,["I. Theo chương trình, kế hoạch","II. Chuyên môn, thường xuyên theo vị trí việc làm","III. Đột xuất, phát sinh được giao","IV. Hội họp, tập huấn, đào tạo, bồi dưỡng và hoạt động khác"]),complexity:choice(x.complexity,["Bình thường","Phức tạp","Rất phức tạp"]),selfQuality:choice(x.selfQuality,["Chưa bảo đảm chất lượng","Bảo đảm chất lượng","Vượt mức chất lượng"]),incompleteReason:nqText_(x.incompleteReason,1000,false),lateReason:nqText_(x.lateReason,1000,false),recommendation:nqText_(x.recommendation,1000,false),taskStatus:choice(x.taskStatus,['Hoàn thành','Đang thực hiện','Chưa hoàn thành']),completionRate:rate,evidenceUrl,evidenceNote:nqText_(x.evidenceNote,1500,false),note:nqText_(x.note,1000,false)};});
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
  const people=nqRows_('NQ52_USERS'),scope=new Map(people.filter(t=>nqCanManageTarget_(u,t)||nqHas_(u,'DECIDER')&&String(t.group)!=='CBQL'&&!nqOwned_(u,{userId:t.id})).map(t=>[String(t.id),t]));
  // Retain existing record-level authorization. Do not expand authority for CBQL.
  const records=nqRows_('NQ52_HISTORY').filter(r=>String(r.month)>=start&&String(r.month)<=end&&scope.has(String(r.userId))&&nqCanRead_(u,r)).map(r=>({month:String(r.month),userId:String(r.userId),unit:String(r.unit),state:String(r.state),classification:nqJSON_(r.data).classification}));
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
