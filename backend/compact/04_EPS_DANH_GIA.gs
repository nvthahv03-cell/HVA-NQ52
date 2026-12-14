/** HVA–EPS | Bộ mã gom nhóm từ 9305cd3d9fa1b10bde00ea0937587073782c861c.
 * Chỉ dùng thay thế bộ 13 file gốc, không nạp đồng thời. Giữ nguyên nghiệp vụ và chế độ xác thực hiện có.
  * Tên nhận diện: HVA - EPS. Giữ định danh NQ52 nội bộ để tương thích dữ liệu, API và Script Properties hiện có.
 * Chưa tích hợp xác thực chung EDOS; không dùng để mở vận hành chính thức.
*/

// ===== BEGIN SOURCE: 07_QD32.gs | 220103efe6ba85e6bc4979822a064f8ca4abf3b6 =====
/** HVA - EPS | 07_QD32.gs
 * Reference: QD32/2026/QD-UBND, Phu luc III, Mau 03, PDF pp.47-52.
 * Draft only; not an approved school rubric or an official score/classification engine.
 * No client input for B, C, management evaluation or official decision.
 */
const NQ52_QD32_DRAFT_VERSION="QD32-M03-2026-04-23-DRAFT1";
const NQ52_QD32_A_MAX=Object.freeze({"I.1.a":0.75,"I.1.b":0.5,"I.1.c":0.5,"I.1.d":0.75,"I.1.đ":0.75,"I.1.e":0.75,"I.1.ê":0.5,"I.1.g":0.5,"I.2.a":1,"I.2.b":1,"I.2.c":1,"I.2.d":2,"II.1.a":1,"II.1.b":0.75,"II.1.c":0.75,"II.2.a":1.5,"II.2.b":1,"II.3.a":1.5,"II.3.b":1,"II.4.a":1.5,"II.4.b":1,"III.1":2.5,"III.2":2.5,"III.3":2.5,"III.4":2.5});
function nqAssessmentDraft_(u,p){
  if(!['GV','NV'].includes(String(u.group)))nqError_('FORBIDDEN');
  if(!p||typeof p!=='object'||Array.isArray(p)||p.version!==NQ52_QD32_DRAFT_VERSION||!Array.isArray(p.items)||p.items.length!==25)nqError_('INVALID_INPUT');
  const seen={},items=p.items.map(item=>{
    if(!item||typeof item!=='object'||typeof item.id!=='string'||!Object.prototype.hasOwnProperty.call(NQ52_QD32_A_MAX,item.id)||seen[item.id])nqError_('INVALID_INPUT');
    seen[item.id]=true;const max=NQ52_QD32_A_MAX[item.id],score=item.score;
    if(score!==null&&(typeof score!=='number'||!Number.isFinite(score)||score<0||score>max||Math.abs(score*100-Math.round(score*100))>1e-7))nqError_('INVALID_INPUT');
    return {id:item.id,score,reason:nqText_(item.reason,500,false)};
  });
  const complete=items.every(x=>x.score!==null);
  return {version:NQ52_QD32_DRAFT_VERSION,items,complete,selfA:complete?Math.round(items.reduce((a,x)=>a+x.score,0)*100)/100:null,official:false,updatedAt:nqNow_()};
}
function nqQD32ReferenceBand_(kind,rate){
  if(!['quantity','progress','quality'].includes(kind)||typeof rate!=='number'||!Number.isFinite(rate)||rate<0||rate>100)nqError_('INVALID_INPUT');
  const bands=kind==='quality'?[[95,30],[90,25],[80,20],[70,15],[60,10],[50,5],[0,0]]:[[100,20],[90,15],[80,10],[70,5],[60,1],[0,0]];
  const max=bands.find(x=>rate>=x[0])[1];
  return {rate,bandMax:max,referencePoints:rate*max/100,official:false};
}

// ===== END SOURCE: 07_QD32.gs =====


