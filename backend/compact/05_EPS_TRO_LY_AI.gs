/** HVA–EPS | Bộ mã gom nhóm từ 9305cd3d9fa1b10bde00ea0937587073782c861c.
 * Chỉ dùng thay thế bộ 13 file gốc, không nạp đồng thời. Giữ nguyên nghiệp vụ và chế độ xác thực hiện có.
  * Tên nhận diện: HVA - EPS. Giữ định danh NQ52 nội bộ để tương thích dữ liệu, API và Script Properties hiện có.
 * Chưa tích hợp xác thực chung EDOS; không dùng để mở vận hành chính thức.
*/

// ===== BEGIN SOURCE: 11_TRO_LY_MINH_CHUNG.gs | f010d9aa4f734b258a2958d19bf968192397ddfa =====
/** HVA - EPS: independent, read-only rule checker for monthly self-reported evidence.
 * Not an AI model or a score engine; references are unverified. No external requests.
 * Do not expose through Router until authorization, report scope and snapshot checks are tested.
 * Never send personal data, credentials, raw evidence or private URLs to EDOS or an external AI without approval.
 * EDOS reference pattern: HVA_Assistant_Shared.js — bounded context, server authentication, explicit errors; no shared URL/token.
 */
function nqEvidenceBrief(items){
  if(!Array.isArray(items)||items.length>80)throw Error('INVALID_INPUT');
  const text=v=>typeof v==='string'&&v.trim().length>0;
  const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
  const rows=items.map((t,i)=>{
    if(!t||typeof t!=='object'||Array.isArray(t))throw Error('INVALID_INPUT');
    const flags=[];
    const linked=text(t.evidenceUrl)&&/^https?:\/\/[^\s]+$/i.test(t.evidenceUrl);
    const note=text(t.evidenceNote);
    if(!text(t.sourceId)&&!text(t.sourceRef))flags.push('MISSING_ASSIGNMENT_SOURCE');
    if(!linked&&!note)flags.push('MISSING_EVIDENCE');
    if(!text(t.taskStatus)||!text(t.result))flags.push('MISSING_RESULT');
    if(!date(t.deadline))flags.push('MISSING_OR_INVALID_DEADLINE');
    if(t.taskStatus==='Hoàn thành'){
      if(t.completionRate!==100)flags.push('COMPLETION_RATE_CONFLICT');
      if(!date(t.completedDate))flags.push('MISSING_OR_INVALID_COMPLETION_DATE');
      if(!['Bảo đảm chất lượng','Vượt mức chất lượng','Chưa bảo đảm chất lượng'].includes(t.selfQuality))flags.push('MISSING_QUALITY_CLAIM');
    }else if(t.completionRate===100||text(t.completedDate)||text(t.selfQuality))flags.push('REVIEW_STATUS_CONFLICT');
    if(t.selfQuality==='Vượt mức chất lượng')flags.push('EXCEEDS_REQUIRES_MANAGER_CONFIRMATION');
    const timing=t.taskStatus==='Hoàn thành'&&date(t.deadline)&&date(t.completedDate)?(t.completedDate<=t.deadline?'CLAIMED_ON_TIME':'CLAIMED_LATE'):'UNKNOWN';
    return {row:i+1,sourceType:text(t.sourceId)?'SYSTEM_REFERENCE':'SELF_DECLARED',evidenceStatus:linked||note?'DECLARED_UNVERIFIED':'MISSING',timing,flags};
  });
  return {version:'EVIDENCE-BRIEF-1',mode:'RULE_CHECK_NOT_AI',official:false,mayRecommendClassification:false,total:rows.length,withEvidence:rows.filter(r=>r.evidenceStatus==='DECLARED_UNVERIFIED').length,needsReview:rows.filter(r=>r.flags.length>0).length,rows};
}

// ===== END SOURCE: 11_TRO_LY_MINH_CHUNG.gs =====


// ===== BEGIN SOURCE: 12_EPS_CHI_SO_THAM_DINH.gs | 9227cc23a7e4cb282c535854e9bd2b5a10bb96e6 =====
/** HVA–EPS | draft verified-task indicators and synthetic regression tests.
 * Input contract: trusted server-side, authorized review records for a single period only; NEVER client/self-declared flags.
 * Standalone draft: not connected to Router, no database writes, no model calls.
 * Quality is percent meeting level 3/4 among quality-reviewed completed tasks; always show coverage.
 * No official score, classification, quota or entitlement. School rubric requires approval.
 */
