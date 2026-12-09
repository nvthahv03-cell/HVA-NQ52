/** Editor-only EPS startup diagnostic. Read-only. Never log keys, passwords, tokens or personal data. */
function EPS_KIEM_THU_KET_NOI(){
  const started=Date.now(),checks=[],url='https://script.google.com/macros/s/AKfycbxETcgVnmwH2bqENL1iMr8482-BlTsKP1x0FedDscDHfR6FR5-9bFTsPaJrEiaN3yBX/exec';
  const safeError=e=>{
    const s=String(e&&e.message||e);
    if(/already been declared|SyntaxError/.test(s))return 'DUPLICATE_OR_SYNTAX';
    if(/SCHEMA_MISMATCH|PERSONNEL_SCHEMA_MISMATCH/.test(s))return 'SCHEMA_MISMATCH';
    if(/permission|authorization|access denied|quyền|not have access/i.test(s))return 'ACCESS_OR_AUTHORIZATION';
    if(/CONFIG_REQUIRED|CHUA_CAU_HINH|SETUP_REQUIRED|THIEU_SHEET/.test(s))return 'CONFIG_OR_SETUP';
    if(/PERSONNEL_SYNC_REQUIRED/.test(s))return 'PERSONNEL_SYNC_REQUIRED';
    return 'CHECK_FAILED_SEE_EXECUTION';
  };
  function add(name,fn){
    const t=Date.now();try{const r=fn();checks.push({name,status:r.status||'PASS',ms:Date.now()-t,...r});}
    catch(e){checks.push({name,status:'FAIL',ms:Date.now()-t,code:safeError(e)});}
  }
  const validHealth=v=>v&&v.ok===true&&v.data?.service==='HVA-NQ52';
  let local=null;
  add('01_EDITOR_STARTUP',()=>({detail:'Hàm đã chạy: dự án hiện tại đã vượt qua lỗi biên dịch khởi động.'}));
  add('02_AUTH_MODE',()=>{const mode=epsAuthMode_();return {status:mode==='EPS_PERSONNEL'?'PASS':'FAIL',mode};});
  add('03_LOCAL_DOGET',()=>{local=JSON.parse(doGet().getContent());return {status:validHealth(local)?'PASS':'FAIL',authMode:local?.data?.authMode||'UNKNOWN',version:local?.data?.version||'UNKNOWN'};});
  add('04_DATABASE_SCHEMA',()=>{
    const b=nqBook_();nq52CheckDatabaseName_(b);const v=nq52DatabaseStatus_(b);return {status:v.ok?'PASS':'FAIL',tables:v.totalTables};
  });
  add('05_PERSONNEL_SOURCE',()=>{const sh=epsPersonnelSheet_();const index=epsPersonnelIndex_(sh);return {accounts:index.size,status:index.size?'PASS':'FAIL'};});
  add('06_DIRECTORY_MATCH',()=>{
    const people=nq52AccountDirectory_(),users=nqRows_('NQ52_USERS').filter(nqActive_),m=new Map(people.map(x=>[String(x.id),x]));
    const ids=new Set(users.map(x=>String(x.id))),bad=users.filter(u=>{const p=m.get(String(u.id));return !p||!nq52AccountEligible_(p)||String(u.group)!==String(p.group)||String(u.unit)!==String(p.unit)||String(u.username).trim().toLowerCase()!==String(p.username).trim().toLowerCase();}).length;
    const pending=people.filter(p=>nq52AccountEligible_(p)&&!ids.has(String(p.id))).length;
    return {status:bad||ids.size!==users.length?'FAIL':pending?'WARN':'PASS',active:users.length,unmatched:bad,pending};
  });
  add('07_NEW_MODULES',()=>{
    const available={team:typeof epsTeamInfo_==='function'&&typeof epsTeamSave_==='function',ai:typeof epsTeamAi_==='function',internalSelf:typeof epsInternalSubmitSelf_==='function'};
    return {status:Object.values(available).every(Boolean)?'PASS':'WARN',available};
  });
  add('08_AI_CONFIG_ONLY',()=>{
    const p=PropertiesService.getScriptProperties(),enabled=p.getProperty('EPS_TEAM_AI_ENABLED')==='ON',keyPresent=!!String(p.getProperty('GEMINI_API_KEY')||'').trim(),modelValid=/^gemini-[a-zA-Z0-9._-]+$/.test(String(p.getProperty('EPS_GEMINI_MODEL')||'').trim());
    return {status:enabled&&keyPresent&&modelValid?'PASS':'WARN',enabled,keyPresent,modelValid,liveGeminiTest:false};
  });
  add('09_DEPLOYED_WEBAPP_GET',()=>{
    const r=UrlFetchApp.fetch(url,{method:'get',muteHttpExceptions:true,followRedirects:true}),http=r.getResponseCode(),body=r.getContentText();
    let data;try{data=JSON.parse(body);}catch(e){return {status:'FAIL',http,code:/already been declared|SyntaxError/i.test(body)?'DEPLOYED_SYNTAX_ERROR':'NOT_JSON_OR_ACCESS_PAGE'};}
    const ok=http===200&&validHealth(data);
    return {status:ok&&data.data.authMode==='EPS_PERSONNEL'?'PASS':'FAIL',http,code:ok?'JSON_OK':'SERVICE_MISMATCH',authMode:ok?data.data.authMode:'UNKNOWN',version:ok?data.data.version:'UNKNOWN',healthFieldsMatchEditor:!!(ok&&local&&JSON.stringify(data.data)===JSON.stringify(local.data))};
  });
  const count={PASS:0,WARN:0,FAIL:0};checks.forEach(c=>count[c.status]++);
  const result={version:'EPS_STARTUP_DIAG_V1',result:count.FAIL?'NOT_PASS':count.WARN?'PASS_WITH_WARNINGS':'PASS',readOnly:true,ms:Date.now()-started,count,checks,limits:'No real login, no Gemini call, no browser CORS test. Health fields do not prove identical deployed code.'};
  console.log(JSON.stringify(result,null,2));return result;
}
