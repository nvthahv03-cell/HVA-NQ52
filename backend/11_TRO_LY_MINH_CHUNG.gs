/** HVA-NQ52: independent, read-only rule checker for monthly self-reported evidence.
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
