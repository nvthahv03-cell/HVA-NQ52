/** HVA–EPS | Bộ mã gom nhóm từ 9305cd3d9fa1b10bde00ea0937587073782c861c.
 * Cập nhật tương thích tên bảng nhân sự EPS; mã blob từng nguồn ghi ở đầu mô-đun.
 * Chỉ dùng thay thế bộ 13 file gốc, không nạp đồng thời. Giữ nguyên nghiệp vụ và chế độ xác thực hiện có.
  * Tên nhận diện: HVA - EPS. Giữ định danh NQ52 nội bộ để tương thích dữ liệu, API và Script Properties hiện có.
 * Chưa tích hợp xác thực chung EDOS; không dùng để mở vận hành chính thức.
*/

// ===== BEGIN SOURCE: 04_NHAN_SU.gs | 0a4ace9c3e91594c8ffb9114a71f6390f2e6d005 =====
/**
 * HVA - EPS | 04_NHAN_SU.gs | Personnel directory 0.5
 * Ke thua quy tac danh muc to, unitKey, chong trung cua HVA_Personnel.js.
 * Doc ban sao NHAN_SU cua NQ52; KHONG goi API/session EDOS.
 * Chi chay ham quan tri trong Apps Script; khong mo qua Router.
 * Khong doc mat khau, CCCD, ngay sinh, dien thoai, chi bo.
 */
const NQ52_PERSONNEL_UNITS = [
  ['MATH_IT','Toán - Tin','Toán - Tin'],
  ['LITERATURE','Ngữ văn','Ngữ văn'],
  ['ENGLISH','Tiếng Anh','Ngoại Ngữ'],
  ['HISTORY_GEO','Lịch sử - Địa lí - GDKT&PL','Sử - Địa - GD KT&PL'],
  ['PHYSICS_TECH','Vật lí - Công nghệ','Vật lí - Công nghệ'],
  ['CHEMISTRY','Hóa học','Hóa học'],
  ['BIO_PE_DEF','Sinh - GDTC - QPAN','Sinh - GDTC - QPAN'],
  ['OFFICE','Văn phòng','Văn phòng']
];
const NQ52_DIRECTORY_HEADERS = [
  'id','username','name','group','unitKey','unit','sourceUnit','position',
  'sourceRole','employmentStatus','contract','subject','homeroom',
  'liaison','extendedLiaison','sourceRow','syncedAt','sourceState',
  'teachingAssignment','hsgAssignment','extraAssignment','decisionPosition','assignmentBasis','assignmentNote','digitalTeam','industryDataTeam'
];

