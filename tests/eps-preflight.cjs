// EPS | Preflight source checks. No network, credentials or real data.
// Run from repository root: node tests/eps-preflight.cjs
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root,p),'utf8');
const gs = fs.readdirSync(path.join(root,'backend/compact')).filter(f=>f.endsWith('.gs')).sort().map(f=>'backend/compact/'+f);
const required = ['00_EPS_CORE','01_EPS_ROUTER','02_EPS_NHAN_SU_AUTH','03_EPS_NGHIEP_VU','04_EPS_DANH_GIA','05_EPS_TRO_LY_AI','06_EPS_CHAN_DOAN'].map(f=>'backend/compact/'+f+'.gs');
const js = fs.readdirSync(path.join(root,'assets')).filter(f=>f.endsWith('.js')).sort().map(f=>'assets/'+f);
const html = ['index.html','TuBaoCao.html','NQ52_CuocHop.html'];
const checks=[];
function check(label,fn){try{fn();checks.push({label,pass:true});}catch(e){checks.push({label,pass:false,error:e.message});}}
function moduleSyntax(source){
 const r=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8',timeout:10000});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error((r.stderr||'Module syntax check failed').slice(0,1000));
}
check('Required compact modules',()=>{for(const f of required)if(!gs.includes(f))throw Error('Missing '+f);});
for(const f of gs)check('Syntax '+f,()=>{new Function(read(f));});
check('Combined compact backend syntax',()=>{new Function(gs.map(read).join('\n;\n'));});
check('Duplicate top-level named function declarations (standard declaration form)',()=>{
 const found=new Map();
 for(const f of gs)for(const m of read(f).matchAll(/^function\s+([A-Za-z_$][\w$]*)\s*\(/gm)){
  const name=m[1];if(found.has(name))throw Error(name+' in '+found.get(name)+' and '+f);found.set(name,f);
 }
});
check('Official submission remains explicitly locked',()=>{
 if(!/case\s*['"]submitReport['"]\s*:\s*nqError_\(['"]OFFICIAL_SUBMISSION_LOCKED['"]\)/.test(read('backend/compact/01_EPS_ROUTER.gs')))throw Error('Review official submission lock before changing this test');
});
for(const f of js)check('Module syntax '+f,()=>moduleSyntax(read(f)));
for(const f of html)check('Inline JavaScript syntax '+f,()=>{
 const s=read(f);let count=0;
 for(const m of s.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(/\bsrc\s*=/.test(m[1]))continue;
  const type=m[1].match(/\btype\s*=\s*["']([^"']+)["']/i);
  const t=type?type[1].toLowerCase():'';
  if(t&&!['text/javascript','application/javascript','module'].includes(t))continue;
  if(m[2].trim()){if(t==='module')moduleSyntax(m[2]);else new Function(m[2]);count++;}
 }
 if(!count&&f!=='TuBaoCao.html')throw Error('No inline JavaScript detected; update check for intentional structure changes');
});
check('Credential derivation exact equivalence (synthetic)',()=>{const r=spawnSync(process.execPath,[path.join(root,'tests/eps-login-speed.cjs')],{encoding:'utf8',timeout:30000});if(r.error)throw r.error;if(r.status!==0)throw Error((r.stderr||'Credential regression failed').slice(0,1000));});
check('Assignment UI selects individual tasks and preserves other drafts',()=>{const r=spawnSync(process.execPath,[path.join(root,'tests/eps-assignment-ui.cjs')],{encoding:'utf8',timeout:10000});if(r.error)throw r.error;if(r.status!==0)throw Error((r.stderr||'Assignment UI regression failed').slice(0,1000));});
check('Assignment record list authorization and bounded personnel reads',()=>{const r=spawnSync(process.execPath,[path.join(root,'tests/eps-assignment-read-speed.cjs')],{encoding:'utf8',timeout:10000});if(r.error)throw r.error;if(r.status!==0)throw Error((r.stderr||'Assignment record list regression failed').slice(0,1000));});
const pass=checks.filter(c=>c.pass).length;
console.log(JSON.stringify({pass,total:checks.length,checks,realDatabaseWrites:0},null,2));
if(pass!==checks.length)process.exitCode=1;