function nqEpsVerifiedIndicators(rows, cutoff) {
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const nonempty=v=>typeof v==='string'&&v.trim().length>0;
 if(!date(cutoff)||!Array.isArray(rows)||rows.length>500)throw Error('INVALID_INPUT');
 const ids=new Set();let n=0,c=0,t=0,q=0,accepted=0,unknown=0,missingDate=0,excluded=0;const issues=[];
 for(const r of rows){
  if(!r||!nonempty(r.id)||ids.has(r.id)||!date(r.deadline)||!['ACTIVE','CANCELLED','OUT_OF_SCOPE'].includes(r.scope))throw Error('INVALID_TASK');
  ids.add(r.id);
  if(r.scope!=='ACTIVE'||r.deadline>cutoff){excluded++;continue}
  n++;
  if(!['COMPLETED','NOT_COMPLETED','PENDING'].includes(r.reviewStatus))throw Error('INVALID_REVIEW_STATUS');
  if(r.reviewStatus==='PENDING'||!nonempty(r.reviewRef)){unknown++;issues.push({id:r.id,code:'REVIEW_REQUIRED'});continue}
  if(r.reviewStatus==='NOT_COMPLETED')continue;
  if(!nonempty(r.evidenceRef)){unknown++;issues.push({id:r.id,code:'VERIFIED_EVIDENCE_REQUIRED'});continue}
  if(date(r.completedDate)&&r.completedDate>cutoff){unknown++;issues.push({id:r.id,code:'COMPLETION_AFTER_CUTOFF'});continue}
  c++;
  if(!date(r.completedDate)){missingDate++;issues.push({id:r.id,code:'COMPLETION_DATE_REQUIRED'})}
  else if(r.completedDate<=r.deadline)t++;
  if([1,2,3,4].includes(r.qualityLevel)&&nonempty(r.qualityReviewRef)){q++;if(r.qualityLevel>=3)accepted++}
  else issues.push({id:r.id,code:'QUALITY_REVIEW_REQUIRED'});
 }
 const pct=(a,b)=>b?Math.round(a*10000/b)/100:null;
 return {version:'EPS-INDICATORS-1',mode:'REFERENCE_ONLY',official:false,mayRecommendClassification:false,counts:{due:n,completedVerified:c,onTimeVerified:t,qualityReviewed:q,qualityMeetsRequirement:accepted,unresolved:unknown,missingCompletionDate:missingDate,excluded},indicators:{quantity:unknown===0?pct(c,n):null,timeliness:unknown===0&&missingDate===0?pct(t,n):null,qualityMeetRate:pct(accepted,q),qualityCoverage:pct(q,c)},issues};
}

function nqEpsVerifiedIndicatorsSelfTest(){
 const base={id:'T1',deadline:'2026-12-05',scope:'ACTIVE',reviewStatus:'COMPLETED',reviewRef:'REVIEW-1',evidenceRef:'EVIDENCE-1',completedDate:'2026-12-05',qualityLevel:3,qualityReviewRef:'QUALITY-1'}, cutoff='2026-12-08';
 const run=(rows)=>nqEpsVerifiedIndicators(rows,cutoff);
 const cases=[
 ['empty',()=>run([]).indicators.quantity===null],
 ['verified complete',()=>{const x=run([base]);return x.indicators.quantity===100&&x.indicators.timeliness===100&&x.indicators.qualityMeetRate===100}],
 ['late',()=>run([{...base,completedDate:'2026-12-06'}]).indicators.timeliness===0],
 ['pending',()=>run([{...base,reviewStatus:'PENDING'}]).indicators.quantity===null],
 ['no review',()=>run([{...base,reviewRef:''}]).counts.unresolved===1],
 ['no evidence',()=>run([{...base,evidenceRef:''}]).indicators.quantity===null],
 ['invalid date',()=>run([{...base,completedDate:'2026-02-30'}]).indicators.timeliness===null],
 ['future completion',()=>{const x=run([{...base,completedDate:'2026-12-09'}]);return x.indicators.timeliness===null&&x.indicators.quantity===null&&x.counts.completedVerified===0&&x.counts.qualityReviewed===0&&x.issues[0].code==='COMPLETION_AFTER_CUTOFF'}],
 ['quality missing',()=>{const x=run([{...base,qualityReviewRef:''}]);return x.indicators.qualityMeetRate===null&&x.indicators.qualityCoverage===0}],
 ['quality below',()=>run([{...base,qualityLevel:2}]).indicators.qualityMeetRate===0],
 ['exclude cancelled',()=>run([{...base,scope:'CANCELLED'}]).counts.due===0],
 ['exclude not due',()=>run([{...base,deadline:'2026-12-09'}]).counts.due===0],
 ['not complete',()=>run([{...base,reviewStatus:'NOT_COMPLETED'}]).indicators.quantity===0],
 ['mixed',()=>{const x=run([base,{...base,id:'T2',reviewStatus:'NOT_COMPLETED'}]);return x.indicators.quantity===50&&x.indicators.timeliness===50}],
 ['duplicate rejects',()=>{try{run([base,base]);return false}catch(e){return e.message==='INVALID_TASK'}}],
 ['no official decision',()=>{const x=run([base]);return x.official===false&&x.mayRecommendClassification===false}],
 ['partial quality coverage',()=>{const x=run([base,{...base,id:'T2',qualityReviewRef:''}]);return x.indicators.qualityMeetRate===100&&x.indicators.qualityCoverage===50}],
 ['out of scope',()=>run([{...base,scope:'OUT_OF_SCOPE'}]).counts.due===0]
 ];
 return cases.map(([name,test])=>({name,pass:test()===true}));
}

// ===== END SOURCE: 12_EPS_CHI_SO_THAM_DINH.gs =====