function nq52PersonnelNorm_(v) {
  return String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/đ/gi,'d').toLowerCase().replace(/\s*\/\s*/g,'/')
    .replace(/\s+/g,' ').trim();
}
function nq52PersonnelUnitKey_(v) {
  const n=nq52PersonnelNorm_(v).replace(/[^a-z0-9]+/g,' ').replace(/\s+/g,' ').trim();
  if(n==='ngoai ngu'||n==='tieng anh')return 'ENGLISH';
  if(n.includes('su')&&n.includes('dia')&&(n.includes('kt')||n.includes('giao duc kinh te')))return 'HISTORY_GEO';
  if(n==='toan tin')return 'MATH_IT';
  if(n==='ngu van')return 'LITERATURE';
  if(n==='vat li cong nghe'||n==='vat ly cong nghe')return 'PHYSICS_TECH';
  if(n==='hoa hoc')return 'CHEMISTRY';
  if(n.includes('sinh')&&n.includes('gdtc')&&(n.includes('qpan')||n.includes('qp an')))return 'BIO_PE_DEF';
  if(n==='van phong')return 'OFFICE';
  if(['bgh','ban giam hieu','lanh dao','can bo quan ly'].includes(n))return 'BGH';
  return '';
}
// Cot J: vi tri viec lam. Cot Q chi la vai tro phan mem nguon.
function nq52PersonnelGroup_(position) {
  const classify=function(v){
    v=nq52PersonnelNorm_(v);
    if(['ht','pht','cbql','bgh','hieu truong','pho hieu truong','can bo quan ly'].includes(v))return 'CBQL';
    if(['gv','giao vien','ttcm','tpcm','to truong chuyen mon','to pho chuyen mon'].includes(v))return 'GV';
    // TTVP thuoc nhom nghiep vu NV; tham quyen va mau danh gia xac dinh rieng.
    if(['nv','nhan vien','ttvp','to truong van phong'].includes(v))return 'NV';
    return 'UNKNOWN';
  };
  return classify(position);
}
function nq52ReadPersonnel_() {
  const props=PropertiesService.getScriptProperties();
  const sourceId=String(props.getProperty('NQ52_PERSONNEL_SOURCE_ID')||'').trim();
  if(!sourceId)throw new Error('Chua cau hinh NQ52_PERSONNEL_SOURCE_ID.');
  if(sourceId===props.getProperty('NQ52_SHEET_ID'))throw new Error('Nguon nhan su phai la bang tinh rieng.');
  const root=nq52ProjectRoot_(props);
  const file=DriveApp.getFileById(sourceId);
  nq52Restricted_(file,'NGUON_NHAN_SU');
  if(!nq52WithinProject_(file,root))throw new Error('NGUON_NHAN_SU_KHONG_NAM_TRONG_THU_MUC_NQ52');
  const source=SpreadsheetApp.openById(sourceId);
  if(!['Du_lieu_NhanSu_HVA_EPS','Du_lieu_NhanSu_HVA_NQ52'].includes(source.getName()))throw new Error('Kiem tra ten bang tinh nguon EPS; khong dung ban goc EDOS.');
  const sh=source.getSheetByName('NHAN_SU');
  if(!sh||sh.getLastRow()<6||sh.getLastColumn()<1)throw new Error('Khong tim thay cau truc NHAN_SU.');
  const headers=sh.getRange(6,1,1,sh.getLastColumn()).getDisplayValues()[0].map(nq52PersonnelNorm_);
  const required={name:'ho ten',username:'ten dang nhap',unit:'to/bo phan',position:'vi tri viec lam',role:'vai tro',status:'trang thai',contract:'hinh thuc hop dong'};
  const optional={subject:'mon day',homeroom:'gvcn',liaison:'lien tich',extendedLiaison:'lien tich mo rong',teachingAssignment:'day lop theo qd 191',hsgAssignment:'bd hsg theo qd 191',extraAssignment:'kiem nhiem theo qd 191',decisionPosition:'chuc vu theo qd 191',assignmentBasis:'can cu nhiem vu',assignmentNote:'ghi chu dieu chinh',digitalTeam:'to cong tac cds',industryDataTeam:'to phu trach csdl nganh'};
  const count=sh.getLastRow()-6, cols={}, issues=[];
  function readFields(fields,must){
    Object.keys(fields).forEach(function(k){
      const matches=[];headers.forEach(function(h,i){if(h===fields[k])matches.push(i+1);});
      if(matches.length!==1){
        if(must||matches.length>1)throw new Error('Cot khong xac dinh duy nhat: '+fields[k]);
        issues.push({code:'OPTIONAL_COLUMN_MISSING',field:k});return;
      }
      cols[k]=count?sh.getRange(7,matches[0],count,1).getDisplayValues():[];
    });
  }
  readFields(required,true);readFields(optional,false);
  const people=[], seen=new Map();
  for(let i=0;i<count;i++){
    const row={};Object.keys(cols).forEach(k=>row[k]=String(cols[k][i][0]||'').trim());
    if(!row.name&&!row.username)continue;
    const sourceRow=i+7,username=String(row.username||'').toLowerCase();
    const group=nq52PersonnelGroup_(row.position);
    const unitKey=nq52PersonnelUnitKey_(row.unit)||(group==='CBQL'&&!row.unit?'BGH':'');
    const unitEntry=NQ52_PERSONNEL_UNITS.find(x=>x[0]===unitKey);
    const unit=unitEntry?unitEntry[1]:unitKey==='BGH'?'Ban Giám hiệu':row.unit;
    if(!row.name||!username)issues.push({row:sourceRow,code:'MISSING_IDENTITY',blocking:true});
    if(username&&seen.has(username))issues.push({row:sourceRow,otherRow:seen.get(username),code:'DUPLICATE_USERNAME',blocking:true});
    else if(username)seen.set(username,sourceRow);
    if(group==='UNKNOWN')issues.push({row:sourceRow,code:'GROUP_REVIEW_REQUIRED'});
    if(!unitKey)issues.push({row:sourceRow,code:'UNIT_REVIEW_REQUIRED'});
    const employment=nq52EmploymentCode_(row.status);
    if(employment==='OTHER_REVIEW')issues.push({row:sourceRow,code:'EMPLOYMENT_STATUS_REVIEW'});
    if(!row.contract)issues.push({row:sourceRow,code:'CONTRACT_REVIEW_REQUIRED'});
    people.push({username,name:row.name,group,unitKey,unit,sourceUnit:row.unit,position:row.position,
      sourceRole:row.role,employmentStatus:row.status,contract:row.contract,subject:row.subject||'',
      homeroom:row.homeroom||'',liaison:row.liaison||'',extendedLiaison:row.extendedLiaison||'',sourceRow,
      teachingAssignment:row.teachingAssignment||'',hsgAssignment:row.hsgAssignment||'',extraAssignment:row.extraAssignment||'',decisionPosition:row.decisionPosition||'',assignmentBasis:row.assignmentBasis||'',assignmentNote:row.assignmentNote||'',digitalTeam:row.digitalTeam||'',industryDataTeam:row.industryDataTeam||''});
  }
  return {people,issues};
}
function nq52EmploymentCode_(v){
  const n=nq52PersonnelNorm_(v);
  if(n==='dang lam viec')return 'WORKING';
  if(n==='nghi khong huong luong')return 'UNPAID_LEAVE';
  return 'OTHER_REVIEW';
}
function nq52PersonnelStats_(source) {
  const groups={CBQL:0,GV:0,NV:0,UNKNOWN:0},workingGroups={CBQL:0,GV:0,NV:0,UNKNOWN:0};
  const roleCounts={TTCM:0,TPCM:0,TTVP:0},positionCounts={TTCM:0,TPCM:0,TTVP:0};
  const employmentCounts={WORKING:0,UNPAID_LEAVE:0,OTHER_REVIEW:0}, monthlyEligibilityReview=[];
  const byUnit=NQ52_PERSONNEL_UNITS.map(x=>({unitKey:x[0],unit:x[1],count:0,working:0}));
  const otherGroups={BGH:0,HoiDong:0,GVCN:0,LienTich:0,LienTichMoRong:0};
  source.people.forEach(p=>{
    groups[p.group]++;
    const status=nq52EmploymentCode_(p.employmentStatus),active=status==='WORKING';
    employmentCounts[status]++;
    if(!active)monthlyEligibilityReview.push({row:p.sourceRow,status,code:'MONTHLY_ELIGIBILITY_REVIEW_REQUIRED'});
    const pos=nq52PersonnelNorm_(p.position);
    if(pos==='ttcm'||pos==='to truong chuyen mon')positionCounts.TTCM++;
    if(pos==='tpcm'||pos==='to pho chuyen mon')positionCounts.TPCM++;
    if(pos==='ttvp'||pos==='to truong van phong')positionCounts.TTVP++;
    const r=nq52PersonnelNorm_(p.sourceRole);
    if(r==='ttcm'||r==='to truong chuyen mon')roleCounts.TTCM++;
    if(r==='tpcm'||r==='to pho chuyen mon')roleCounts.TPCM++;
    if(r==='ttvp'||r==='to truong van phong')roleCounts.TTVP++;
    const u=byUnit.find(x=>x.unitKey===p.unitKey);
    if(u){u.count++;if(active)u.working++;}
    if(!active)return;
    workingGroups[p.group]++;
    if(p.group==='CBQL')otherGroups.BGH++;
    if(p.group==='CBQL'||(u&&p.group!=='UNKNOWN'))otherGroups.HoiDong++;
    if(nq52PersonnelMembership_(p.homeroom))otherGroups.GVCN++;
    if(nq52PersonnelMembership_(p.liaison))otherGroups.LienTich++;
    if(nq52PersonnelMembership_(p.extendedLiaison))otherGroups.LienTichMoRong++;
  });
  return {total:source.people.length,groups,workingGroups,sourceRoleCounts:roleCounts,byUnit,
    workgroupCandidates:otherGroups,positionCounts,employmentCounts,monthlyEligibilityReview,issues:source.issues,productionReady:false};
}
function nq52PersonnelMembership_(v){
  const n=nq52PersonnelNorm_(v);
  return !!n&&!['0','khong','false','-','—','n/a'].includes(n);
}
/** Buoc 1: chi doc, thong ke; khong tao tai khoan hay ghi du lieu. */
function previewNQ52Personnel(){
  const result=Object.assign({ok:true,stage:'PREVIEW_ONLY',writes:0,accountsCreated:0},
    nq52PersonnelStats_(nq52ReadPersonnel_()));
  console.log(JSON.stringify(result,null,2));return result;
}
/** Buoc 2: sau khi duyet preview, dong bo danh muc vao DATABASE rieng. */
function syncNQ52Personnel(){
  return nqLock_(function(){
    const source=nq52ReadPersonnel_(), stats=nq52PersonnelStats_(source);
    if(!source.people.length||source.issues.some(x=>x.blocking))throw new Error('DUNG DONG BO: nguon rong hoac trung/thieu dinh danh. Chay previewNQ52Personnel.');
    const book=nqBook_();
    nq52CheckDatabaseName_(book);
    const root=nq52ProjectRoot_(PropertiesService.getScriptProperties());
    const folders=root.getFoldersByName('01_CO_SO_DU_LIEU');
    if(!folders.hasNext())throw new Error('CHUA_KHOI_TAO_DATABASE');
    const folder=folders.next();
    if(folders.hasNext())throw new Error('TRUNG_THU_MUC_DATABASE');
    nq52Restricted_(folder,'01_CO_SO_DU_LIEU');
    const dbFile=DriveApp.getFileById(book.getId());
    nq52Restricted_(dbFile,'DATABASE');
    if(!nq52HasParent_(dbFile,folder.getId()))throw new Error('DATABASE_KHONG_NAM_TRONG_THU_MUC_NQ52');
    let sh=epsDbSheet_(book,'NQ52_PERSONNEL');
    if(!sh)sh=book.insertSheet('EPS_PERSONNEL');
    const h=NQ52_DIRECTORY_HEADERS, n=h.length;
    if(sh.getMaxColumns()<n)sh.insertColumnsAfter(sh.getMaxColumns(),n-sh.getMaxColumns());
    if(!sh.getLastRow()){
      sh.getRange(1,1,1,n).setValues([h]).setBackground('#103E62').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
      sh.setFrozenRows(1);
    }
    const actual=sh.getRange(1,1,1,n).getDisplayValues()[0];
    const legacy=h.indexOf('teachingAssignment');
    if(h.some((k,i)=>actual[i]!==k&&(i<legacy||actual[i]!=='')))throw new Error('SCHEMA_MISMATCH: NQ52_PERSONNEL');
    if(actual.slice(legacy).some((v,i)=>v!==h[legacy+i])){
      if(actual.slice(legacy).some(Boolean))throw new Error('SCHEMA_MISMATCH: PARTIAL PERSONNEL EXTENSION');
      if(sh.getLastRow()>1&&sh.getRange(2,legacy+1,sh.getLastRow()-1,n-legacy).getDisplayValues().some(row=>row.some(Boolean)))throw new Error('SCHEMA_MISMATCH: PERSONNEL EXTENSION HAS DATA');
      sh.getRange(1,legacy+1,1,n-legacy).setValues([h.slice(legacy)]).setBackground('#103E62').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
    }
    const last=sh.getLastRow(), rows=last>1?sh.getRange(2,1,last-1,n).getDisplayValues():[];
    const existing=new Map(), ids=new Set(), sourceKeys=new Set(source.people.map(p=>p.username));
    rows.forEach((r,i)=>{
      if(!r.some(Boolean))return;
      const key=String(r[1]).trim().toLowerCase();
      if(!r[0]||!key||existing.has(key)||ids.has(r[0]))throw new Error('Dinh danh danh muc khong hop le tai dong '+(i+2));
      existing.set(key,{id:r[0],row:i+2,name:r[2]});ids.add(r[0]);
    });
    // Ten khac voi username cu co the la tai khoan duoc tai su dung. Dung de xac minh.
    source.people.forEach(p=>{
      const e=existing.get(p.username);
      if(e&&nq52PersonnelNorm_(e.name)!==nq52PersonnelNorm_(p.name))throw new Error('Can xac minh thay doi ten/username tai dong nguon '+p.sourceRow);
    });
    let next=last+1, inserted=0, updated=0, missing=0;
    const at=nqNow_();
    source.people.forEach(p=>{
      const e=existing.get(p.username);
      const record=Object.assign({},p,{id:e?e.id:nqId_(),syncedAt:at,sourceState:'PRESENT'});
      const values=h.map(k=>nqCell_(record[k]));
      sh.getRange(e?e.row:next++,1,1,n).setNumberFormat('@').setValues([values]);
      if(e)updated++;else inserted++;
    });
    existing.forEach((e,key)=>{
      if(!sourceKeys.has(key)){
        sh.getRange(e.row,h.indexOf('sourceState')+1).setValue('MISSING_REVIEW');missing++;
      }
    });
    const result=Object.assign({ok:true,stage:'DIRECTORY_SYNCED',inserted,updated,missingFromSource:missing,
      accountsCreated:0,permissionsGranted:0},stats);
    nqAudit_('ADMIN_EDITOR','PERSONNEL_DIRECTORY_SYNC','NQ52_PERSONNEL',{inserted,updated,missing});
    console.log(JSON.stringify(result,null,2));return result;
  });
}