// ===== BEGIN SOURCE: 09_LANH_DAO_RASOAT.gs | 7a4ed0e304ab44a73d9aa56a7ca91349b730cb89 =====
/** QD32 M02/M5A draft and review rehearsal. No official classification. */
const NQ52_LEADERSHIP_VERSION='LEADERSHIP-DRAFT-1';
const NQ52_LEADERSHIP_A=Object.freeze({"I.1.a":0.75,"I.1.b":0.5,"I.1.c":0.5,"I.1.d":0.75,"I.1.đ":0.75,"I.1.e":0.75,"I.1.ê":0.5,"I.1.g":0.5,"I.2.a":1,"I.2.b":1,"I.2.c":1,"I.2.d":2,"II.1.a":0.5,"II.1.b":0.5,"II.1.c":0.5,"II.1.d":0.5,"II.1.đ":0.5,"II.2.a":1.5,"II.2.b":1,"II.3.a":1.5,"II.3.b":1,"II.4.a":1.5,"II.4.b":1,"III.1":2.5,"III.2":2.5,"III.3":2.5,"III.4":2.5});
function nqFormProfile_(u){
 const raw=PropertiesService.getScriptProperties().getProperty('NQ52_FORM_PROFILE')||'{}';let map;try{map=JSON.parse(raw);}catch(_){nqError_('CONFIG_REQUIRED');}
 if(!map||typeof map!=='object'||Array.isArray(map))nqError_('CONFIG_REQUIRED');
 const key=String(u.id),explicit=Object.prototype.hasOwnProperty.call(map,key),form=explicit?map[key]:String(u.group)==='CBQL'&&nqHas_(u,'BGH')?'M5A':['GV','NV'].includes(String(u.group))?'M03':'UNCONFIGURED';
 if(!['M03','M02','M5A','UNCONFIGURED'].includes(form))nqError_('CONFIG_REQUIRED');
 if(String(u.group)==='CBQL'&&form!=='M5A'&&form!=='UNCONFIGURED')nqError_('CONFIG_REQUIRED');
 if(form==='M5A'&&!(String(u.group)==='CBQL'&&nqHas_(u,'BGH')))nqError_('CONFIG_REQUIRED');
 return {form,explicit,official:false};
}
function nqValidCalendarDate_(value){
 return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&value.slice(0,4)!=='0000'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
}
function nqLeadershipDraft_(u,p){
 const profile=nqFormProfile_(u),form=profile.form,d=p.leadershipDraft;
 if(!['M02','M5A'].includes(form))nqError_('FORBIDDEN');
 if(!d||d.form!==form||d.version!==NQ52_LEADERSHIP_VERSION||!Array.isArray(d.items)||d.items.length!==27)nqError_('INVALID_INPUT');
 const seen=new Set(),items=d.items.map(x=>{if(!x||typeof x.id!=='string'||!Object.prototype.hasOwnProperty.call(NQ52_LEADERSHIP_A,x.id)||seen.has(x.id))nqError_('INVALID_INPUT');seen.add(x.id);const score=x.score;if(score!==null&&(typeof score!=='number'||!Number.isFinite(score)||score<0||score>NQ52_LEADERSHIP_A[x.id]||Math.abs(score*100-Math.round(score*100))>1e-7))nqError_('INVALID_INPUT');return {id:x.id,score,reason:nqText_(x.reason,500,false)};});
 const keys=['unitOutcome','implementation','cohesion'],basis={};for(const k of keys){const x=d.basis&&d.basis[k];if(!x||![null,50,100].includes(x.rate))nqError_('INVALID_INPUT');basis[k]={rate:x.rate,evidence:nqText_(x.evidence,2000,x.rate!==null)};}
 const complete=items.every(x=>x.score!==null);
 const month=nqMonth_(p.month);let r=epsUniqueMonthlyReport_(u,month);if(r)nqState_(r,['DRAFT']);const data=r?nqJSON_(r.data):{};
 data.leadershipDraft={version:NQ52_LEADERSHIP_VERSION,form,items,complete,selfA:complete?Math.round(items.reduce((a,x)=>a+x.score,0)*100)/100:null,basis,taskNarrative:nqText_(d.taskNarrative,8000,false),partyRole:nqText_(d.partyRole,300,false),unionRole:nqText_(d.unionRole,300,false),position:nqText_(d.position,300,false),birthDate:nqText_(d.birthDate,10,false),official:false,updatedAt:nqNow_()};
 if(data.leadershipDraft.birthDate&&!nqValidCalendarDate_(data.leadershipDraft.birthDate))nqError_('INVALID_DATE');
 data.self={strength:nqText_(p.strength,5000,false),weakness:nqText_(p.weakness,5000,false),solution:nqText_(p.solution,5000,false),proposedClass:nqClass_(p.proposedClass,false),updatedAt:nqNow_()};
 if(JSON.stringify(data).length>45000)nqError_('REPORT_TOO_LARGE');
 if(!r){r=nqNewRecord_(month,u,data,'DRAFT');nqWrite_('NQ52_REPORTS',r);}else nqUpdateRecord_('NQ52_REPORTS',r,data,'DRAFT');nqAudit_(u.id,'LEADERSHIP_DRAFT',r.id,{form});return nqPublicRecord_(r);
}
function nqReviewFingerprint_(r,d){
 const tasks=nqRows_('NQ52_TASKS').filter(t=>String(t.userId)===String(r.userId)&&String(t.month)===String(r.month)&&t.state!=='CANCELLED').map(t=>[String(t.id),t.state,String(t.data)]).sort((a,b)=>a[0].localeCompare(b[0]));
 return nqDigest_(JSON.stringify([d.self||null,d.monthlyDraft||null,d.assessmentDraft||null,d.leadershipDraft||null,d.additionalWork||'',d.sourceNote||'',tasks]));
}
function nqPilotReview_(u,p){
 if(PropertiesService.getScriptProperties().getProperty('NQ52_REVIEW_REHEARSAL')!=='ON')nqError_('CONFIG_REQUIRED');
 const r=nqRecord_('NQ52_REPORTS',p.id);if(!nqCanRead_(u,r))nqError_('FORBIDDEN');nqState_(r,['DRAFT']);if(String(r.month)!==nqMonth_(p.month))nqError_('INVALID_STATE');
 epsUniqueMonthlyReport_({id:r.userId},String(r.month));
 const d=nqJSON_(r.data),step=nqText_(p.step,30,true),prior=d.pilotReview||{},fingerprint=nqReviewFingerprint_(r,d),target=nqUser_(r.userId);
 if(!target||!nqActive_(target)||String(target.group)==='CBQL')nqError_('FORBIDDEN'); // CBQL requires separate authority mapping.
 let next;
 if(step==='REQUEST'){
  if(!nqOwned_(u,r))nqError_('FORBIDDEN');
  if(prior.fingerprint===fingerprint&&['REQUESTED','REVIEWED','COLLECTIVE_NOTED','DECISION_DRAFT'].includes(prior.state))nqError_('INVALID_STATE');
  const form=nqFormProfile_(u).form,a=form==='M02'?d.leadershipDraft:d.assessmentDraft;
  if(!['M02','M03'].includes(form)||!a||!a.complete||(form==='M02'&&a.form!=='M02')||!d.monthlyDraft?.items?.length||d.monthlyDraft.confirmTruth!==true||!d.self?.strength||!d.self?.weakness||!d.self?.solution||!d.self?.proposedClass)nqError_('INCOMPLETE_REPORT');
  next={state:'REQUESTED',fingerprint,form,requestedAt:nqNow_(),official:false};
 }else{
  if(prior.fingerprint!==fingerprint)nqError_('INVALID_STATE');
  if(step==='RETURN'||step==='REVIEW'){
   if(!nqCanReview_(u,r))nqError_('FORBIDDEN');if(prior.state!=='REQUESTED')nqError_('INVALID_STATE');
   next={...prior,state:step==='RETURN'?'RETURNED':'REVIEWED',review:{by:String(u.id),at:nqNow_(),comment:nqText_(p.comment,4000,true),proposedClass:step==='REVIEW'?nqClass_(p.proposedClass,true):'',official:false}};
  }else if(step==='COLLECTIVE'){
   if(!nqHas_(u,'BGH')||!nqCanReview_(u,r))nqError_('FORBIDDEN');if(prior.state!=='REVIEWED')nqError_('INVALID_STATE');
   const meeting=nqRecord_('NQ52_MEETINGS',p.meetingId);if(String(meeting.month)!==String(r.month))nqError_('INVALID_STATE');
   next={...prior,state:'COLLECTIVE_NOTED',collective:{by:String(u.id),at:nqNow_(),meetingId:String(meeting.id),reference:nqText_(p.reference,500,true),comment:nqText_(p.comment,4000,true),proposedClass:nqClass_(p.proposedClass,true),official:false}};
  }else if(step==='DECISION_DRAFT'){
   if(!nqCanDecide_(u,r))nqError_('FORBIDDEN');if(prior.state!=='COLLECTIVE_NOTED')nqError_('INVALID_STATE');
   next={...prior,state:'DECISION_DRAFT',decision:{by:String(u.id),at:nqNow_(),comment:nqText_(p.comment,4000,true),proposedClass:nqClass_(p.proposedClass,true),official:false}};
  }else nqError_('INVALID_INPUT');
 }
 d.pilotReview=next;if(JSON.stringify(d).length>45000)nqError_('REPORT_TOO_LARGE');nqUpdateRecord_('NQ52_REPORTS',r,d,'DRAFT');nqAudit_(u.id,'PILOT_REVIEW_'+step,r.id,{official:false});return nqPublicRecord_(r);
}
function nqPilotReviewInfo_(u,p){
 const enabled=PropertiesService.getScriptProperties().getProperty('NQ52_REVIEW_REHEARSAL')==='ON',month=nqMonth_(p.month);
 const policy=nqHas_(u,'BGH')?nqSchoolPolicyStatus_():null;
 if(!enabled)return {enabled:false,items:[],policy};
 const rows=nqRows_('NQ52_REPORTS').filter(r=>String(r.month)===month),counts=new Map();for(const r of rows){const id=String(r.userId);counts.set(id,(counts.get(id)||0)+1);}
 const visible=rows.filter(r=>r.state==='DRAFT'&&nqCanRead_(u,r));if(visible.some(r=>counts.get(String(r.userId))>1))nqError_('CONFIG_REQUIRED');
 const items=visible.map(r=>{const d=nqJSON_(r.data),pr=d.pilotReview,t=nqUser_(r.userId),own=nqOwned_(u,r);if(!t||!nqActive_(t)||String(t.group)==='CBQL'||(!own&&!pr))return null;const fresh=!!pr&&pr.fingerprint===nqReviewFingerprint_(r,d);return {id:String(r.id),name:String(t.name),unit:String(t.unit),own,state:pr?(fresh?pr.state:'STALE'):'NOT_REQUESTED',canReview:!own&&nqCanReview_(u,r),canCollective:!own&&nqHas_(u,'BGH')&&nqCanReview_(u,r),canDecide:!own&&nqCanDecide_(u,r),review:pr?.review||null,collective:pr?.collective||null,decision:pr?.decision||null,evidenceBrief:nqMayShowEvidenceBrief_(own,nqCanReview_(u,r),nqCanDecide_(u,r),fresh,pr?.state)&&typeof nqEvidenceBrief==='function'&&Array.isArray(d.monthlyDraft?.items)?nqEvidenceBrief(d.monthlyDraft.items):null};}).filter(Boolean);
 return {enabled:true,items,policy};
}

