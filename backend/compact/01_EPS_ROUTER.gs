/** EPS | 01_EPS_ROUTER.gs • EPS_PERF_V1 • 2027
 * JSON POST for private operations. Read dispatch is parallel. Mutations use nqLock_.
 */
function nqOut_(ok,data,code){
  return ContentService.createTextOutput(JSON.stringify(ok?{ok:true,data}:{ok:false,code})).setMimeType(ContentService.MimeType.JSON);
}
function doGet(){
  return nqOut_(true,{service:'HVA-NQ52',systemName:'EPS',databaseNameCompatibility:'EPS_ALIAS_V1',loginPerformanceVersion:typeof epsPwdDerive_==='function'?'EPS_KDF_BATCH_V1':null,assignmentReadVersion:typeof EPS_ASSIGNMENT_READ_VERSION==='undefined'?null:EPS_ASSIGNMENT_READ_VERSION,readCacheVersion:typeof EPS_READ_CACHE_VERSION==='undefined'?null:EPS_READ_CACHE_VERSION,planVersion:typeof epsPlanStore27_==='function'?'EPS_PLAN_2027_V1':null,scenarioVersion:typeof EPS_SCENARIO_VERSION_==='undefined'?null:EPS_SCENARIO_VERSION_,nq134ScopeVersion:typeof EPS_NQ134_SCOPE_VERSION_==='undefined'?null:EPS_NQ134_SCOPE_VERSION_,version:'0.2.2',stage:'DEVELOPMENT',assessmentDraftVersion:typeof NQ52_QD32_DRAFT_VERSION==='undefined'?null:NQ52_QD32_DRAFT_VERSION,monthlyDraftVersion:typeof NQ52_MONTHLY_DRAFT_VERSION==='undefined'?null:NQ52_MONTHLY_DRAFT_VERSION,leadershipVersion:typeof NQ52_LEADERSHIP_VERSION==='undefined'?null:NQ52_LEADERSHIP_VERSION,authMode:epsAuthMode_()});
}
function nqThrottleLogin_(p){
  const name=typeof p.username==='string'?p.username.trim().toLowerCase().slice(0,100):'';
  if(!name)nqError_('INVALID_CREDENTIALS');
  // Best-effort pilot throttle, per account plus global. Not production abuse protection.
  const key='nq52login:'+nqDigest_(name), globalKey='nq52login:global';
  const lock=LockService.getScriptLock();if(!lock.tryLock(5000))nqError_('BUSY');
  try{
    const cache=CacheService.getScriptCache(), vals=cache.getAll([key,globalKey]);
    const n=Number(vals[key]||0), global=Number(vals[globalKey]||0);
    if(n>=5||global>=30)nqError_('TRY_LATER');
    const next={};next[key]=String(n+1);next[globalKey]=String(global+1);
    cache.putAll(next,300);
  }finally{lock.releaseLock();}
}
const EPS_READ_ACTIONS_=Object.freeze({
  me:true,
  assessmentProfile:true,
  pilotReviewInfo:true,
  listPeople:true,
  listTasks:true,
  listAssignmentDrafts:true,
  listCarryProposals:true,
  listReports:true,
  listMeetings:true,
  listHistory:true,
  getHistoryPeriod:true,
  getHistoryPeoplePeriod:true,
  getMonthlySummary:true,
  getTeamUnits:true,
  getTeamReview:true,
  getPlan2027:true,
  getNq134Scope:true,
  simulatePolicy2027:true,
  getPolicyScenarios2027:true,
  getPolicyScenario2027:true
});
function epsDispatchRead_(u,action,p){
  switch(action){
    case 'me':return nqPublic_(u);
    case 'assessmentProfile':if(typeof nqFormProfile_!=='function')nqError_('CONFIG_REQUIRED');return nqFormProfile_(u);
    case 'pilotReviewInfo':if(typeof nqPilotReviewInfo_!=='function')nqError_('CONFIG_REQUIRED');return nqPilotReviewInfo_(u,p);
    case 'listPeople':return nqListPeople_(u);
    case 'listTasks':return nqListRecords_(u,p,'NQ52_TASKS');
    case 'listAssignmentDrafts':return epsAssignmentDraftList_(u,p);
    case 'listCarryProposals':return epsCarryProposals_(u,p);
    case 'listReports':return nqListRecords_(u,p,'NQ52_REPORTS');
    case 'listMeetings':return nqListMeetings_(u,p);
    case 'listHistory':return nqListRecords_(u,p,'NQ52_HISTORY');
    case 'getHistoryPeriod':return nqHistoryPeriod_(u,p);
    case 'getHistoryPeoplePeriod':return epsHistoryPeoplePeriod_(u,p);
    case 'getMonthlySummary':return nqSummary_(u,p);
    case 'getTeamUnits':return epsTeamUnits_(u,p);
    case 'getTeamReview':return epsTeamInfo_(u,p);
    case 'getPlan2027':return epsPlanStore27_(u,p,false);
    case 'getNq134Scope':return epsNq134Scope_(u,p,false);
    case 'simulatePolicy2027':return epsScenarioSimulate_(u,p);
    case 'getPolicyScenarios2027':return epsScenarioList_(u,p);
    case 'getPolicyScenario2027':return epsScenarioGet_(u,p);
    default:nqError_('UNKNOWN_ACTION');
  }
}
function epsDispatchWrite_(u,action,p){
  switch(action){
    case 'saveLeadershipDraft':if(typeof nqLeadershipDraft_!=='function')nqError_('CONFIG_REQUIRED');return nqLeadershipDraft_(u,p);
    case 'pilotReview':if(typeof nqPilotReview_!=='function')nqError_('CONFIG_REQUIRED');return nqPilotReview_(u,p);
    case 'assignTask':return nqAssign_(u,p);
    case 'assignTaskBatch':return epsAssignBatch_(u,p);
    case 'saveAssignmentDraft':return epsAssignmentDraftSave_(u,p);
    case 'acceptTask':return nqAcceptTask_(u,p);
    case 'saveTaskResult':return nqTaskResult_(u,p);
    case 'saveReportDraft':return nqReportDraft_(u,p);
    case 'saveMonthlyReportDraft':if(typeof nqSaveMonthlyDraft_!=='function')nqError_('CONFIG_REQUIRED');return nqSaveMonthlyDraft_(u,p);
    case 'submitReport':nqError_('OFFICIAL_SUBMISSION_LOCKED');
    case 'reviewReport':return nqReview_(u,p);
    case 'createMeetingDraft':return nqCreateMeeting_(u,p);
    case 'importHistory':return nqImportHistory_(u,p);
    case 'savePlan2027':return epsPlanStore27_(u,p,true);
    case 'saveNq134Scope':return epsNq134Scope_(u,p,true);
    case 'savePolicyScenario2027':return epsScenarioSave_(u,p);
    case 'proposePolicy2027':return epsScenarioTransition_(u,p,'PROPOSED');
    case 'approvePolicySimulation2027':return epsScenarioTransition_(u,p,'APPROVED_SIMULATION');
    case 'approvePolicy2027':epsScenarioRequireBGH_(u);nqError_('OFFICIAL_SUBMISSION_LOCKED');
    case 'saveTeamProposal':return epsTeamSave_(u,p);
    case 'submitInternalSelf':return epsInternalSubmitSelf_(u,p);
    default:nqError_('UNKNOWN_ACTION');
  }
}
function doPost(e){
  try{
    const raw=e&&e.postData&&e.postData.contents;
    if(typeof raw!=='string'||raw.length>65000)nqError_('INVALID_REQUEST');
    let p;try{p=JSON.parse(raw);}catch(_){nqError_('INVALID_REQUEST');}
    if(!p||typeof p!=='object'||Array.isArray(p))nqError_('INVALID_REQUEST');
    const action=nqText_(p.action,50,true);
    if(action==='getLoginPasswordMode'){if(epsAuthMode_()!=='EPS_PERSONNEL')nqError_('CONFIG_REQUIRED');const username=nqText_(p.username,80,true).toLowerCase(),cache=CacheService.getScriptCache(),key='EPS_MODE:'+nqDigest_(username),n=Number(cache.get(key)||0);if(n>=20)nqError_('TRY_LATER');cache.put(key,String(n+1),60);return nqOut_(true,epsPasswordMode_({username}));}
    if(action==='login'){nqThrottleLogin_(p);return nqOut_(true,nqLogin_(p));}
    if(action==='changePassword'){nqThrottleLogin_({username:'password:'+nqDigest_(String(p.token||''))});return nqOut_(true,nqChangePassword_(p));}
    if(action==='logout')return nqOut_(true,nqLogout_(p));
    if(action==='generateTeamAIDraft')return nqOut_(true,epsTeamAi_(p));
    if(Object.prototype.hasOwnProperty.call(EPS_READ_ACTIONS_,action)){
      const u=nqAuth_(p.token,false);
      return nqOut_(true,epsDispatchRead_(u,action,p));
    }
    return nqOut_(true,nqLock_(()=>{
      const u=nqAuth_(p.token,false);
      return epsDispatchWrite_(u,action,p);
    }));
  }catch(err){
    // No request body, credentials, tokens, or stack trace in client responses/logs.
    const code=String(err&&err.message||'');
    const allowed=['INVALID_REQUEST','INVALID_INPUT','INVALID_CREDENTIALS','RECOVERY_REQUIRED','AUTH_REQUIRED','PASSWORD_CHANGE_REQUIRED','PASSWORD_POLICY','PASSWORD_CHANGE_FAILED','TRY_LATER','BUSY','CONFIG_REQUIRED','SCHEMA_MISMATCH','SETUP_REQUIRED','FORBIDDEN','NOT_FOUND','INVALID_MONTH','INVALID_DATE','INVALID_STATE','INVALID_CATEGORY','INVALID_RESULT','INVALID_CLASS','INVALID_MODE','INVALID_PARTICIPANTS','TARGET_NOT_ACTIVE','HISTORICAL_TASK_REQUIRES_SOURCE','REPORT_ALREADY_SUBMITTED','DUPLICATE_TASK','REPORT_LOCKED','INCOMPLETE_REPORT','TASK_RESULTS_INCOMPLETE','MISSING_TASK_SOURCE','REPORT_TOO_LARGE','DUPLICATE_HISTORY','OFFICIAL_SUBMISSION_LOCKED','AI_DISABLED','AI_NETWORK','AI_QUOTA','AI_AUTH','AI_UNAVAILABLE','AI_BAD_RESPONSE','UNKNOWN_ACTION'];
    return nqOut_(false,null,allowed.includes(code)?code:'SERVER_ERROR');
  }
}

// ===== END SOURCE: 01_ROUTER.gs =====
