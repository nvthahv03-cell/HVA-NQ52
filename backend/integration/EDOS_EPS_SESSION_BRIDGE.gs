/** EDOS -> EPS session validation, staging, based on EDOS Core supplied 07/12/2026.
 * Add this file to EDOS only; router POST routes below. No password or role replication.
 * Gate EDOS_EPS_BRIDGE_ENABLED=1 only after reviewing the running Core.
 */
function edosEpsBridge_(action,p){
  const enabled=PropertiesService.getScriptProperties().getProperty('EDOS_EPS_BRIDGE_ENABLED')==='1';
  const ready=enabled&&typeof nvsActor_==='function'&&typeof nvsPwdFind_==='function'&&typeof hvaGetSheetNhanSu_==='function';
  const fail=()=>hvaJSON_({ok:false,success:false,code:'AUTH_REQUIRED'});
  if(action==='epsAuthHealth')return hvaJSON_({ok:true,success:true,version:'EDOS-EPS-SESSION-1',ready:ready===true});
  if(!ready||action!=='epsValidateSession')return fail();
  try{
    const token=String(p&&p.sessionToken||'');
    if(!/^[0-9a-f-]{72}$/i.test(token))return fail();
    const actor=nvsActor_({sessionToken:token});
    if(!actor||actor.isTest===true||!actor.username||actor.passwordVersion===undefined)return fail();
    const username=String(actor.username).trim().toLowerCase();
    if(!username||/^test_/.test(username))return fail();
    // Require unique current personnel account and explicitly working status; no password columns read.
    const sh=hvaGetSheetNhanSu_(),last=sh.getLastRow(),width=sh.getLastColumn();
    if(last<7)return fail();
    const h=sh.getRange(6,1,1,width).getDisplayValues()[0].map(x=>String(x||'').trim().toLowerCase());
    const u=h.map((x,i)=>['tên đăng nhập','username'].includes(x)?i+1:0).filter(Boolean);
    const st=h.map((x,i)=>x==='trạng thái'?i+1:0).filter(Boolean);
    if(u.length!==1||st.length!==1)return fail();
    const users=sh.getRange(7,u[0],last-6,1).getDisplayValues(),statuses=sh.getRange(7,st[0],last-6,1).getDisplayValues();
    const matches=users.map((x,i)=>String(x[0]).trim().toLowerCase()===username?i:-1).filter(i=>i>=0);
    if(matches.length!==1||!['đang làm việc','đang công tác','active'].includes(String(statuses[matches[0]][0]).trim().toLowerCase()))return fail();
    const current=nvsPwdFind_(username).record,version=current?String(current.version):'0';
    if(String(actor.passwordVersion)!==version)return fail();
    return hvaJSON_({ok:true,success:true,version:'EDOS-EPS-SESSION-1',username,mustChange:!current});
  }catch(_){return fail();}
}