/** Status of private school configuration; presence is not verification/approval. */
function nqSchoolPolicyStatus_(){
 const raw=PropertiesService.getScriptProperties().getProperty('NQ52_SCHOOL_POLICY')||'{}';let p;try{p=JSON.parse(raw);}catch(_){return {invalid:true,checks:[]};}
 if(!p||typeof p!=='object'||Array.isArray(p))return {invalid:true,checks:[]};
 const fields=[['regulationReference','Quy chế nhà trường và số văn bản'],['effectiveDate','Ngày hiệu lực'],['productCatalogueReference','Danh mục công việc, sản phẩm và quy đổi'],['eligibilityReference','Danh sách đối tượng, chức vụ và ngoại lệ'],['authorityReference','Thẩm quyền quản lý, xét duyệt và quyết định'],['assessmentCalendarReference','Lịch thực hiện, biên bản và hạn báo cáo'],['similarGroupsReference','Danh sách nhóm nhiệm vụ tương đồng']];
 const checks=fields.map(([key,label])=>({key,label,provided:typeof p[key]==='string'&&!!p[key].trim()&&(key!=='effectiveDate'||(/^\d{4}-\d{2}-\d{2}$/.test(p[key])&&Number.isFinite(Date.parse(p[key]))&&new Date(p[key]).toISOString().slice(0,10)===p[key]&&p[key].slice(0,4)!=='0000'))}));
 return {checks,invalid:false,verified:false,officialEnabled:false};
}
function nqQuotaReference_(excellent,good){
 if(!Number.isInteger(excellent)||!Number.isInteger(good)||excellent<0||good<0)nqError_('INVALID_INPUT');
 return {excellent,good,ordinaryCap:Math.floor(good/5),withinOrdinaryCap:excellent*5<=good,requiresSeparateManagerExceptionCheck:true,official:false};
}

