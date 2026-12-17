/** EPS | Bộ mã gom nhóm từ 9305cd3d9fa1b10bde00ea0937587073782c861c.
 * Chỉ dùng thay thế bộ 13 file gốc, không nạp đồng thời. Giữ nguyên nghiệp vụ và chế độ xác thực hiện có.
  * Tên nhận diện: EPS. Giữ định danh NQ52 nội bộ để tương thích dữ liệu, API và Script Properties hiện có.
 * Chưa tích hợp xác thực chung EDOS; không dùng để mở vận hành chính thức.
*/

// ===== BEGIN SOURCE: 00_CORE.gs | b3bbae70bc2078700b7a2444800adbf7f42604e7 =====
/**
 * EPS | 00_CORE.gs | Apps Script V8
 * Independent store and authentication. No EDOS endpoints.
 * Set Script Properties NQ52_SHEET_ID; local password store initialized by pilot provisioning. No Firebase before setupNQ52().
 */
const NQ = Object.freeze({
  TZ:'Asia/Ho_Chi_Minh', SESSION_MS:8*60*60*1000,
  TABLES:{
    NQ52_USERS:['id','username','email','firebaseUid','name','unit','group','roles','active','mustChange'],
    NQ52_CREDENTIALS:['id','salt','hash','rounds','version','updatedAt'],
    NQ52_SESSIONS:['id','userId','expiresAt','revoked'],
    NQ52_TASKS:['id','month','unit','userId','state','data','createdAt','updatedAt'],
    NQ52_REPORTS:['id','month','unit','userId','state','data','createdAt','updatedAt'],
    NQ52_MEETINGS:['id','month','unit','userId','state','data','createdAt','updatedAt'],
    NQ52_HISTORY:['id','month','unit','userId','state','data','createdAt','updatedAt'],
    NQ52_AUDIT:['id','at','actor','action','target','detail']
  }
});
function nqError_(code){throw new Error(code);}
function nqProp_(name){const v=PropertiesService.getScriptProperties().getProperty(name);if(!v)nqError_('CONFIG_REQUIRED');return v;}
let nqBookHandle_=null;
function nqBook_(){if(!nqBookHandle_)nqBookHandle_=SpreadsheetApp.openById(nqProp_('NQ52_SHEET_ID'));return nqBookHandle_;}

/** Physical sheet names EPS_*; existing logical keys and credential properties remain stable.
 * Reject both names existing together, rather than choosing a possibly wrong data store.
 */
const EPS_DATABASE_NAMES_=['HVA_EPS_DATABASE','HVA_NQ52_DATABASE'];
const EPS_EXTRA_TABLES_=['NQ52_CONFIG','NQ52_PERSONNEL'];
function epsPhysicalSheetName_(name){
  if(!Object.prototype.hasOwnProperty.call(NQ.TABLES,name)&&!EPS_EXTRA_TABLES_.includes(name))nqError_('UNKNOWN_TABLE');
  return name.replace(/^NQ52_/,'EPS_');
}
function epsDbSheet_(book,name){
  const current=book.getSheetByName(epsPhysicalSheetName_(name)),legacy=book.getSheetByName(name);
  if(current&&legacy)nqError_('SCHEMA_MISMATCH');
  return current||legacy||null;
}
function EPS_CHECK_DATABASE_NAMES(){
  const book=nqBook_();nq52CheckDatabaseName_(book);
  const keys=[...Object.keys(NQ.TABLES),...EPS_EXTRA_TABLES_];
  const tables=keys.map(name=>{
    const sh=epsDbSheet_(book,name);if(!sh||sh.getLastRow()<1)nqError_('SETUP_REQUIRED');
    if(Object.prototype.hasOwnProperty.call(NQ.TABLES,name))nqCheckHeader_(sh,name);
    if(name==='NQ52_CONFIG')nq52CheckConfig_(book);
    return {logical:name,physical:sh.getName(),sheetId:sh.getSheetId(),rows:sh.getLastRow()-1};
  });
  // Only metadata, never credentials, cell contents or Script Property values.
  const result={status:'PASS',database:book.getName(),tables,readyForRename:tables.length===10,renamed:book.getName()===EPS_DATABASE_NAMES_[0]&&tables.every(t=>t.physical===epsPhysicalSheetName_(t.logical)),productionReady:false};
  console.log(JSON.stringify(result));return result;
}

