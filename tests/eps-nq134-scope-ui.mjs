import assert from 'node:assert/strict';
import {scopeModel,summarizeScope,suggestedExclusions,openNq134Scope} from '../assets/eps-nq134-scope.mjs';
import {model,officeScope} from '../assets/dieu-hanh-2027.js';
const month='2027-01',rows=[
 ['a','GV biên chế','GV','Toán','', 'HTXSNV'],
 ['h','GV hợp đồng','GV','Toán','Giáo viên hợp đồng lao động',''],
 ['b','Bảo vệ','NV','Văn phòng','Bảo vệ / phục vụ / tạp vụ','HTTNV'],
 ['c','Phục vụ','NV','Văn phòng','Bảo vệ / phục vụ / tạp vụ',''],
 ['v','Văn thư','NV','Văn phòng','',''],
 ['q','BGH','CBQL','Ban Giám hiệu','','']
].map(([id,name,group,unit,suggested,classification])=>({id,name,group,unit,suggested,classification,position:name,contractLabel:'',employment:'WORKING',contract:'UNKNOWN',account:'MATCHED',reportState:group==='CBQL'?'SEPARATE_AUTHORITY':classification?'REVIEWED':'MISSING'}));
const data={version:'EPS-NQ134-SCOPE-1',month,roster:'hash',revision:'',excluded:[],official:false,rows};
const m=scopeModel(data,month);
assert.equal(summarizeScope(m.rows,m.excluded).total.selected,6);
const excluded=suggestedExclusions(m.rows);
assert.deepEqual([...excluded].sort(),['b','c','h']);
assert.equal(summarizeScope(m.rows,excluded).total.selected,3);
assert.equal(summarizeScope(m.rows,excluded).total.classes.HTTNV,0);
assert.equal(m.rows.length,6);
assert.throws(()=>scopeModel({...data,excluded:['unknown']},month));
const pop={scope:'SCHOOL',official:false,groups:[{group:'NV',unit:'Văn phòng',active:3},{group:'GV',unit:'Toán',active:2},{group:'CBQL',unit:'Ban Giám hiệu',active:1}]};
assert.equal(model(rows,pop).find(t=>t.group==='NV').people.length,3);
assert.equal(officeScope(rows,[]).people.length,6);
class Node{constructor(tag,text='',cls=''){this.tag=tag;this.textContent=text;this.className=cls;this.children=[];this.dataset={};this.value='';this.hidden=false;this.attributes={};this.inert=false;}append(...xs){this.children.push(...xs);if(this.tag==='select'&&this.children.length===1)this.value=xs[0].value;}replaceChildren(...xs){this.children=xs;}setAttribute(k,v){this.attributes[k]=v;}}
const panel=new Node('section'),internal=new Node('section'),calls=[];
const flatten=n=>[n,...n.children.flatMap(flatten)];
const call=async(action,p)=>{calls.push([action,p]);return action==='getNq134Scope'?data:{...data,excluded:p.excluded,revision:'rev1',at:'today'}};
await openNq134Scope(panel,internal,{month,el:(...a)=>new Node(...a),current:()=>true,call,confirm:async()=>true,errorText:e=>e.message});
let boxes=flatten(panel).filter(n=>n.type==='checkbox');
assert.equal(boxes.length,6);assert.ok(boxes.every(n=>n.checked));
let action=t=>flatten(panel).find(n=>n.tag==='button'&&n.textContent===t);
action('Bỏ chọn nhóm gợi ý').onclick();boxes=flatten(panel).filter(n=>n.type==='checkbox');assert.equal(boxes.filter(n=>!n.checked).length,3);
assert.ok(flatten(internal).some(n=>n.textContent.includes('6 người')));
await action('Lưu danh sách đối chiếu tháng').onclick();assert.equal(calls[1][0],'saveNq134Scope');assert.deepEqual(calls[1][1].excluded.sort(),['b','c','h']);
action('Chọn lại tất cả').onclick();assert.ok(flatten(panel).filter(n=>n.type==='checkbox').every(n=>n.checked));
console.log('PASS: UI model+mock DOM: all default, suggested bulk exclusion, separate unfiltered internal directory, persist excluded IDs, reset; internal planner includes all office staff.');