// ===== END SOURCE: 04_NHAN_SU.gs =====


// ===== BEGIN SOURCE: 05_TAI_KHOAN.gs | 43582e0b044506e04dd35e336d4113a880d8531d =====
/**
 * HVA - EPS | 05_TAI_KHOAN.gs
 * Admin editor only. Never register these functions in doPost.
 * Stage 1: prepare roster from directory, no credentials or permissions.
 * Stage 2: explicitly provision one ordinary pilot with local credentials. No Firebase.
 */
function nq52AccountDirectory_(){
  const book=nqBook_();
  nq52CheckDatabaseName_(book);
  const root=nq52ProjectRoot_(PropertiesService.getScriptProperties());
  const folders=root.getFoldersByName('01_CO_SO_DU_LIEU');
  if(!folders.hasNext())throw new Error('DATABASE_FOLDER_MISSING');
  const folder=folders.next();
  if(folders.hasNext())throw new Error('DATABASE_FOLDER_DUPLICATE');
  nq52Restricted_(folder,'01_CO_SO_DU_LIEU');
  const file=DriveApp.getFileById(book.getId());
  nq52Restricted_(file,'DATABASE');
  if(!nq52HasParent_(file,folder.getId()))throw new Error('DATABASE_OUTSIDE_PROJECT');
  const sh=epsDbSheet_(book,'NQ52_PERSONNEL'),last=sh?sh.getLastRow():0;
  if(last<2)throw new Error('PERSONNEL_SYNC_REQUIRED');
  const h=NQ52_DIRECTORY_HEADERS,legacy=h.indexOf('teachingAssignment'),width=Math.min(sh.getMaxColumns(),h.length),rows=sh.getRange(1,1,last,width).getDisplayValues();
  if(h.slice(0,legacy).some((k,i)=>rows[0][i]!==k)||h.slice(legacy).some((k,i)=>rows[0][legacy+i]&&rows[0][legacy+i]!==k))throw new Error('PERSONNEL_SCHEMA_MISMATCH');
  const extended=h.every((k,i)=>rows[0][i]===k);
  if(!extended&&rows[0].slice(legacy).some(Boolean))throw new Error('PERSONNEL_SCHEMA_MISMATCH');
  const people=rows.slice(1).filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(h.map((k,i)=>[k,i<legacy||extended?(r[i]||''):''])));
  const ids=new Set(),names=new Set();
  people.forEach(p=>{
    const id=String(p.id).trim(),username=String(p.username).trim().toLowerCase();
    if(!id||!username||ids.has(id)||names.has(username))throw new Error('PERSONNEL_DUPLICATE_OR_MISSING_ID');
    ids.add(id);names.add(username);
  });
  return people;
}
function nq52AccountEligible_(p){
  return p.sourceState==='PRESENT'&&nq52EmploymentCode_(p.employmentStatus)==='WORKING'&&
    ['CBQL','GV','NV'].includes(p.group)&&!!p.name&&!!p.unitKey&&!!p.unit;
}
function nq52AccountPlan_(){
  const people=nq52AccountDirectory_(),users=nqRows_('NQ52_USERS');
  const byId=new Map(),byName=new Map();
  users.forEach(u=>{
    const id=String(u.id),name=String(u.username).trim().toLowerCase();
    if(!id||!name||byId.has(id)||byName.has(name))throw new Error('USERS_DUPLICATE_OR_MISSING_ID');
    byId.set(id,u);byName.set(name,u);
  });
  const pending=[], skipped=[];
  let existing=0;
  people.forEach(p=>{
    const id=String(p.id),name=String(p.username).trim().toLowerCase();
    const u=byId.get(id), v=byName.get(name);
    if((u&&String(u.username).trim().toLowerCase()!==name)||(v&&String(v.id)!==id))
      throw new Error('ACCOUNT_IDENTITY_CONFLICT_SOURCE_ROW_'+p.sourceRow);
    if(!nq52AccountEligible_(p)){skipped.push({sourceRow:p.sourceRow,status:p.employmentStatus});return;}
    if(u){existing++;return;}
    pending.push({id,username:name,email:'',firebaseUid:'',name:p.name,unit:p.unit,
      group:p.group,roles:'',active:false,mustChange:true});
  });
  return {pending,existing,skipped,total:people.length};
}
function previewNQ52Accounts(){
  const plan=nq52AccountPlan_();
  const result={ok:true,stage:'ACCOUNT_PREVIEW',directoryTotal:plan.total,toPrepare:plan.pending.length,
    existing:plan.existing,skipped:plan.skipped,groupCounts:{CBQL:0,GV:0,NV:0},
    accountsActivated:0,permissionsGranted:0};
  plan.pending.forEach(u=>result.groupCounts[u.group]++);
  console.log(JSON.stringify(result,null,2));return result;
}
function createNQ52Accounts(){
  return nqLock_(function(){
    const plan=nq52AccountPlan_(),sh=nqSheet_('NQ52_USERS'),keys=NQ.TABLES.NQ52_USERS;
    if(plan.pending.length){
      const range=sh.getRange(sh.getLastRow()+1,1,plan.pending.length,keys.length);
      range.setNumberFormats(plan.pending.map(u=>keys.map(k=>typeof u[k]==='string'?'@':'General')));
      range.setValues(plan.pending.map(u=>keys.map(k=>nqCell_(u[k]))));
    }
    nqAudit_('ADMIN_EDITOR','ACCOUNT_ROSTER_PREPARED','NQ52_USERS',{inserted:plan.pending.length,existing:plan.existing});
    const result={ok:true,stage:'ACCOUNT_ROSTER_PREPARED',inserted:plan.pending.length,existing:plan.existing,
      skipped:plan.skipped,accountsActivated:0,permissionsGranted:0,passwordsStored:0,productionReady:false};
    console.log(JSON.stringify(result,null,2));return result;
  });
}
/** Editor only: set NQ52_PILOT_USERNAME and NQ52_PILOT_PASSWORD privately, then run.
 * Consumes password property; no password or hash in log. One active pilot only.
 */