/** Read-only evidence summary, gated by existing report authorization and current rehearsal snapshot. */
function nqMayShowEvidenceBrief_(own,canReview,canDecide,fresh,state){
 return own===true || (fresh===true && (canReview===true||canDecide===true) && ['REQUESTED','REVIEWED','COLLECTIVE_NOTED','DECISION_DRAFT'].includes(state));
}

// ===== END SOURCE: 09_LANH_DAO_RASOAT.gs =====


// ===== BEGIN SOURCE: 10_KY_DANH_GIA_CAN_DOI.gs | 6c40a3de5405924b0fd603bb5f568c2c40c796e4 =====
/** HVA - EPS — pure draft reference calculator. Not official quota, no database writes.
 * Call only with complete per-period group/unit snapshots, confirmed eligible counts,
 * approved monthly reference capacity and policy version. Missing rows must be supplied as MISSING.
 * A gap or a missing month makes cumulative balance unknown; no entitlement carries forward.
 * Different policy versions are separate series. Use a reviewed bridge for cross-version reports.
 * Not wired to Router or UI; requires school approval and integration tests.
 */
function nqPeriodBalance(rows,start,end){
  const monthOK=m=>typeof m==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  if(!monthOK(start)||!monthOK(end)||start>end||start.slice(0,4)!==end.slice(0,4)||!Array.isArray(rows))throw Error('INVALID_PERIOD');
  const byMonth=new Map();
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  for(const r of rows){
    if(!r||!monthOK(r.month)||r.month<start||r.month>end||typeof r.group!=='string'||!r.group.trim()||typeof r.unit!=='string'||!r.unit.trim()||typeof r.policyVersion!=='string'||!r.policyVersion.trim())throw Error('INVALID_ROW');
    if(!['CONFIRMED','MISSING'].includes(r.status))throw Error('INVALID_STATUS');
    if(r.status==='CONFIRMED'&&(!natural(r.eligible)||!natural(r.excellent)||r.excellent>r.eligible))throw Error('INVALID_COUNTS');
    const k=JSON.stringify([r.month,r.group,r.policyVersion]);if(!byMonth.has(k))byMonth.set(k,[]);
    const list=byMonth.get(k);if(list.some(x=>x.unit===r.unit))throw Error('DUPLICATE_UNIT');list.push(r);
  }
  const result=[],balances=new Map();
  for(const [k,list] of [...byMonth].sort((a,b)=>a[0].localeCompare(b[0]))){
    const [month,group,policyVersion]=JSON.parse(k);
    const ready=list.every(r=>r.status==='CONFIRMED'&&natural(r.referenceCapacity))&&new Set(list.map(r=>r.referenceCapacity)).size===1;
    const total=ready?list.reduce((s,r)=>s+r.eligible,0):null;
    const cap=ready?list[0].referenceCapacity:null;
    if(ready&&cap>total)throw Error('INVALID_CAPACITY');
    for(const r of list){
      const key=JSON.stringify([group,policyVersion,r.unit]),prev=balances.get(key);
      const reference=ready?(total===0?0:r.eligible*cap/total):null;
      const delta=reference===null?null:reference-r.excellent;
      const expected=prev?Number(prev.month.slice(5))+1:Number(start.slice(5));
      const continuous=Number(month.slice(5))===expected&&(!prev||prev.balance!==null);
      const balance=continuous&&delta!==null?(prev?.balance??0)+delta:null;
      balances.set(key,{month,balance});
      result.push({month,group,policyVersion,unit:r.unit,eligible:r.status==='CONFIRMED'?r.eligible:null,excellent:r.status==='CONFIRMED'?r.excellent:null,reference,delta,balance,official:false});
    }
  }
  return result;
}

// ===== END SOURCE: 10_KY_DANH_GIA_CAN_DOI.gs =====
