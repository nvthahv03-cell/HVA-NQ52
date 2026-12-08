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
