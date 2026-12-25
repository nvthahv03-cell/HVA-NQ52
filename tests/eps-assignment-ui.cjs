// UI regression with synthetic DOM and API; no browser credentials or live writes.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const a=src.indexOf('function assignmentWorkspace('),b=src.indexOf('function nqTaskTiming(',a);
assert(a>=0&&b>a);
const bankStart=src.indexOf('const EPS_B_FAMILIES='),bankEnd=src.indexOf('function control(',bankStart);assert(bankStart>=0&&bankEnd>bankStart);
const bankCode=src.slice(bankStart,bankEnd);
class Node{
 constructor(tag,text='',cls=''){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];this.style={};this.attributes={};this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.classList={add(){},toggle(){}};this.listeners={};}
 append(...xs){for(const x of xs){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(n=>n!==x);x.parentElement=this;this.children.push(x);}}
 prepend(x){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(n=>n!==x);x.parentElement=this;this.children.unshift(x);}
 insertBefore(x,ref){if(x.parentElement)x.parentElement.children=x.parentElement.children.filter(n=>n!==x);const i=this.children.indexOf(ref);assert(i>=0);x.parentElement=this;this.children.splice(i,0,x);}
 get options(){return this.children.filter(n=>n.tag==='option');}
 focus(){}
 replaceChildren(...xs){for(const x of this.children)x.parentElement=null;this.children=[];this.append(...xs);}
 setAttribute(k,v){this.attributes[k]=v;}
 addEventListener(k,v){this.listeners[k]=v;}
 scrollIntoView(){this.scrolled=true;}
}
const root=new Node('root'),fields={},status=new Node('p'),calls=[],alerts=[],confirmations=[];
const el=(t,s,c)=>new Node(t,s,c),localCard=(p,s)=>{const n=el('section',s);p.append(n);return n;};
function field(p,label,key,value='',options=null){const wrap=el('label',label),n=el(options?'select':'textarea');if(options)for(const [v,t] of options){const o=el('option',t);o.value=v;n.append(o);}n.value=value;fields[key]=n;wrap.append(n);p.append(wrap);return n;}
const actionButton=(p,t,fn)=>{const n=el('button',t);n.onclick=fn;p.append(n);return n;};
const api=async(action,params)=>{calls.push({action,params:JSON.parse(JSON.stringify(params))});if(action==='saveAssignmentDraft')return {revision:'r'+calls.length};if(action==='assignTaskBatch')return {created:params.items.length,already:0,items:params.items.map((x,i)=>({id:'T'+i,userId:params.userId,state:'ASSIGNED',data:x}))};throw Error(action);};
const document={createElement:t=>new Node(t)};
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim(),order=(p,unit)=>unit?p.filter(x=>x.unit===unit):p;
const workspace=new Function('el','localCard','formField','control','epsRecipientFold','epsRecipientOrder','actionButton','document','$','api','workError','epsConfirm','epsAlert','loadModule','stateLabels',bankCode+'\n'+src.slice(a,b)+'\nreturn assignmentWorkspace;')(el,localCard,field,field,fold,order,actionButton,document,()=>status,api,e=>String(e.message),m=>{confirmations.push(m);return true;},m=>{alerts.push(m);},async()=>{},{ASSIGNED:'Đã giao'});
const month=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit'}).format(new Date()).slice(0,7);
const people=[{id:'1',name:'GV THU NGHIEM 1',unit:'Toan',group:'GV',assignmentReady:true,personnelReady:true,position:'GV',assignmentBasis:'Synthetic',teachingAssignment:'Kế hoạch dạy học thử nghiệm'},{id:'2',name:'GV THU NGHIEM 2',unit:'Toan',group:'GV',assignmentReady:true,personnelReady:true,position:'GV',assignmentBasis:'Synthetic',teachingAssignment:'Kế hoạch dạy học thử nghiệm'}],rows=[];
workspace(root,people,rows,{roles:['TTCM'],unit:'Toan'},month,{},()=>true,'synthetic-token',[],[],true);
function walk(n){return [n,...n.children.flatMap(walk)];}
const all=()=>walk(root),find=(f)=>{const x=all().find(f);assert(x,'element missing');return x;},button=t=>find(n=>n.tag==='button'&&n.textContent===t);
(async()=>{
 const feedback=()=>find(n=>n.className==='eps-assignment-feedback');
 const composer=find(n=>n.className==='eps-assignment-composer'),nav=find(n=>n.className==='eps-assignment-viewbar');
 const byView=prefix=>nav.children.find(n=>n.textContent.startsWith(prefix));
 assert.equal(composer.hidden,false);assert.equal(byView('Soạn nhiệm vụ').attributes['aria-pressed'],'true');assert(src.includes('@container (max-width:800px)'));assert(src.includes('minmax(0,1.36fr) minmax(0,1fr)'));
 assert.equal(find(n=>n.className==='eps-compose-grid').children.length,2);
 assert.equal(find(n=>n.className==='eps-draft-list').parentElement.hidden,true);
 byView('Bản nháp').onclick();assert.equal(composer.hidden,true);assert.equal(find(n=>n.className==='eps-draft-list').parentElement.hidden,false);
 byView('Đã phát hành').onclick();assert.equal(byView('Đã phát hành').attributes['aria-pressed'],'true');
 byView('Soạn nhiệm vụ').onclick();assert.equal(composer.hidden,false);

 const toolbar=find(n=>n.className==='eps-assignment-actions');
 assert.equal(toolbar.children.length,4);
 assert(toolbar.children[1].className.includes('eps-action-save'));assert(toolbar.children[2].className.includes('eps-action-saveall'));assert(toolbar.children[3].className.includes('eps-action-publish'));
 assert(src.includes('gap:12px;margin:18px'));
 await button('Phát hành nhiệm vụ đã chọn').onclick();assert.equal(feedback().attributes['data-state'],'warning');assert.equal(calls.length,0);
 await button('Lưu bản nháp vừa thay đổi').onclick();assert.equal(feedback().attributes['data-state'],'warning');assert.equal(calls.length,0);
 find(n=>n.attributes['aria-label']==='+ Giao nhiệm vụ nhóm B').onclick();
 // Exercise the real bank, filtering, auto-fill and source-of-task fields.
 assert.equal(fields.template.options.length,40);
 fields.taskSubject.value='all';fields.taskSubject.onchange();assert.equal(fields.template.options.length,64);
 fields.taskFamily.value='B08';fields.taskFamily.onchange();assert.equal(fields.template.options.length,29);
 fields.taskSubject.value='math';fields.taskSubject.onchange();assert.equal(fields.template.options.length,5);
 const pick=fields.template.options[1];fields.template.value=pick.value;await fields.template.onchange();
 assert(fields.title.value&&fields.deliverable.value&&fields.acceptance.value);
 assert(pick.textContent.includes(fields.title.value));
 fields.taskOrigin.value='proposed';fields.taskOrigin.onchange();assert.equal(fields.source.attributes['aria-required'],'true');
 fields.taskOrigin.value='direct';fields.taskOrigin.onchange();assert.equal(fields.source.attributes['aria-required'],'false');
 fields.template.value='';await fields.template.onchange();

 fields.title.value='Synthetic B only';fields.deliverable.value='Test deliverable';fields.acceptance.value='Test criteria';find(n=>n.tag==='label'&&n.textContent==='Hạn hoàn thành / mốc tháng *').children[0].value=month+'-20';
 const recipient=find(n=>n.attributes['aria-label']==='Chọn GV THU NGHIEM 1 - Toan');recipient.checked=true;recipient.listeners.change();
 await button('Thêm vào phương án').onclick();
 assert.equal(composer.hidden,true);assert.equal(byView('Bản nháp').attributes['aria-pressed'],'true');
 const opened=find(n=>n.tag==='details'&&n.children[0]?.textContent.includes('GV THU NGHIEM 1'));assert(opened.open);
 assert(opened.children.some(n=>n.className.includes('eps-task-new')));
 assert(find(n=>n.className==='eps-task-selection').textContent.startsWith('Đã chọn phát hành: 0'));
 const operation=button('Lưu bản nháp vừa thay đổi').onclick();assert.equal(feedback().attributes['data-state'],'busy');assert(toolbar.children.slice(1).every(b=>b.disabled));await operation;assert.equal(feedback().attributes['data-state'],'success');assert(toolbar.children.slice(1).every(b=>!b.disabled));
 assert.equal(calls.length,1);assert.equal(calls[0].params.userId,'1');assert(calls[0].params.items.some(x=>x.category==='A'));assert(calls[0].params.items.some(x=>x.category==='B'));
 const bx=find(n=>n.attributes['aria-label']==='Chọn giao Synthetic B only cho GV THU NGHIEM 1');bx.checked=true;bx.onchange();
 assert(find(n=>n.className==='eps-task-selection').textContent.startsWith('Đã chọn phát hành: 1'));
 await button('Phát hành nhiệm vụ đã chọn').onclick();
 assert.equal(calls.length,3);assert.equal(calls[1].action,'saveAssignmentDraft');assert(calls[1].params.items.some(x=>x.category==='A'));
 assert.equal(calls[2].action,'assignTaskBatch');assert.equal(calls[2].params.items.length,1);assert.equal(calls[2].params.items[0].category,'B');assert.equal(calls[2].params.userId,'1');
 assert.equal(feedback().attributes['data-state'],'success');assert(feedback().textContent.includes('Đã phát hành 1 nhiệm vụ'));assert.equal(rows.length,1);assert.equal(rows[0].data.category,'B');assert(confirmations[0].includes('đúng 1 nhiệm vụ'));
 assert(all().some(n=>n.attributes['aria-label']==='Chọn giao Thực hiện kế hoạch dạy học cho GV THU NGHIEM 1'));assert.equal(alerts.length,0);assert.equal(byView('Đã phát hành').textContent,'Đã phát hành (1)');
 assert(find(n=>n.className==='eps-task-selection').textContent.startsWith('Đã chọn phát hành: 0'));
 const blocked=new Node('root');workspace(blocked,people,[],{roles:['TTCM'],unit:'Toan'},month,{},()=>true,'synthetic-token',[],[],false,Error('UNKNOWN_ACTION'));const blockedNodes=walk(blocked);assert(blockedNodes.find(n=>n.className==='eps-draft-gate').hidden===false);const bf=walk(blocked).find(n=>n.className==='eps-assignment-feedback');assert.equal(bf.attributes['data-state'],'error');assert(bf.textContent.includes('UNKNOWN_ACTION'));const bs=walk(blocked).find(n=>n.tag==='button'&&n.textContent==='Lưu bản nháp vừa thay đổi');await bs.onclick();assert.equal(bf.attributes['data-state'],'error');assert.equal(calls.length,3);
 console.log(JSON.stringify({status:'PASS',scenarios:['three views, two-column composer, distinct actions, contextual feedback','63 real B templates, subject/category filters, auto-fill, proposal basis','busy and success locally','publish only B and retain A','blocked Backend visible without writing'],realDatabaseWrites:0}));
})().catch(e=>{console.error(e);process.exitCode=1;});