function setupNQ52(){
  const book=nqBook_();
  Object.keys(NQ.TABLES).forEach(name=>{
    let sh=epsDbSheet_(book,name);
    if(!sh)sh=book.insertSheet(epsPhysicalSheetName_(name));
    if(sh.getLastRow()===0){sh.getRange(1,1,1,NQ.TABLES[name].length).setValues([NQ.TABLES[name]]);sh.setFrozenRows(1);}
    else nqCheckHeader_(sh,name);
  });
  return 'EPS schema initialized. Provision users separately.';
}
function nqCheckHeader_(sh,name){
  const expected=NQ.TABLES[name], actual=sh.getRange(1,1,1,expected.length).getDisplayValues()[0];
  if(expected.some((v,i)=>v!==actual[i]))nqError_('SCHEMA_MISMATCH');
}
function nqSheet_(name){if(!NQ.TABLES[name])nqError_('UNKNOWN_TABLE');const sh=epsDbSheet_(nqBook_(),name);if(!sh)nqError_('SETUP_REQUIRED');nqCheckHeader_(sh,name);return sh;}
function nqRows_(name){
  const keys=NQ.TABLES[name];if(!keys)nqError_('UNKNOWN_TABLE');
  const sh=epsDbSheet_(nqBook_(),name);if(!sh)nqError_('SETUP_REQUIRED');
  const last=sh.getLastRow();if(last<1)nqError_('SCHEMA_MISMATCH');
  // A single read for header and records; schema keys are literal strings.
  const rows=sh.getRange(1,1,last,keys.length).getValues();
  if(keys.some((k,i)=>rows[0][i]!==k))nqError_('SCHEMA_MISMATCH');
  return rows.slice(1).map((row,i)=>{
    const obj={_row:i+2};keys.forEach((k,j)=>obj[k]=row[j]);return obj;
  }).filter(x=>x.id!=='');
}
function nqCell_(v){
  if(v===undefined||v===null)return '';
  if(typeof v==='object')v=JSON.stringify(v);
  if(typeof v==='string'&&/^[=+\-@\t\r]/.test(v))return "'"+v;
  return v;
}
function nqWrite_(name,obj){
  const sh=nqSheet_(name),keys=NQ.TABLES[name], row=keys.map(k=>nqCell_(obj[k]));
  const pos=obj._row||sh.getLastRow()+1;const range=sh.getRange(pos,1,1,row.length);range.setNumberFormats([row.map(v=>typeof v==='string'?'@':'General')]);range.setValues([row]);return obj;
}
function nqLock_(fn){const lock=LockService.getScriptLock();if(!lock.tryLock(20000))nqError_('BUSY');try{const r=fn();SpreadsheetApp.flush();return r;}finally{lock.releaseLock();}}
function nqNow_(){return new Date().toISOString();}
function nqId_(){return Utilities.getUuid();}
function nqBool_(v){return v===true||String(v).toLowerCase()==='true'||String(v)==='1';}
function nqText_(v,max,required){if(typeof v!=='string'){if(required)nqError_('INVALID_INPUT');return '';}const s=v.trim();if(s.length>max||required&&!s)nqError_('INVALID_INPUT');return s;}
function nqMonth_(v){const s=nqText_(v,7,true);if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(s))nqError_('INVALID_MONTH');return s;}
function nqJSON_(s){try{return JSON.parse(String(s||'{}'));}catch(_){nqError_('CORRUPT_DATA');}}
function nqDigest_(v){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,v,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');}
function nqRoles_(u){return String(u.roles||'').split(/[;, ]+/).filter(Boolean);}
function nqHas_(u,role){return nqRoles_(u).includes(role);}
function nqActive_(u){return u&&nqBool_(u.active);}
function nqUser_(id){return nqRows_('NQ52_USERS').find(x=>String(x.id)===String(id));}
function nqPublic_(u){return {id:String(u.id),username:String(u.username),name:String(u.name),unit:String(u.unit),group:String(u.group),roles:nqRoles_(u),mustChange:nqBool_(u.mustChange)};}
function nqAudit_(actor,action,target,detail){nqWrite_('NQ52_AUDIT',{id:nqId_(),at:nqNow_(),actor:String(actor),action,target:String(target||''),detail:JSON.stringify(detail||{})});}
// Local credentials, separate from EDOS. Pilot rounds match EDOS; benchmark before production.
const NQ52_PWD_ROUNDS=12000;
function nqPwdPepper_(){const v=nqProp_('NQ52_AUTH_PEPPER');if(v.length<32)nqError_('CONFIG_REQUIRED');return v;}
// Exact PBKDF2-HMAC-SHA256, one 32-byte block, same pepper/salt/rounds.
// Native HMAC for U1; subsequent HMACs have fixed 32-byte input. The two
// SHA-256 key-prefix states are calculated once, not via service calls.
// No cache of credentials, no new stored format, no reduction in work factor.
const EPS_SHA256_INIT_ = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
const EPS_SHA256_K_ = new Int32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2]);
function epsSha256Compress_(state,w){
  for(let i=16;i<64;i++){
    const a=w[i-15],b=w[i-2];
    const s0=((a>>>7)|(a<<25))^((a>>>18)|(a<<14))^(a>>>3);
    const s1=((b>>>17)|(b<<15))^((b>>>19)|(b<<13))^(b>>>10);
    w[i]=(w[i-16]+s0+w[i-7]+s1)|0;
  }
  let a=state[0],b=state[1],c=state[2],d=state[3],e=state[4],f=state[5],g=state[6],h=state[7];
  for(let i=0;i<64;i++){
    const s1=((e>>>6)|(e<<26))^((e>>>11)|(e<<21))^((e>>>25)|(e<<7));
    const t1=(h+s1+((e&f)^(~e&g))+EPS_SHA256_K_[i]+w[i])|0;
    const s0=((a>>>2)|(a<<30))^((a>>>13)|(a<<19))^((a>>>22)|(a<<10));
    const t2=(s0+((a&b)^(a&c)^(b&c)))|0;
    h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
  }
  state[0]=(state[0]+a)|0;state[1]=(state[1]+b)|0;state[2]=(state[2]+c)|0;state[3]=(state[3]+d)|0;
  state[4]=(state[4]+e)|0;state[5]=(state[5]+f)|0;state[6]=(state[6]+g)|0;state[7]=(state[7]+h)|0;
}
function epsPwdDerive_(key,saltBytes,rounds){
  const first=Utilities.computeHmacSha256Signature(saltBytes.concat([0,0,0,1]),key);
  const norm=key.length>64?Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,key):key;
  const w=new Int32Array(64),inner=new Int32Array(EPS_SHA256_INIT_),outer=new Int32Array(EPS_SHA256_INIT_);
  function prefix(state,pad){
    w.fill(0);
    for(let i=0;i<64;i++)w[i>>>2]|=(((norm[i]||0)&255)^pad)<<(24-(i&3)*8);
    epsSha256Compress_(state,w);
  }
  prefix(inner,0x36);prefix(outer,0x5c);
  let u=new Int32Array(8),next=new Int32Array(8);
  for(let i=0;i<32;i++)u[i>>>2]|=(first[i]&255)<<(24-(i&3)*8);
  const acc=new Int32Array(u),tmp=new Int32Array(8);
  function digest32(prefixState,input,output){
    w.fill(0,0,16);w.set(input,0);w[8]=0x80000000;w[15]=768;
    output.set(prefixState);epsSha256Compress_(output,w);
  }
  for(let i=1;i<rounds;i++){
    digest32(inner,u,tmp);digest32(outer,tmp,next);
    for(let j=0;j<8;j++)acc[j]^=next[j];
    const swap=u;u=next;next=swap;
  }
  return Array.from(acc,x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
function nqPwdHash_(password,salt,rounds){
  if(!Number.isInteger(rounds)||rounds<NQ52_PWD_ROUNDS||rounds>600000)nqError_('CONFIG_REQUIRED');
  return epsPwdDerive_(Utilities.newBlob(nqPwdPepper_()+'\u0000'+password).getBytes(),Utilities.newBlob(salt).getBytes(),rounds);
}
// Editor-only synthetic check. Never reads/writes real account data or logs hash.
// Compare exact result to native reference before deploying this module.
function EPS_TEST_LOGIN_SPEED(){
  const key=Utilities.newBlob('EPS_SYNTHETIC_BENCHMARK_KEY_0123456789\u0000Synthetic@Password').getBytes();
  const salt=Utilities.newBlob('eps-synthetic-speed-test-v1').getBytes(),rounds=NQ52_PWD_ROUNDS;
  let started=Date.now(),block=Utilities.computeHmacSha256Signature(salt.concat([0,0,0,1]),key),acc=block.map(b=>b&255);
  for(let i=1;i<rounds;i++){block=Utilities.computeHmacSha256Signature(block,key);for(let j=0;j<acc.length;j++)acc[j]^=block[j]&255;}
  const native=acc.map(b=>b.toString(16).padStart(2,'0')).join(''),nativeMs=Date.now()-started;
  started=Date.now();const fast=epsPwdDerive_(key,salt,rounds),fastMs=Date.now()-started;
  const result={status:nqPwdEqual_(native,fast)?'PASS':'FAIL',rounds,nativeMs,fastMs,realDatabaseWrites:0};
  console.log(JSON.stringify(result));return result;
}
function nqPwdRecord_(id){
  const matches=nqRows_('NQ52_CREDENTIALS').filter(x=>String(x.id)===String(id));
  if(matches.length>1)nqError_('CONFIG_REQUIRED');return matches[0]||null;
}
function nqPwdEqual_(a,b){if(typeof a!=='string'||typeof b!=='string')return false;let d=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++)d|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return d===0;}
function nqPwdCheck_(record,password){
  return !!record&&/^[0-9a-f]{64}$/.test(String(record.hash))&&!!record.salt&&nqPwdEqual_(nqPwdHash_(password,String(record.salt),Number(record.rounds)),String(record.hash));
}
function nqPwdPolicy_(p){return typeof p==='string'&&p.length>=6&&p.length<=128&&/[A-Z]/.test(p)&&/[!@#]/.test(p);}
function nqPwdNew_(id,password,old){const salt=nqId_()+nqId_();return {...(old||{}),id,salt,hash:nqPwdHash_(password,salt,NQ52_PWD_ROUNDS),rounds:NQ52_PWD_ROUNDS,version:nqId_(),updatedAt:nqNow_()};}
function nqFindSession_(token){
  if(typeof token!=='string'||token.length!==72)nqError_('AUTH_REQUIRED');
  const s=nqRows_('NQ52_SESSIONS').find(x=>x.id===epsSessionDigest_(token));
  if(!s||nqBool_(s.revoked)||Number(s.expiresAt)<=Date.now())nqError_('AUTH_REQUIRED');
  return s;
}
function nqAuth_(token,allowChange){
  const s=nqFindSession_(token);if(epsAuthMode_()==='EPS_PERSONNEL')return epsPersonnelActor_(s,allowChange);const u=nqUser_(s.userId);
  if(!nqActive_(u))nqError_('AUTH_REQUIRED');
  if(!allowChange&&nqBool_(u.mustChange))nqError_('PASSWORD_CHANGE_REQUIRED');
  return u;
}
function nqLogin_(p){
  if(epsAuthMode_()==='EPS_PERSONNEL')return epsPersonnelLogin_(p);
  const timing={};const started=Date.now();
  const username=nqText_(p.username,100,true).toLowerCase(),password=nqTextRawPassword_(p.password);
  if(nqProp_('NQ52_AUTH_MODE')!=='LOCAL_PILOT')nqError_('CONFIG_REQUIRED');
  const matches=nqRows_('NQ52_USERS').filter(x=>String(x.username).trim().toLowerCase()===username);
  const u=matches.length===1?matches[0]:null;
  if(!nqActive_(u))nqError_('INVALID_CREDENTIALS');
  const cred=nqPwdRecord_(u.id);
  timing.readMs=Date.now()-started;
  const hashStarted=Date.now(), verified=nqPwdCheck_(cred,password);
  timing.verifyMs=Date.now()-hashStarted;
  if(!verified)nqError_('INVALID_CREDENTIALS');
  const writeStarted=Date.now();
  const result=nqLock_(()=>{const fresh=nqUser_(u.id),current=nqPwdRecord_(u.id);
    if(!nqActive_(fresh)||!current||String(current.version)!==String(cred.version))nqError_('INVALID_CREDENTIALS');
    const token=nqId_()+nqId_();nqWrite_('NQ52_SESSIONS',{id:nqDigest_(token),userId:fresh.id,expiresAt:Date.now()+NQ.SESSION_MS,revoked:false});
    nqAudit_(fresh.id,'LOGIN',fresh.id,{});return {token,user:nqPublic_(fresh)};
  });
  timing.sessionAndAuditMs=Date.now()-writeStarted;timing.totalMs=Date.now()-started;
  console.log(JSON.stringify({stage:'NQ52_LOGIN_TIMING',...timing}));return result;
}
function nqTextRawPassword_(v){if(typeof v!=='string'||!v.length||v.length>256)nqError_('INVALID_CREDENTIALS');return v;}
function nqRevokeAll_(id){nqRows_('NQ52_SESSIONS').filter(s=>String(s.userId)===String(id)&&!nqBool_(s.revoked)).forEach(s=>{s.revoked=true;nqWrite_('NQ52_SESSIONS',s);});}
function nqChangePassword_(p){
  if(epsAuthMode_()==='EPS_PERSONNEL')return epsPersonnelChange_(p);
  const old=nqTextRawPassword_(p.oldPassword),next=nqTextRawPassword_(p.newPassword);
  if(!nqPwdPolicy_(next)||next===old)nqError_('PASSWORD_POLICY');
  // Verify and derive outside lock; check credential version again under lock.
  const user=nqAuth_(p.token,true),cred=nqPwdRecord_(user.id);
  if(!nqPwdCheck_(cred,old))nqError_('INVALID_CREDENTIALS');
  const replacement=nqPwdNew_(user.id,next,cred);
  return nqLock_(()=>{
    const u=nqAuth_(p.token,true),current=nqPwdRecord_(u.id);
    if(!current||current.version!==cred.version)nqError_('AUTH_REQUIRED');
    // Revoke before committing new credential; interrupted writes fail closed.
    nqRevokeAll_(u.id);nqWrite_('NQ52_CREDENTIALS',replacement);u.mustChange=false;nqWrite_('NQ52_USERS',u);
    nqAudit_(u.id,'PASSWORD_CHANGED',u.id,{});return {loginAgain:true};
  });
}
function nqLogout_(p){return nqLock_(()=>{const s=nqFindSession_(p.token);s.revoked=true;nqWrite_('NQ52_SESSIONS',s);return {loggedOut:true};});}
function nqPublicRecord_(r){const o={...r,data:nqJSON_(r.data)};delete o._row;return o;}
function nqOwned_(u,r){return String(r.userId)===String(u.id);}
function nqRecord_(table,id){const r=nqRows_(table).find(x=>String(x.id)===String(id));if(!r)nqError_('NOT_FOUND');return r;}
function nqState_(r,allowed){if(!allowed.includes(String(r.state)))nqError_('INVALID_STATE');}
function nqNewRecord_(month,u,data,state){const at=nqNow_();return {id:nqId_(),month,unit:u.unit,userId:u.id,state,data:JSON.stringify(data),createdAt:at,updatedAt:at};}
function nqUpdateRecord_(table,r,data,state){r.data=JSON.stringify(data);r.state=state;r.updatedAt=nqNow_();nqWrite_(table,r);return nqPublicRecord_(r);}

// ===== END SOURCE: 00_CORE.gs =====


// ===== BEGIN SOURCE: 03_SETUP.gs | a2f8aeb0cf29ce054e940fee0733eaee8493723d =====
/**
 * EPS | 03_SETUP.gs
 * Khoi tao co so du lieu rieng. Chay initializeNQ52() trong Apps Script.
 * Phu thuoc 00_CORE.gs va 04_NHAN_SU.gs.
 * Script Properties: NQ52_ROOT_FOLDER_ID, NQ52_PERSONNEL_SOURCE_ID.
 * Khong ghi ID Drive hoac thong tin nhan su vao repository cong khai.
 * Khong ket noi EDOS, khong tao tai khoan hoac du lieu danh gia gia.
 */
function initializeNQ52() {
  return nqLock_(function () {
    const props = PropertiesService.getScriptProperties();
    const root = nq52ProjectRoot_(props);
    const sourceId = String(props.getProperty('NQ52_PERSONNEL_SOURCE_ID') || '').trim();
    if (!sourceId) throw new Error('CHUA_CAU_HINH: NQ52_PERSONNEL_SOURCE_ID');
    const sourceFile = DriveApp.getFileById(sourceId);
    nq52Restricted_(sourceFile, 'NGUON_NHAN_SU');
    if (!nq52WithinProject_(sourceFile, root)) throw new Error('NGUON_NHAN_SU_KHONG_NAM_TRONG_THU_MUC_NQ52');
    if (typeof nq52ReadPersonnel_ !== 'function') throw new Error('CAN_CAP_NHAT_04_NHAN_SU.gs');
    const personnel = nq52ReadPersonnel_();
    const personnelPreview = nq52PersonnelStats_(personnel);
    if (!personnel.people.length || personnel.issues.some(function (i) { return i.blocking; })) {
      console.log(JSON.stringify(personnelPreview, null, 2));
      throw new Error('DUNG_KHOI_TAO: KIEM_TRA_NHAN_SU_TRUOC');
    }
    const folders = nq52ProjectFolders_(root);
    let id = props.getProperty('NQ52_SHEET_ID');
    let book;
    let created = false;

    if (id) {
      // Neu ID da co ma khong mo duoc: dung, khong tao file thay the.
      book = SpreadsheetApp.openById(id);
      nq52CheckDatabaseName_(book);
      nq52Restricted_(DriveApp.getFileById(id), 'DATABASE');
    } else {
      if (EPS_DATABASE_NAMES_.some(name=>root.getFilesByName(name).hasNext()||folders['01_CO_SO_DU_LIEU'].getFilesByName(name).hasNext())) {
        throw new Error('DA_CO_DATABASE: KIEM_TRA_FILE_VA_CAU_HINH_NQ52_SHEET_ID, KHONG_TAO_TRUNG');
      }
      book = SpreadsheetApp.create('HVA_EPS_DATABASE');
      id = book.getId();
      // Luu ID ngay de co the chay lai khi khoi tao bi gian doan.
      props.setProperty('NQ52_SHEET_ID', id);
      created = true;
    }

    // Chi di chuyen DATABASE duoc cau hinh; khong di chuyen nguon nhan su.
    const dbFile = DriveApp.getFileById(id);
    const dbFolder = folders['01_CO_SO_DU_LIEU'];
    if (!nq52HasParent_(dbFile, dbFolder.getId())) dbFile.moveTo(dbFolder);
    book.setSpreadsheetTimeZone(NQ.TZ);
    book.setSpreadsheetLocale('vi_VN');

    // Tai su dung sheet mac dinh chi khi bang tinh moi hoac khoi tao do dang.
    const sheets = book.getSheets();
    if (sheets.length === 1 && sheets[0].getLastRow() === 0 &&
        !epsDbSheet_(book,'NQ52_USERS') &&
        !Object.prototype.hasOwnProperty.call(NQ.TABLES, sheets[0].getName()) &&
        sheets[0].getName() !== 'NQ52_CONFIG') {
      sheets[0].setName('EPS_USERS');
    }

    // Kiem tra cac tieu de da ton tai truoc khi bo sung sheet.
    Object.keys(NQ.TABLES).forEach(function (name) {
      const sh = epsDbSheet_(book,name);
      if (sh && sh.getLastRow() > 0) nqCheckHeader_(sh, name);
    });
    nq52CheckConfig_(book);

    // Ke thua ham khoi tao 7 bang nghiep vu trong 00_CORE.gs.
    setupNQ52();

    Object.keys(NQ.TABLES).forEach(function (name) {
      nq52FormatHeader_(epsDbSheet_(book,name), NQ.TABLES[name]);
    });

    nq52SetupConfig_(book);
    SpreadsheetApp.flush();

    const result = nq52DatabaseStatus_(book);
    result.created = created;
    result.projectFolders = Object.keys(folders);
    result.databaseInProjectFolder = nq52HasParent_(dbFile, dbFolder.getId());
    result.personnelPreview = personnelPreview;
    result.personnelSynced = false;
    console.log(JSON.stringify(result, null, 2));
    console.log('Mo co so du lieu: ' + book.getUrl());
    return result;
  });
}

function nq52CheckDatabaseName_(book) {
  if (!EPS_DATABASE_NAMES_.includes(book.getName())) {
    throw new Error('DUNG KHOI TAO: NQ52_SHEET_ID khong tro den bang tinh HVA_EPS_DATABASE hoac ten cu duoc ho tro.');
  }
}

function nq52FormatHeader_(sh, headers) {
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, headers.length)
    .setBackground('#103E62')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setWrap(true)
    .setVerticalAlignment('middle');
  sh.setRowHeight(1, 34);
  // Chi dinh dang kich thuoc cot; khong ghi lai du lieu.
  headers.forEach(function (key, i) {
    const widths = {data:420,detail:320,email:240,name:220,unit:230,description:420,
      id:265,userId:265,firebaseUid:265,createdAt:190,updatedAt:190,at:190,
      key:230,value:260,month:110};
    sh.setColumnWidth(i + 1, widths[key] || 145);
  });
}

function nq52CheckConfig_(book) {
  const sh = epsDbSheet_(book,'NQ52_CONFIG');
  if (!sh || sh.getLastRow() === 0) return;
  const expected = ['key', 'value', 'description'];
  const actual = sh.getRange(1, 1, 1, 3).getDisplayValues()[0];
  if (expected.some(function (v, i) { return v !== actual[i]; })) {
    throw new Error('SCHEMA_MISMATCH: NQ52_CONFIG');
  }
}

function nq52SetupConfig_(book) {
  const headers = ['key', 'value', 'description'];
  let sh = epsDbSheet_(book,'NQ52_CONFIG');
  if (!sh) sh = book.insertSheet('EPS_CONFIG');
  nq52CheckConfig_(book);
  if (sh.getLastRow() === 0) sh.getRange(1, 1, 1, 3).setValues([headers]);

  // Cau hinh khoi tao, khong phai bo tieu chi phap ly da phe duyet.
  const defaults = [
    ['SYSTEM_NAME', 'EPS', 'Tên hệ thống'],
    ['SCHOOL_NAME', 'Trường THPT Hòa Vang', 'Đơn vị sử dụng'],
    ['SCHEMA_VERSION', '0.1.0', 'Phiên bản cấu trúc cơ sở dữ liệu'],
    ['TIMEZONE', NQ.TZ, 'Múi giờ bảng tính'],
    ['FIRST_PERIOD', '2026-11', 'Tháng triển khai dự kiến'],
    ['OBJECT_GROUPS', 'CBQL,GV,NV', 'Ba nhóm đối tượng; không phải quyền truy cập'],
    ['MEETING_DAY_FROM', '25', 'Mốc họp nội bộ dự kiến'],
    ['MEETING_DAY_TO', '26', 'Mốc họp nội bộ dự kiến'],
    ['POLICY_STATUS', 'PENDING_VERIFICATION', 'Chưa kích hoạt tính điểm và xếp loại tự động'],
    ['SYSTEM_STAGE', 'DEVELOPMENT', 'Chưa vận hành chính thức']
  ];
  const last = sh.getLastRow();
  const existing = last > 1
    ? sh.getRange(2, 1, last - 1, 1).getDisplayValues().map(function (r) { return r[0]; })
    : [];
  const missing = defaults.filter(function (r) { return existing.indexOf(r[0]) === -1; });
  if (missing.length) {
    sh.getRange(last + 1, 1, missing.length, 3).setNumberFormat('@').setValues(missing);
  }
  nq52FormatHeader_(sh, headers);
}

function nq52DatabaseStatus_(book) {
  const tables = Object.keys(NQ.TABLES).map(function (name) {
    const sh = epsDbSheet_(book,name);
    if (!sh) throw new Error('THIEU_SHEET: ' + name);
    nqCheckHeader_(sh, name);
    return {name: name, rows: Math.max(0, sh.getLastRow() - 1)};
  });
  if (!epsDbSheet_(book,'NQ52_CONFIG')) throw new Error('THIEU_SHEET: NQ52_CONFIG');
  nq52CheckConfig_(book);
  tables.push({name:'NQ52_CONFIG', rows:Math.max(0, epsDbSheet_(book,'NQ52_CONFIG').getLastRow()-1)});
  return {
    ok: true,
    status: 'SCHEMA_OK',
    spreadsheetName: book.getName(),
    spreadsheetUrl: book.getUrl(),
    timezone: book.getSpreadsheetTimeZone(),
    totalTables: tables.length,
    tables: tables,
    firebaseKeyConfigured: !!PropertiesService.getScriptProperties().getProperty('NQ52_FIREBASE_KEY'),
    productionReady: false
  };
}

/** Chay rieng de kiem tra, khong tao file, khong thay doi du lieu. */
function checkNQ52Database() {
  const book = nqBook_();
  nq52CheckDatabaseName_(book);
  const result = nq52DatabaseStatus_(book);
  console.log(JSON.stringify(result, null, 2));
  return result;
}

/** Thu muc du an: chi chap nhan che do chia se han che. */
function nq52ProjectRoot_(props) {
  const id = String(props.getProperty('NQ52_ROOT_FOLDER_ID') || '').trim();
  if (!id) throw new Error('CHUA_CAU_HINH: NQ52_ROOT_FOLDER_ID');
  const folder = DriveApp.getFolderById(id);
  if (!/^HVA[-_–](?:EPS|NQ52)$/i.test(folder.getName())) throw new Error('KIEM_TRA_TEN_THU_MUC_GOC_HVA-EPS');
  nq52Restricted_(folder, 'THU_MUC_GOC');
  return folder;
}
function nq52Restricted_(item, label) {
  if (item.getSharingAccess() !== DriveApp.Access.PRIVATE) {
    throw new Error('DUNG_KHOI_TAO: ' + label + ' PHAI_CHIA_SE_HAN_CHE');
  }
}
function nq52HasParent_(file, folderId) {
  const parents = file.getParents();
  while (parents.hasNext()) if (parents.next().getId() === folderId) return true;
  return false;
}
function nq52WithinProject_(file, root) {
  if (nq52HasParent_(file, root.getId())) return true;
  const folders = root.getFoldersByName('00_NHAN_SU');
  while (folders.hasNext()) {
    const folder = folders.next();
    if (nq52HasParent_(file, folder.getId())) {
      nq52Restricted_(folder, '00_NHAN_SU');
      return true;
    }
  }
  return false;
}
function nq52ProjectFolders_(root) {
  const names = [
    '00_NHAN_SU','01_CO_SO_DU_LIEU','02_BACKEND','03_VAN_BAN_PHAP_LY',
    '04_DU_LIEU_LICH_SU','05_KET_QUA_DANH_GIA','06_MINH_CHUNG','07_HO_SO_SANG_KIEN'
  ];
  const result = {};
  // Kiem tra trung ten va chia se truoc khi tao cac thu muc con.
  names.forEach(function (name) {
    const matches = root.getFoldersByName(name);
    if (matches.hasNext()) {
      const folder = matches.next();
      if (matches.hasNext()) throw new Error('TRUNG_THU_MUC: ' + name);
      nq52Restricted_(folder, name);
      result[name] = folder;
    }
  });
  names.forEach(function (name) {
    if (!result[name]) {
      const folder = root.createFolder(name);
      nq52Restricted_(folder, name);
      result[name] = folder;
    }
  });
  return result;
}

// ===== END SOURCE: 03_SETUP.gs =====

// ===== EPS independent personnel authentication =====
function epsAuthMode_(){const m=PropertiesService.getScriptProperties().getProperty('NQ52_AUTH_MODE');return ['LOCAL_PILOT','EPS_PERSONNEL'].includes(m)?m:'LOCKED';}
function epsPersonnelSheet_(){
  const props=PropertiesService.getScriptProperties(),id=nqProp_('NQ52_PERSONNEL_SOURCE_ID'),root=nq52ProjectRoot_(props),file=DriveApp.getFileById(id);
  nq52Restricted_(file,'NGUON_NHAN_SU');
  if(!nq52WithinProject_(file,root)||id===props.getProperty('NQ52_SHEET_ID'))nqError_('CONFIG_REQUIRED');
  const book=SpreadsheetApp.openById(id),sh=book.getSheetByName('NHAN_SU');
  if(book.getName()!=='Du_lieu_NhanSu_HVA_EPS'||!sh||sh.getLastRow()<7)nqError_('CONFIG_REQUIRED');
  if(sh.getRange(6,15,1,4).getDisplayValues()[0].map(nq52PersonnelNorm_).join('|')!=='ten dang nhap|mat khau|vai tro|doi mk'||nq52PersonnelNorm_(sh.getRange('G6').getDisplayValue())!=='trang thai')nqError_('SCHEMA_MISMATCH');
  return sh;
}
function epsPersonnelIndex_(sh){
  const n=sh.getLastRow()-6,users=sh.getRange(7,15,n,1).getDisplayValues(),flags=sh.getRange(7,18,n,1).getDisplayValues(),status=sh.getRange(7,7,n,1).getDisplayValues(),map=new Map();
  users.forEach((r,i)=>{const username=String(r[0]).trim().toLowerCase();if(!username)return;if(map.has(username))nqError_('CONFIG_REQUIRED');map.set(username,{row:i+7,flag:String(flags[i][0]).trim(),status:status[i][0]});});
  return map;
}
function epsPersonnelAccount_(username,withInitial){
  const sh=epsPersonnelSheet_(),a=epsPersonnelIndex_(sh).get(username);
  if(!a||!['0','1'].includes(a.flag)||nq52EmploymentCode_(a.status)!=='WORKING')return null;
  return {...a,sh,initial:withInitial&&a.flag==='0'?String(sh.getRange(a.row,16).getDisplayValue()).trim():null};
}
function epsOwnCredential_(id){const c=nqPwdRecord_(id);return c&&String(c.version).startsWith('EPS1:')?c:null;}
function epsInitialMatches_(stored,password){const s=/^\d{4}$/.test(stored)?'HVA@'+stored:stored;return /^HVA@\d{4}$/.test(s)&&nqPwdEqual_(s,password);}
function epsCredentialMode_(a,c){return c?'PERSONAL':a&&a.flag==='0'?'INITIAL':'RECOVERY';}
function epsSessionDigest_(token){const mode=epsAuthMode_();if(mode==='LOCKED')nqError_('AUTH_REQUIRED');return nqDigest_(mode==='EPS_PERSONNEL'?'EPS_PERSONNEL:'+token:token);}
function epsUserFor_(username,id,userSnapshot){
  const users=(userSnapshot||nqRows_('NQ52_USERS')).filter(u=>String(u.username).trim().toLowerCase()===username);
  if(users.length!==1||(id!==undefined&&String(users[0].id)!==String(id)))nqError_('AUTH_REQUIRED');
  const u=users[0],p=nq52AccountDirectory_().filter(x=>String(x.id)===String(u.id)&&String(x.username).trim().toLowerCase()===username);
  if(!nqActive_(u)||p.length!==1||!nq52AccountEligible_(p[0])||String(p[0].unit)!==String(u.unit)||String(p[0].group)!==String(u.group))nqError_('AUTH_REQUIRED');
  return u;
}
function epsPasswordMode_(p){
  const username=nqText_(p.username,80,true).toLowerCase();
  const a=epsPersonnelAccount_(username,false),users=nqRows_('NQ52_USERS').filter(u=>String(u.username).trim().toLowerCase()===username);
  // No identity, password, hash, active flag or recovery status in public response.
  return {mode:a&&(a.flag==='1'||users.length===1&&epsOwnCredential_(users[0].id))?'PERSONAL':'INITIAL'};
}
function epsPersonnelLogin_(p){
  const username=nqText_(p.username,80,true).toLowerCase(),password=nqTextRawPassword_(p.password);
  if(/^test_/.test(username))nqError_('INVALID_CREDENTIALS');
  const started=Date.now(),timing={};nqPwdPepper_();
  const result=nqLock_(()=>{
    timing.lockWaitMs=Date.now()-started;const readStarted=Date.now();
    if(epsAuthMode_()!=='EPS_PERSONNEL')nqError_('CONFIG_REQUIRED');
    let u;try{u=epsUserFor_(username);}catch(_){nqError_('INVALID_CREDENTIALS');}
    const a=epsPersonnelAccount_(username,true);if(!a)nqError_('INVALID_CREDENTIALS');
    const c=epsOwnCredential_(u.id),mode=epsCredentialMode_(a,c);
    if(mode==='RECOVERY')nqError_('RECOVERY_REQUIRED');
    timing.readMs=Date.now()-readStarted;const verifyStarted=Date.now();
    const verified=mode==='PERSONAL'?nqPwdCheck_(c,password):epsInitialMatches_(a.initial,password);
    timing.verifyMs=Date.now()-verifyStarted;if(!verified)nqError_('INVALID_CREDENTIALS');const writeStarted=Date.now();
    const token=nqId_()+nqId_();
    nqWrite_('NQ52_SESSIONS',{id:epsSessionDigest_(token),userId:u.id,expiresAt:Date.now()+NQ.SESSION_MS,revoked:false});
    nqAudit_(u.id,'EPS_PERSONNEL_LOGIN',u.id,{});
    timing.writeMs=Date.now()-writeStarted;
    return {token,user:nqPublic_({...u,mustChange:mode==='INITIAL'||nqBool_(u.mustChange)}),authMode:'EPS_PERSONNEL'};
  });
  timing.totalMs=Date.now()-started;console.log(JSON.stringify({stage:'EPS_LOGIN_TIMING_V1',...timing}));return result;
}
function epsPersonnelActor_(s,allowChange){
  const users=nqRows_('NQ52_USERS'),old=users.find(x=>String(x.id)===String(s.userId));if(!old)nqError_('AUTH_REQUIRED');
  const username=String(old.username).trim().toLowerCase(),u=epsUserFor_(username,s.userId,users),a=epsPersonnelAccount_(username,false);
  if(!a)nqError_('AUTH_REQUIRED');
  const mode=epsCredentialMode_(a,epsOwnCredential_(u.id));if(mode==='RECOVERY')nqError_('AUTH_REQUIRED');
  u.mustChange=mode==='INITIAL'||nqBool_(u.mustChange);
  if(!allowChange&&u.mustChange)nqError_('PASSWORD_CHANGE_REQUIRED');return u;
}
function epsPersonnelChange_(p){
  const old=nqTextRawPassword_(p.oldPassword),next=nqTextRawPassword_(p.newPassword);
  if(!nqPwdPolicy_(next)||old===next||/^HVA@\d{4}$/.test(next))nqError_('PASSWORD_POLICY');
  return nqLock_(()=>{
    if(epsAuthMode_()!=='EPS_PERSONNEL')nqError_('AUTH_REQUIRED');
    const u=nqAuth_(p.token,true),a=epsPersonnelAccount_(String(u.username).trim().toLowerCase(),true),c=epsOwnCredential_(u.id);
    if(!a)nqError_('AUTH_REQUIRED');
    const mode=epsCredentialMode_(a,c);
    if(mode==='RECOVERY'||(mode==='PERSONAL'?!nqPwdCheck_(c,old):!epsInitialMatches_(a.initial,old)))nqError_('INVALID_CREDENTIALS');
    const replacement=nqPwdNew_(u.id,next,nqPwdRecord_(u.id));replacement.version='EPS1:'+replacement.version;
    // Old sessions revoked; saved EPS hash takes precedence over source flag even if the flag write fails.
    nqRevokeAll_(u.id);nqWrite_('NQ52_CREDENTIALS',replacement);u.mustChange=false;nqWrite_('NQ52_USERS',u);
    a.sh.getRange(a.row,18).setValue(1);nqAudit_(u.id,'EPS_PERSONNEL_PASSWORD_CHANGED',u.id,{});
    return {loginAgain:true};
  });
}
function epsActivationPlan_(){
  const plan=nq52RolePlan_(),users=nqRows_('NQ52_USERS'),sh=epsPersonnelSheet_(),index=epsPersonnelIndex_(sh),allowed=new Set(plan.entries.map(e=>e.id));
  const counts={initial:0,personal:0,recovery:0,ineligible:0},updates=[];
  const roleMismatch=plan.entries.filter(e=>e.currentRoles.slice().sort().join(',')!==e.proposedRoles.slice().sort().join(',')).length;
  users.forEach(u=>{
    const username=String(u.username).trim().toLowerCase(),a=index.get(username),eligible=allowed.has(String(u.id))&&!/^test_/.test(username)&&a&&['0','1'].includes(a.flag)&&nq52EmploymentCode_(a.status)==='WORKING';
    const mode=eligible?epsCredentialMode_(a,epsOwnCredential_(u.id)):'INELIGIBLE';
    counts[mode.toLowerCase()]++;
    updates.push({...u,active:!!eligible&&mode!=='RECOVERY',mustChange:mode==='INITIAL'||nqBool_(u.mustChange)});
  });
  return {updates,counts,roleMismatch,issues:plan.issues.length,prepared:plan.entries.length};
}
// Editor-only. No password column read, no changes.
function EPS_CHECK_PERSONNEL_AUTH(){
  const p=epsActivationPlan_(),result={mode:epsAuthMode_(),prepared:p.prepared,counts:p.counts,eligible:p.updates.filter(nqActive_).length,roleMismatch:p.roleMismatch,issues:p.issues,pepperReady:String(PropertiesService.getScriptProperties().getProperty('NQ52_AUTH_PEPPER')||'').length>=32,productionReady:false};
  console.log(JSON.stringify(result));return result;
}
// Deliberate editor-only action, never exposed in Router. Requires approval and verified backup.
function EPS_ENABLE_PERSONNEL_LOGIN(){
  return nqLock_(()=>{
    const p=epsActivationPlan_(),props=PropertiesService.getScriptProperties();
    if(p.issues||p.roleMismatch||!p.updates.some(nqActive_))nqError_('CONFIG_REQUIRED');
    if(epsAuthMode_()==='EPS_PERSONNEL')nqError_('CONFIG_REQUIRED');
    if(!props.getProperty('NQ52_AUTH_PEPPER'))props.setProperty('NQ52_AUTH_PEPPER',nqId_()+nqId_());
    nqPwdPepper_();
    props.setProperty('NQ52_AUTH_MODE','LOCKED');
    nqRows_('NQ52_SESSIONS').filter(s=>!nqBool_(s.revoked)).forEach(s=>{s.revoked=true;nqWrite_('NQ52_SESSIONS',s);});
    p.updates.forEach(u=>nqWrite_('NQ52_USERS',u));
    SpreadsheetApp.flush();props.setProperty('NQ52_AUTH_MODE','EPS_PERSONNEL');
    const result={mode:'EPS_PERSONNEL',active:p.updates.filter(nqActive_).length,counts:p.counts,rolesChanged:0,productionReady:false};console.log(JSON.stringify(result));return result;
  });
}
function EPS_PERSONNEL_AUTH_SELFTEST(){
  const cases=[
    ['initial prefix',()=>epsInitialMatches_('1234','HVA@1234')],
    ['initial full',()=>epsInitialMatches_('HVA@1234','HVA@1234')],
    ['wrong password',()=>!epsInitialMatches_('HVA@1234','HVA@9999')],
    ['no bare digits',()=>!epsInitialMatches_('1234','1234')],
    ['flag0 initial',()=>epsCredentialMode_({flag:'0'},null)==='INITIAL'],
    ['flag1 recovery',()=>epsCredentialMode_({flag:'1'},null)==='RECOVERY'],
    ['hash precedence flag0',()=>epsCredentialMode_({flag:'0'},{version:'EPS1:x'})==='PERSONAL'],
    ['hash precedence flag1',()=>epsCredentialMode_({flag:'1'},{version:'EPS1:x'})==='PERSONAL']
  ];
  const rows=cases.map(([name,fn])=>({name,pass:fn()===true}));console.log(JSON.stringify({pass:rows.filter(x=>x.pass).length,total:rows.length,rows}));return rows;
}
