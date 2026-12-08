/** HVA-NQ52 — pure draft reference calculator. Not official quota, no database writes.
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