function provisionNQ52PilotAccount(){
  return nqLock_(function(){
    const props=PropertiesService.getScriptProperties();
    const username=String(props.getProperty('NQ52_PILOT_USERNAME')||'').trim().toLowerCase();
    const password=props.getProperty('NQ52_PILOT_PASSWORD')||'';
    if(!username||!nqPwdPolicy_(password))throw new Error('PILOT_USERNAME_AND_STRONG_PASSWORD_REQUIRED');
    const people=nq52AccountDirectory_(),p=people.find(x=>String(x.username).trim().toLowerCase()===username);
    if(!p||!nq52AccountEligible_(p))throw new Error('PILOT_NOT_ELIGIBLE');
    const users=nqRows_('NQ52_USERS'),matches=users.filter(u=>String(u.username).trim().toLowerCase()===username);
    if(matches.length!==1||String(matches[0].id)!==String(p.id))throw new Error('PILOT_ACCOUNT_NOT_PREPARED');
    const u=matches[0];
    if(nqRoles_(u).length)throw new Error('PILOT_MUST_HAVE_NO_PRIVILEGED_ROLES');
    if(users.some(nqActive_)||u.firebaseUid)throw new Error('EXISTING_ACTIVE_ACCOUNT_REVIEW');
    const book=nqBook_();let sh=epsDbSheet_(book,'NQ52_CREDENTIALS');
    if(!sh){sh=book.insertSheet('EPS_CREDENTIALS');sh.getRange(1,1,1,NQ.TABLES.NQ52_CREDENTIALS.length).setValues([NQ.TABLES.NQ52_CREDENTIALS]);sh.setFrozenRows(1);}
    nqCheckHeader_(sh,'NQ52_CREDENTIALS');
    if(nqRows_('NQ52_CREDENTIALS').length)throw new Error('EXISTING_CREDENTIALS_REVIEW');
    if(!props.getProperty('NQ52_AUTH_PEPPER'))props.setProperty('NQ52_AUTH_PEPPER',nqId_()+nqId_());
    // Remove temporary plaintext before persisting; never print it.
    props.deleteProperty('NQ52_PILOT_PASSWORD');
    const start=Date.now(),cred=nqPwdNew_(u.id,password,null);
    nqWrite_('NQ52_CREDENTIALS',cred);nqRevokeAll_(u.id);u.mustChange=true;u.active=true;nqWrite_('NQ52_USERS',u);
    nqAudit_('ADMIN_EDITOR','LOCAL_PILOT_PROVISIONED',u.id,{});
    SpreadsheetApp.flush();props.setProperty('NQ52_AUTH_MODE','LOCAL_PILOT');
    const result={ok:true,stage:'LOCAL_PILOT_READY',accountsActivated:1,hashAndWriteMs:Date.now()-start,plaintextStored:false,productionReady:false};
    console.log(JSON.stringify(result));return result;
  });
}

