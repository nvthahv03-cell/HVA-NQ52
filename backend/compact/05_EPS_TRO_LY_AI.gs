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


// ===== EPS editor-only aggregate smoke test =====
function EPS_TEST_FULL(){
  // Editor only. No writes, no password/token access, no external calls.
  const started=Date.now(),checks=[];
  function add(id,group,status,message){checks.push({id,group,status,message});}
  function test(id,group,fn){try{const ok=fn()===true;add(id,group,ok?'PASS':'FAIL',ok?'Đạt điều kiện kiểm tra.':'Không đạt điều kiện kiểm tra.');}catch(_){add(id,group,'FAIL','Có lỗi khi kiểm tra; không xuất thông tin nội bộ.');}}
  function blocked(id,group,message){add(id,group,'BLOCKED',message);}
  function expectError(fn,code){try{fn();return false;}catch(e){return String(e.message)===code;}}
  const props=PropertiesService.getScriptProperties();
  const configKeys=['NQ52_ROOT_FOLDER_ID','NQ52_PERSONNEL_SOURCE_ID','NQ52_SHEET_ID'];
  configKeys.forEach((key,i)=>test('CFG'+(i+1),'Cấu hình',()=>!!String(props.getProperty(key)||'').trim()));
  test('CORE01','Mã nguồn',()=>typeof nqBook_==='function'&&typeof nq52ProjectRoot_==='function'&&typeof nq52DatabaseStatus_==='function');
  test('CORE02','Mã nguồn',()=>typeof doGet==='function'&&typeof doPost==='function'&&typeof nqAuth_==='function'&&typeof nqChangePassword_==='function');
  test('CORE03','Mã nguồn',()=>typeof nq52ReadPersonnel_==='function'&&typeof nq52AccountPlan_==='function'&&typeof nq52RolePlan_==='function');
  test('CORE04','Mã nguồn',()=>typeof nqAssign_==='function'&&typeof nqTaskResult_==='function'&&typeof nqSaveMonthlyDraft_==='function');
  const symbols={
    nqAssessmentDraft_:typeof nqAssessmentDraft_,
    nqQD32ReferenceBand_:typeof nqQD32ReferenceBand_,
    nqLeadershipDraft_:typeof nqLeadershipDraft_,
    nqPilotReview_:typeof nqPilotReview_,
    nqMayShowEvidenceBrief_:typeof nqMayShowEvidenceBrief_,
    nqPeriodBalance:typeof nqPeriodBalance,
    NQ52_QD32_DRAFT_VERSION:typeof NQ52_QD32_DRAFT_VERSION,
    NQ52_QD32_A_MAX:typeof NQ52_QD32_A_MAX,
    NQ52_LEADERSHIP_VERSION:typeof NQ52_LEADERSHIP_VERSION
  };
  const missing04=Object.entries(symbols).filter(([k,v])=>v!==(k==='NQ52_QD32_A_MAX'?'object':k.startsWith('NQ52_')?'string':'function')).map(([k])=>k);
  add('CORE05','Mã nguồn',missing04.length?'FAIL':'PASS',missing04.length?'Thiếu hoặc sai kiểu khai báo file 04: '+missing04.join(', '):'Đủ các hàm và hằng số kiểm tra của file 04.');
  test('CORE06','Mã nguồn',()=>typeof nqEvidenceBrief==='function'&&typeof nqEpsVerifiedIndicators==='function'&&typeof nqEpsVerifiedIndicatorsSelfTest==='function');
  let book=null,root=null,source=null,accountPlan=null,rolePlan=null;
  test('DB01','Cơ sở dữ liệu',()=>{root=nq52ProjectRoot_(props);return !!root;});
  test('DB02','Cơ sở dữ liệu',()=>{book=nqBook_();nq52CheckDatabaseName_(book);const file=DriveApp.getFileById(book.getId());nq52Restricted_(file,'DATABASE');return true;});
  if(book&&root)test('DB03','Cơ sở dữ liệu',()=>{const folders=root.getFoldersByName('01_CO_SO_DU_LIEU');if(!folders.hasNext())return false;const folder=folders.next();if(folders.hasNext())return false;nq52Restricted_(folder,'01_CO_SO_DU_LIEU');return nq52HasParent_(DriveApp.getFileById(book.getId()),folder.getId());});
  else blocked('DB03','Cơ sở dữ liệu','Chưa xác định được thư mục hoặc bảng tính.');
  if(book){
    Object.keys(NQ.TABLES).forEach((name,i)=>test('SCHEMA'+(i+1),'Cấu trúc bảng',()=>{const sh=epsDbSheet_(book,name);if(!sh||sh.getLastRow()<1)return false;nqCheckHeader_(sh,name);return true;}));
    test('DB04','Cơ sở dữ liệu',()=>{const sh=epsDbSheet_(book,'NQ52_CONFIG');if(!sh||sh.getLastRow()<1)return false;nq52CheckConfig_(book);return true;});
    test('DB05','Cơ sở dữ liệu',()=>book.getSpreadsheetTimeZone()===NQ.TZ);
  }else blocked('DB04','Cơ sở dữ liệu','Không thể kiểm tra schema khi chưa mở được bảng tính.');
  test('NS01','Nhân sự',()=>{source=nq52ReadPersonnel_();return source.people.length>0&&!source.issues.some(x=>x.blocking);});
  test('NS02','Nhân sự',()=>{const dir=nq52AccountDirectory_();return dir.length>0;});
  test('NS03','Nhân sự',()=>{accountPlan=nq52AccountPlan_();return accountPlan.pending.length===0;});
  test('NS04','Phân quyền',()=>{rolePlan=nq52RolePlan_();return rolePlan.entries.length>0&&rolePlan.issues.length===0;});
  let permissionDiagnostic=null;
  if(rolePlan){
    const entries=rolePlan.entries;
    const missing={},extra={},review={};
    const bump=(obj,k)=>obj[k]=(obj[k]||0)+1;
    let missingAccounts=0,extraAccounts=0,reviewAccounts=0;
    entries.forEach(e=>{
      const m=e.proposedRoles.filter(x=>!e.currentRoles.includes(x)),a=e.currentRoles.filter(x=>!e.proposedRoles.includes(x));
      if(m.length)missingAccounts++;
      if(a.length)extraAccounts++;
      if(e.review.length)reviewAccounts++;
      m.forEach(x=>bump(missing,x));a.forEach(x=>bump(extra,x));e.review.forEach(x=>bump(review,x));
    });
    permissionDiagnostic={matched:entries.length,active:entries.filter(e=>e.active).length,missingAccounts,extraAccounts,reviewAccounts,missingRoleCounts:missing,extraRoleCounts:extra,reviewCodeCounts:review};
    // Preserve original strict PASS criterion; unresolved permissions require human review.
    add('NS05','Phân quyền',missingAccounts||extraAccounts||reviewAccounts?'FAIL':'PASS','Thiếu quyền: '+missingAccounts+'; quyền ngoài đề xuất: '+extraAccounts+'; cần xem xét: '+reviewAccounts+'. Không tự động cấp hoặc thu hồi quyền.');
  }else blocked('NS05','Phân quyền','Chưa đối chiếu được quyền hiện hành với đề xuất.');
  const gv={id:'TEST-GV',group:'GV',unit:'Tổ A',roles:'',active:true},tt={id:'TEST-TT',group:'GV',unit:'Tổ A',roles:'TTCM',active:true},other={...gv,id:'TEST-OTHER',unit:'Tổ B'},bgh={id:'TEST-BGH',group:'CBQL',unit:'Ban Giám hiệu',roles:'BGH',active:true};
  test('ROLE01','Logic phân quyền',()=>nqCanManageTarget_(tt,gv)===true);
  test('ROLE02','Logic phân quyền',()=>nqCanManageTarget_(tt,other)===false);
  test('ROLE03','Logic phân quyền',()=>nqCanManageTarget_(tt,tt)===false);
  test('ROLE04','Logic phân quyền',()=>nqCanManageTarget_(bgh,gv)===true);
  test('ROLE05','Logic phân quyền',()=>nqCanManageTarget_(tt,bgh)===false);
  test('ROLE06','Logic phân quyền',()=>nqCanManageTarget_(gv,other)===false);
  test('TASK01','Logic nghiệp vụ',()=>nqDate_('2026-12-09','2026-12')==='2026-12-09');
  test('TASK02','Logic nghiệp vụ',()=>expectError(()=>nqDate_('2026-02-30','2026-02'),'INVALID_DATE'));
  test('TASK03','Logic nghiệp vụ',()=>expectError(()=>nqDate_('2026-12-09','2026-11'),'INVALID_DATE'));
  test('TASK04','Logic nghiệp vụ',()=>nqMonth_('2026-12')==='2026-12'&&expectError(()=>nqMonth_('2026-13'),'INVALID_MONTH'));
  test('TASK05','Logic nghiệp vụ',()=>expectError(()=>nqClass_('UNKNOWN',true),'INVALID_CLASS'));
  test('DG01','Đánh giá dự thảo',()=>{const items=Object.entries(NQ52_QD32_A_MAX).map(([id,score])=>({id,score,reason:''}));const a=nqAssessmentDraft_(gv,{version:NQ52_QD32_DRAFT_VERSION,items});return a.complete&&a.selfA===30&&a.official===false;});
  test('DG02','Đánh giá dự thảo',()=>{const items=Object.keys(NQ52_QD32_A_MAX).map(id=>({id,score:null}));const a=nqAssessmentDraft_(gv,{version:NQ52_QD32_DRAFT_VERSION,items});return !a.complete&&a.selfA===null;});
  test('DG03','Đánh giá dự thảo',()=>expectError(()=>nqAssessmentDraft_(bgh,{}),'FORBIDDEN'));
  test('DG04','Đánh giá dự thảo',()=>nqQD32ReferenceBand_('quality',95).official===false&&nqQD32ReferenceBand_('quantity',100).referencePoints===20);
  test('DG05','Đánh giá dự thảo',()=>expectError(()=>nqQD32ReferenceBand_('quality',101),'INVALID_INPUT'));
  test('DG06','Đánh giá dự thảo',()=>nqMayShowEvidenceBrief_(false,true,false,true,'REQUESTED')===true&&nqMayShowEvidenceBrief_(false,true,false,false,'REQUESTED')===false&&nqMayShowEvidenceBrief_(false,false,false,true,'REQUESTED')===false);
  test('BAL01','Cân đối tham chiếu',()=>{const a=nqPeriodBalance([{month:'2026-01',group:'GV',unit:'A',policyVersion:'TEST',status:'CONFIRMED',eligible:10,excellent:1,referenceCapacity:2}],'2026-01','2026-01');return a.length===1&&a[0].reference===2&&a[0].balance===1&&a[0].official===false;});
  test('BAL02','Cân đối tham chiếu',()=>{const a=nqPeriodBalance([{month:'2026-02',group:'GV',unit:'A',policyVersion:'TEST',status:'CONFIRMED',eligible:10,excellent:1,referenceCapacity:2}],'2026-01','2026-02');return a[0].balance===null;});
  test('AI01','Kiểm tra minh chứng',()=>{const x=nqEvidenceBrief([{}]);return x.needsReview===1&&x.rows[0].flags.includes('MISSING_EVIDENCE')&&x.official===false;});
  test('AI02','Kiểm tra minh chứng',()=>{const x=nqEvidenceBrief([{sourceId:'TEST',evidenceNote:'Giả lập',taskStatus:'Hoàn thành',result:'Giả lập',deadline:'2026-12-01',completedDate:'2026-12-02',completionRate:100,selfQuality:'Vượt mức chất lượng'}]);return x.rows[0].timing==='CLAIMED_LATE'&&x.rows[0].flags.includes('EXCEEDS_REQUIRES_MANAGER_CONFIRMATION')&&x.rows[0].evidenceStatus==='DECLARED_UNVERIFIED';});
  try{const rows=nqEpsVerifiedIndicatorsSelfTest();if(!Array.isArray(rows)||rows.length!==18)add('IND00','Chỉ số tham chiếu','FAIL','Không nhận đủ 18 kết quả kiểm thử.');else rows.forEach((x,i)=>add('IND'+String(i+1).padStart(2,'0'),'Chỉ số tham chiếu',x.pass===true?'PASS':'FAIL',String(x.name)));}catch(_){add('IND00','Chỉ số tham chiếu','FAIL','Không chạy được bộ kiểm thử chỉ số.');}
  test('API01','Router',()=>{const x=JSON.parse(doGet().getContent());return x.ok===true&&x.data.service==='HVA-NQ52'&&x.data.assessmentDraftVersion===NQ52_QD32_DRAFT_VERSION&&x.data.monthlyDraftVersion===NQ52_MONTHLY_DRAFT_VERSION&&x.data.leadershipVersion===NQ52_LEADERSHIP_VERSION;});
  test('API02','Router',()=>{const x=JSON.parse(doPost({postData:{contents:'{INVALID'}}).getContent());return x.ok===false&&x.code==='INVALID_REQUEST';});
  // No doPost calls with valid input, no auth/hash operations against live accounts.
  blocked('AUTH01','Nghiệm thu','Đăng nhập EPS độc lập đã có; cần nghiệm thu đầy đủ đổi mật khẩu, từ chối mật khẩu cũ và bảo mật vận hành.');
  blocked('AUTH02','Nghiệm thu','Chưa kiểm thử tài khoản và phiên thật, thu hồi phiên, quyền từng vai trò trên trình duyệt.');
  blocked('UI01','Nghiệm thu','Chưa kiểm thử trang chủ và toàn bộ thao tác trên giao diện.');
  blocked('FLOW01','Nghiệm thu','Chưa chạy luồng ghi dữ liệu giao nhiệm vụ, báo cáo, họp, nhập lịch sử trên cơ sở dữ liệu thử.');
  blocked('FLOW02','Nghiệm thu','Chưa nghiệm thu quyết định, công bố kết quả chính thức và quy chế đánh giá đã duyệt.');
  blocked('AI03','Nghiệm thu','Chưa kết nối mô hình AI thực tế; các ca trên chỉ kiểm tra logic.');
  blocked('DEP01','Nghiệm thu','Chưa xác nhận phiên bản Web App đã triển khai và kiểm thử từ website.');
  const totals={PASS:0,FAIL:0,BLOCKED:0};checks.forEach(x=>totals[x.status]++);
  const summary={system:'HVA - EPS',testVersion:'EPS-FULL-READONLY-3',mode:'READ_ONLY_AND_SYNTHETIC',status:totals.FAIL?'FAIL':totals.BLOCKED?'BLOCKED':'PASS',productionReady:false,elapsedMs:Date.now()-started,totals};
  // Only aggregate statistics and generic status, never records, IDs or properties.
  const stats={personnelSourceCount:source?source.people.length:null,pendingAccounts:accountPlan?accountPlan.pending.length:null,rolePlanIssueCount:rolePlan?rolePlan.issues.length:null};
  console.log(JSON.stringify(summary));console.log(JSON.stringify(stats));console.log(JSON.stringify({missing04,permissionDiagnostic}));checks.forEach(x=>console.log(x.id+' | '+x.status+' | '+x.group+' | '+x.message));
  return {summary,stats,checks,missing04,permissionDiagnostic};
}