// ===== END SOURCE: 05_TAI_KHOAN.gs =====


// ===== BEGIN SOURCE: 06_PHAN_QUYEN.gs | 72552fdc3cb6a27cb5ff0be08b1dac999490a345 =====
/**
 * HVA - EPS | 06_PHAN_QUYEN.gs | 0.3
 * Preview plus explicit approval-bound initial role assignment. No account activation.
 * Keep source software role independent of position and approved NQ52 roles.
 * Editor only; do not expose via Router.
 */
function nq52RoleCandidate_(p){
  const position=nq52PersonnelNorm_(p.position);
  const roles=[], pending=[];
  if(p.group==='CBQL'){
    if(['ht','hieu truong'].includes(position)){roles.push('BGH','DECIDER');}
    else if(['pht','pho hieu truong'].includes(position)){roles.push('BGH');}
    else pending.push('CBQL_AUTHORITY_REVIEW');
  }else if(p.group==='GV'){
    if(['ttcm','to truong chuyen mon'].includes(position))roles.push('TTCM');
    if(['tpcm','to pho chuyen mon'].includes(position))pending.push('TPCM_DELEGATION_REVIEW');
  }else if(p.group==='NV'){
    if(['ttvp','to truong van phong'].includes(position)){
      if(p.unitKey==='OFFICE'&&p.unit==='Văn phòng')roles.push('TTVP');
      else pending.push('TTVP_UNIT_REVIEW');
    }
  }else pending.push('GROUP_REVIEW');
  const src=nq52PersonnelNorm_(p.sourceRole);
  if(['tpcm','to pho chuyen mon'].includes(src)&&!['tpcm','to pho chuyen mon'].includes(position))
    pending.push('SOURCE_ROLE_TPCM_MISMATCH');
  if(['ttcm','to truong chuyen mon'].includes(src)&&!['ttcm','to truong chuyen mon'].includes(position))
    pending.push('SOURCE_ROLE_TTCM_MISMATCH');
  return {roles,pending};
}
function nq52RolePlan_(){
  const people=nq52AccountDirectory_(),users=nqRows_('NQ52_USERS');
  const ids=new Set(),names=new Set(),byId=new Map();
  users.forEach(u=>{
    const id=String(u.id),name=String(u.username).trim().toLowerCase();
    if(!id||!name||ids.has(id)||names.has(name))throw new Error('USERS_DUPLICATE_OR_MISSING_ID');
    ids.add(id);names.add(name);byId.set(id,u);
  });
  const matched=new Set(),entries=[],issues=[];
  people.forEach(p=>{
    const u=byId.get(String(p.id));
    if(!nq52AccountEligible_(p)){
      if(u&&nqActive_(u))issues.push({sourceRow:p.sourceRow,code:'ACTIVE_ACCOUNT_REVIEW'});
      return;
    }
    if(!u){issues.push({sourceRow:p.sourceRow,code:'ACCOUNT_NOT_PREPARED'});return;}
    matched.add(String(u.id));
    if(String(u.username).trim().toLowerCase()!==String(p.username).trim().toLowerCase()||
       String(u.unit)!==String(p.unit)||String(u.group)!==String(p.group)){
      issues.push({sourceRow:p.sourceRow,code:'ACCOUNT_DIRECTORY_MISMATCH'});return;
    }
    const c=nq52RoleCandidate_(p);
    entries.push({id:String(u.id),sourceRow:p.sourceRow,group:p.group,unit:p.unit,position:p.position,
      proposedRoles:c.roles,currentRoles:nqRoles_(u),review:c.pending,active:nqActive_(u)});
  });
  users.forEach(u=>{if(!matched.has(String(u.id)))issues.push({code:'UNMATCHED_OR_INELIGIBLE_ACCOUNT_REVIEW'});});
  return {entries,issues};
}
function previewNQ52Permissions(){
  const plan=nq52RolePlan_(), counts={BGH:0,DECIDER:0,TTCM:0,TTVP:0,HISTORY_ADMIN:0};
  const review=[],proposals=[];
  let personalOnly=0,active=0;
  plan.entries.forEach(e=>{
    if(e.active)active++;
    if(!e.proposedRoles.length)personalOnly++;
    e.proposedRoles.forEach(r=>counts[r]++);
    if(e.proposedRoles.length)proposals.push({sourceRow:e.sourceRow,position:e.position,unit:e.unit,proposedRoles:e.proposedRoles});
    e.review.forEach(code=>review.push({sourceRow:e.sourceRow,code}));
    if(e.currentRoles.length)review.push({sourceRow:e.sourceRow,code:'EXISTING_PERMISSIONS_REVIEW'});
  });
  const result={ok:!plan.issues.length,stage:'PERMISSION_PREVIEW_ONLY',
    accountsMatched:plan.entries.length,activeAccounts:active,
    proposedRoleCounts:counts,personalOnly,proposals,review,issues:plan.issues,
    approvalDigest:nq52PermissionDigest_(plan),permissionsGranted:0,writes:0,productionReady:false,
    notes:'Proposal only. BGH/TTCM/DECIDER are existing backend scopes, not legal authority. TTVP scope: office NV only. CBQL evaluation and TPCM delegation need separate workflow. HISTORY_ADMIN not inferred.'};
  console.log(JSON.stringify(result,null,2));return result;
}

/** Fingerprint binds approval to exact accounts, units, positions, current roles and proposals. */
function nq52PermissionDigest_(plan){
  const rows=plan.entries.map(e=>[e.id,e.sourceRow,e.group,e.unit,e.position,
    e.currentRoles.slice().sort(),e.proposedRoles.slice().sort(),e.review.slice().sort(),e.active]);
  rows.sort((a,b)=>a[0].localeCompare(b[0]));
  return nqDigest_(JSON.stringify({rows,issues:plan.issues}));
}
/**
 * Initial role assignment only, before activation.
 * Admin must review preview and enter its approvalDigest as NQ52_PERMISSION_APPROVAL.
 * No automatic TPCM or HISTORY_ADMIN grants. TTVP is restricted to the office. No changes to existing roles.
 */
function applyNQ52InitialPermissions(){
  return nqLock_(function(){
    const props=PropertiesService.getScriptProperties();
    const plan=nq52RolePlan_();
    if(plan.issues.length||!plan.entries.length)throw new Error('PERMISSION_PLAN_HAS_ISSUES');
    if(plan.entries.some(e=>e.active))throw new Error('INITIAL_ASSIGNMENT_REQUIRES_INACTIVE_ACCOUNTS');
    const digest=nq52PermissionDigest_(plan);
    if(props.getProperty('NQ52_PERMISSION_APPROVAL')!==digest)throw new Error('PERMISSION_APPROVAL_REQUIRED_OR_STALE');
    const byId=new Map(nqRows_('NQ52_USERS').map(u=>[String(u.id),u]));
    const grants=[];
    plan.entries.forEach(e=>{
      const current=e.currentRoles.slice().sort().join(','),next=e.proposedRoles.slice().sort().join(',');
      if(current&&current!==next)throw new Error('EXISTING_ROLES_REQUIRE_MANUAL_REVIEW');
      if(!current&&next){
        if(e.review.length)throw new Error('PROPOSED_ROLE_REQUIRES_REVIEW');
        const u=byId.get(e.id);
        if(!u||nqActive_(u)||nqRoles_(u).length)throw new Error('ACCOUNT_STATE_CHANGED');
        grants.push({u,roles:next});
      }
    });
    // Consume approval before writes: rerun preview and reapprove after interrupted execution.
    props.deleteProperty('NQ52_PERMISSION_APPROVAL');
    let assigned=0;
    grants.forEach(g=>{
      g.u.roles=g.roles;
      nqWrite_('NQ52_USERS',g.u);
      nqRevokeAll_(g.u.id);
      nqAudit_('ADMIN_EDITOR','INITIAL_ROLES_ASSIGNED',g.u.id,{roles:g.roles,digest});
      assigned++;
    });
    const result={ok:true,stage:'INITIAL_PERMISSIONS_ASSIGNED',accountsUpdated:assigned,
      accountsActivated:0,remainingScopes:['TPCM','HISTORY_ADMIN','CBQL_EVALUATION'],
      productionReady:false};
    console.log(JSON.stringify(result,null,2));return result;
  });
}

// ===== END SOURCE: 06_PHAN_QUYEN.gs =====
