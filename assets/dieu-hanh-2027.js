// Internal planning only. Never convert history, proposals or quotas into decisions.
import {openPolicySimulator} from './eps-policy-simulator.mjs?v=4';
const times=Array.from({length:12},(_,m)=>'2027-'+String(m+1).padStart(2,'0'));
const tags=times.map(t=>'T'+t.slice(-2)),sum=a=>a.reduce((x,y)=>x+y,0);
const summer=(p,m)=>p.group==='GV'&&(m===5||m===6);
const labels={HTXSNV:'XS',HTTNV:'Tốt',HTNV:'HT',KHTNV:'KHT'};
const options=['Theo danh mục','Không xét','Điều động hè','Dự kiến dưới Tốt','Điều động • dưới Tốt','Nghỉ không lương','Điều động ngoài diện xét'];
const key=p=>JSON.stringify([p.group,p.unit]);
const office=p=>p.group==='NV'&&p.unit==='Văn phòng';
export function excludedOffice(p){
 const job=String(p.subject||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
 return office(p)&&/^(?:nhan vien )?(bao ve|tap vu)$/.test(job);
}
export function model(people,pop,directory=people){
 const jobs=new Map(directory.map(p=>[String(p.id),p]));

 if(pop?.scope!=='SCHOOL'||pop.official!==false||!pop.groups?.length)throw Error('scope');
 const units=pop.groups.map(g=>({...g,people:[],name:g.unit||'Chưa xác định'})).sort((a,b)=>a.name.localeCompare(b.name,'vi'));
 const byKey=new Map(units.map(t=>[key(t),t])),ids=new Set();
 if(byKey.size!==units.length)throw Error('duplicate');
 for(const p of people){
  if(!['GV','NV'].includes(p.group))continue;
  const t=byKey.get(key(p));
  if(!p.id||ids.has(p.id)||!t)throw Error('directory');
  ids.add(p.id);
  if(office(p)){
   const info=p.subject?p:jobs.get(String(p.id));
   if(!info||!office(info)||!String(info.subject||'').trim())throw Error('office-job');
   if(excludedOffice(info)){t.excluded=(t.excluded||0)+1;continue}
  }
  t.people.push(p);
 }
 for(const t of units){
  if(office(t)){
   t.excluded=t.excluded||t.excludedCount||0;
   if(t.active===t.people.length+t.excluded)t.active=t.people.length;
  }
  if(!Number.isInteger(t.active)||t.active<0||!['CBQL','GV','NV'].includes(t.group)||t.group!=='CBQL'&&t.people.length!==t.active)throw Error('count');
  t.people.sort((a,b)=>a.name.localeCompare(b.name,'vi'));
 }
 return units;
}
const standard={from:1,to:12,rate:20,scope:'group',method:'carry',small:'pending',summer:'assigned',basis:'Mặc định mô phỏng • chưa xác nhận',groups:[]};
const policyAt=(versions,m)=>versions.slice().reverse().find(c=>c.from<=m+1&&c.to>=m+1)||standard;
const maxXS=(n,r)=>Math.floor(n*r/(100+r));
const category=(t,c)=>t.group==='GV'?'GV '+(new Map(c.groups).get(t.unit)??(c.groups.length?'? '+t.unit:1)):t.group==='CBQL'?'PHT':'NV '+t.name;
export function compute(units,changes,versions=[]){
 const k=units.length,carry=Array(k).fill(0);
 let prior=null;
 return times.map((time,m)=>{
  const c=policyAt(versions,m),r=c.rate,d=100+r;
  if(c!==prior||c.method==='monthly')carry.fill(0);
  prior=c;
  const size=units.map(t=>t.group==='CBQL'?Math.max(0,t.active-1):t.active);
  const e=units.map((t,i)=>t.group==='CBQL'?size[i]:t.people.filter(p=>{
   const v=changes.get(p.id)?.[m]||'0';
   return summer(p,m)?c.summer==='assigned'&&v==='2':v==='0';
  }).length);
  const limit=(n,total)=>c.small==='trial'&&total<5&&n>0?1:maxXS(n,r);
  const unit=e.map((n,i)=>limit(n,size[i])),pool=e.map(n=>maxXS(n,r));
  const groups=new Map();
  units.forEach((t,i)=>{
   const g=category(t,c);
   if(!groups.has(g))groups.set(g,[]);
   groups.get(g).push(i);
  });
  for(const indices of groups.values()){
   const total=sum(indices.map(i=>size[i])),n=sum(indices.map(i=>e[i]));
   const extra=limit(n,total)-sum(indices.map(i=>pool[i]));
   const ranked=indices.map((i,j)=>{
    const rem=e[i]*r%d;
    carry[i]+=rem;
    return {i,rem,score:carry[i]*(k+1)+(j+m)%indices.length};
   });
   ranked.filter(x=>x.rem).sort((a,b)=>b.score-a.score).slice(0,extra).forEach(({i})=>{pool[i]++;carry[i]-=d});
  }
  const cap=sum(pool),individual=sum(unit),school=maxXS(sum(e),r);
  return {time,e,unit,pool,cap,individual,school,c,groups};
 });
}

const describe=c=>[c.rate+'% XS / Tốt',c.scope==='group'?'Theo nhóm':'Theo tổ',c.method==='carry'?'Tích lũy ưu tiên':'Đặt lại mỗi tháng',({pending:'Dưới 5 chờ hướng dẫn',strict:'Áp trần thường',trial:'Thử ngoại lệ dưới 5'})[c.small],c.summer==='assigned'?'Hè theo điều động':'Bỏ tháng hè'].join(' • ');
const title=t=>t.group==='CBQL'?'PHT (giả định)':t.name;
export function planSheets(units,plan,mode,changes){
 const sheet=(name,rows)=>({name,freezeRow:1,widths:[34,...tags.map(()=>12),16],rows:rows.map((r,i)=>i?r:r.map(v=>({v,s:3})))});
 const series=(name,a)=>[name,...a,sum(a)];
 const tabs=[sheet('So_sanh',[['Mô phỏng 2027',...tags,'Lượt'],series('PA1 • Theo nhóm',plan.map(p=>p.cap)),series('PA2 • Theo tổ',plan.map(p=>p.individual)),series('Chênh lệch',plan.map(p=>p.cap-p.individual)),['Phương án đang xem',mode==='pool'?'PA1':'PA2'],['Dữ liệu tham khảo, chưa phê duyệt']])];
 for(const [field,name] of [['pool','PA1'],['unit','PA2'],['e','So_nguoi']]){
  const rows=[['Tổ / bộ phận',...tags,'Lượt'],...units.map((t,i)=>series(title(t),plan.map(p=>p[field][i])))];
  rows.push(['Tổng',...Array.from({length:13},(_,i)=>{const c=String.fromCharCode(66+i);return {f:'SUM('+c+'2:'+c+rows.length+')',s:9}})]);
  tabs.push(sheet(name,rows));
 }
 const vp=units.find(office);
 if(vp)tabs[0].rows.push(['Văn phòng • diện xét',vp.active],['Loại bảo vệ và tạp vụ',vp.excluded||0]);
 const counts=[['Điều chỉnh theo tháng',...tags,'Lượt']];
 for(const t of units)for(let c=1;c<=6;c++){
  const a=tags.map((_,m)=>t.people.filter(p=>changes.get(p.id)?.[m]===String(c)).length);
  if(sum(a))counts.push(series(t.name+' • '+options[c],a));
 }
 tabs[0].rows.push(series('Theo cấu hình từng tháng',plan.map(a=>a.c.scope==='group'?a.cap:a.individual)),series('Trần chung tham khảo',plan.map(p=>p.school)),['Giả định tách 1 HT. PHT chờ xác nhận phạm vi.']);
 tabs.push(sheet('Chinh_sach',[['Tháng','Tỷ lệ','Cấu hình mô phỏng','Căn cứ','Phân nhóm','Kiểm tra'],...plan.map(p=>[p.time,p.c.rate+'%',describe(p.c),p.c.basis||'Bản thử',units.filter(t=>t.group==='GV').map(t=>t.name+' → '+category(t,p.c)).join(' • '),Math.max(p.cap,p.individual)>p.school?'Vượt trần chung':'Rà soát trước khi xét'])]));
 tabs.at(-1).widths=[14,12,92,50,95,28];
 tabs.push(sheet('Dieu_chinh',counts));return tabs;
}
export async function openPlan(host,{people,summary,month,user,call,current,el,build,confirm}){
 if(!user.roles.includes('BGH'))return;
 let units=[],persons=new Map();
 let shared=null,changes=new Map(),dirty=false,seq=0,history=null,team=null,warning='',busy=false,obsolete=false,simulator=null;
 host.replaceChildren();
 const add=(parent,tag,text='',cls='')=>{const n=el(tag,String(text),cls);parent.append(n);return n};
 const root=add(host,'details','','hv27');root.open=true;add(root,'summary','Điều hành 2027 • Chính sách, kế hoạch và đề xuất');
 const status=add(root,'p','Đang kiểm tra kế hoạch dùng chung…');status.setAttribute('role','status');
 const area=add(root,'div');area.hidden=true;
 const picks=add(area,'div','','hvgrid hv-choice-grid');
 const controls=add(area,'div','','hvtools');
 function select(parent,title,items,value){
  const label=add(parent,'label',title+' '),s=add(label,'select');s.setAttribute('aria-label',title);
  for(const [v,name] of items)add(s,'option',name).value=String(v);
  s.value=String(value);return s;
 }
 function button(t,fn){const b=add(controls,'button',t);b.type='button';b.onclick=fn;return b}
 const msel=select(picks,'Kỳ kế hoạch nội bộ',tags.map((t,i)=>[i,'Tháng '+String(i+1).padStart(2,'0')+'/2027']),Math.max(0,times.indexOf(month)));
 const scope=select(picks,'Tổ/bộ phận cần xem',[[-1,'Toàn trường']],-1);
 const mode=select(picks,'Phương án kế hoạch nội bộ',[['pool','Theo nhóm nhiệm vụ (PA1)'],['unit','Theo từng tổ (PA2)']],'pool');
 const save=button('Lưu kế hoạch chung',()=>persist(false));
 button('Tải lại kế hoạch',async()=>{if(busy||(dirty||trial||pendingForm)&&!await confirm('Tải lại sẽ bỏ các điều chỉnh chưa lưu. Tiếp tục?','Kế hoạch 2027'))return;await load()});
 button('Xuất Excel',()=>{
  const a=el('a','');a.href=URL.createObjectURL(build(planSheets(units,compute(units,changes,active()),mode.value,changes)));
  a.download='EPS_2027_'+(mode.value==='pool'?'PA1':'PA2')+(trial||dirty||!shared?'_mo_phong':'')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 });
 const policy=add(area,'details','','hvpolicy');
 add(policy,'summary','Thiết lập kế hoạch nội bộ (cũ) và lịch sử');
 add(policy,'p','Để đối chiếu đứt đuôi hoặc cộng phần lẻ thực tế qua tháng, dùng bảng So sánh phương án đánh giá 2027 bên dưới.');
 const access=add(policy,'p'),form=add(policy,'div','','hvgrid');
 const months=tags.map((v,i)=>[i+1,'Tháng '+String(i+1).padStart(2,'0')+'/2027']);
 const from=select(form,'Áp dụng kế hoạch từ tháng',months,1),to=select(form,'Đến hết tháng',months,12);
 const rate=select(form,'Trần XS / Tốt',Array.from({length:25},(_,i)=>[i+1,(i+1)+'%']),20);
 const scheme=select(form,'Phạm vi đối chiếu',[['group','Theo nhóm nhiệm vụ'],['unit','Theo tổ']],'group');
 const method=select(form,'Ưu tiên phân bổ kế hoạch nội bộ',[['carry','Tích lũy ưu tiên trong nhóm (kế hoạch cũ)'],['monthly','Đặt lại mỗi tháng (kế hoạch cũ)']],'carry');
 const small=select(form,'Nhóm dưới 5 người',[['pending','Chờ hướng dẫn'],['strict','Áp trần thông thường'],['trial','Thử 1 XS • chưa xác nhận']],'pending');
 const vacation=select(form,'Giáo viên tháng 6, 7',[['assigned','Chỉ người điều động'],['skip','Tạm bỏ cả hai tháng']],'assigned');
 const basis=add(add(form,'label','Căn cứ và lý do thay đổi'),'input');basis.maxLength=240;basis.placeholder='Số văn bản hoặc lý do mô phỏng';
 add(policy,'p','Xếp các tổ có nhiệm vụ tương đồng vào cùng nhóm GV. Văn phòng và PHT được theo dõi riêng. Mỗi đợt chính sách mới khởi tạo lại ưu tiên.');
 const groupBox=add(policy,'div','','hvgrid'),actions=add(policy,'div','','hvtools');
 function action(name,fn){const b=add(actions,'button',name);b.type='button';b.onclick=fn;return b}
 let versions=[],trial=null,fields=[],pendingForm=false;
 const active=()=>trial?[...versions,trial]:versions;
 const message=add(policy,'p');message.setAttribute('role','status');
 const log=add(policy,'div');
 function readPolicy(){
  return {from:+from.value,to:+to.value,rate:+rate.value,scope:scheme.value,method:method.value,small:small.value,summer:vacation.value,basis:basis.value.trim(),groups:fields.map(([name,node])=>[name,+node.value])};
 }
 function changed(){pendingForm=true;message.textContent='Thông số vừa sửa chưa áp dụng. Bấm Mô phỏng để xem kết quả.';state()}
 form.oninput=groupBox.oninput=changed;
 function fill(){
  const c=policyAt(versions,+msel.value);
  from.value=c.from;to.value=c.to;rate.value=c.rate;scheme.value=c.scope;method.value=c.method;small.value=c.small;vacation.value=c.summer;basis.value=c===standard?'':c.basis;
  groupBox.replaceChildren();
  const gv=units.filter(t=>t.group==='GV');
  fields=gv.map(t=>[t.unit,select(groupBox,t.name,Array.from({length:Math.min(30,Math.max(gv.length,...c.groups.map(a=>a[1])))},(_,i)=>[i+1,'Nhóm GV '+(i+1)]),new Map(c.groups).get(t.unit)||1)]);
  pendingForm=false;message.textContent='';
  access.textContent=shared?.canPolicy?'Có quyền lưu chính sách nội bộ. Lần lưu mới thay thế phạm vi tháng đã chọn và giữ lịch sử.':shared?.policyVersion?'Chỉ mô phỏng riêng. Quyền lưu chính sách dành cho Hiệu trưởng hoặc BGH được ủy quyền.':'Máy chủ chưa hỗ trợ lưu chính sách. Có thể mô phỏng và xuất Excel.';
  historyButton.disabled=!shared?.policyVersion;
 }
 action('Mô phỏng',()=>{
  const c=readPolicy();
  if(c.from>c.to){message.textContent='Tháng kết thúc phải từ tháng bắt đầu trở đi.';return}
  trial=c;pendingForm=false;msel.value=c.from-1;mode.value=c.scope==='group'?'pool':'unit';
  message.textContent='Đang xem bản thử, chưa lưu. Các tháng ngoài khoảng đã chọn giữ chính sách trước.';inspect();
 });
 action('Bỏ bản thử',()=>{trial=null;fill();draw()});
 const commit=action('Lưu phiên bản chính sách',async()=>{
  if(!trial||pendingForm||!shared?.canPolicy||busy)return;
  if(trial.basis.length<4){message.textContent='Điền căn cứ, sau đó bấm Mô phỏng lại.';return}
  const snapshot=trial;
  if(await confirm('Lưu chính sách nội bộ T'+trial.from+' – T'+trial.to+' và các điều chỉnh kế hoạch đang xem? Không phê duyệt xếp loại.','Xác nhận lưu')&&trial===snapshot&&!pendingForm)await persist(true);
 });
 const historyButton=action('Lịch sử chính sách',()=>historyPage());
 async function historyPage(before){
  if(!before)log.replaceChildren();
  historyButton.disabled=true;
  try{
   const h=await call('getPlan2027',{policyHistory:true,before});
   if(!Array.isArray(h.items))throw Error();
   if(!h.items.length)add(log,'p','Không có thay đổi chính sách trong các lần lưu này.');
   for(const item of h.items){
    const c=item.policy,d=add(log,'details');
    add(d,'summary',new Date(item.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})+' • '+item.by+' • T'+c.from+' – T'+c.to+' • '+c.rate+'%');
    add(d,'p',c.basis+' • '+describe(c));
    add(d,'p',c.groups.map(([n,i])=>n+' → GV '+i).join(' • '));
   }
   if(h.before){const b=add(log,'button','Xem trước đó');b.type='button';b.onclick=()=>{b.remove();historyPage(h.before)}}
  }catch{add(log,'p','Không đọc được lịch sử. Thử tải lại.')}
  finally{historyButton.disabled=false}
 }
 add(area,'p','Nguồn gồm tài khoản đang hoạt động tại thời điểm tải. CBQL chỉ tính số lượng. GV tháng 6 và 7 mặc định nghỉ hè. Mỗi người chỉ chọn một trạng thái mỗi tháng. Điều chỉnh ở đây chỉ phục vụ lập kế hoạch.');
 const simulatorHost=add(area,'div');
 const totals=add(area,'div'),hint=add(area,'p'),detail=add(area,'div'),record=add(area,'div');
 add(area,'p','Trần thông thường bằng phần nguyên của N × tỷ lệ / (100 + tỷ lệ), với N là số người ở hai mức cao nhất. PA1 chỉ chia phần dư trong cùng nhóm. Không phân lượt cho cá nhân. Mức dưới Tốt gồm HTNV và KHTNV.');
 function table(parent,titles){
  const t=add(add(parent,'div','','hvscroll'),'table');
  const row=(a,head=false)=>{const r=add(t,'tr');return a.map(v=>add(r,head?'th':'td',v))};row(titles,true);return row;
 }
 function state(){
  const legacy=shared&&!shared.policyVersion&&[...changes.values()].some(v=>/[56]/.test(v));
  save.disabled=!shared||busy||!dirty||obsolete||!!trial||pendingForm||!!legacy;
  commit.disabled=!shared?.canPolicy||busy||obsolete||!trial||pendingForm;
  commit.hidden=!shared?.canPolicy;
  status.textContent=legacy?'Chỉ mô phỏng nghỉ không lương và điều động ngoài diện xét cho đến khi cập nhật máy chủ.':warning||((shared?.at?'Đã lưu lúc '+new Date(shared.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa có bản chung')+(dirty?' • Đã sửa, chưa lưu.':''));
 }
 function draw(){
  const m=+msel.value,i=+scope.value,plan=compute(units,changes,active()),p=plan[m];
  totals.replaceChildren();
  const chosen=p.c.scope==='group'?'pool':'unit';
  add(totals,'h3','Kế hoạch • '+tags[m]+' • '+sum(p.e)+' người dự kiến ở hai mức cao nhất');
  add(totals,'p',(trial?'Đang mô phỏng • ':'')+describe(p.c)+' • '+p.c.basis);
  const warn=t=>add(totals,'p',t,'hvnotice');
  const leaders=units.find(t=>t.group==='CBQL');
  if(leaders)warn('BGH • Giả định 1 Hiệu trưởng xét riêng và '+(leaders.active-1)+' PHT. '+(p.c.small==='pending'?'Chờ hướng dẫn về nhóm quản lý. Số 0 chỉ là kết quả công thức.':'Đang đối chiếu tình huống giả định.'));
  if(plan.some(x=>x.c.small==='trial'))warn('Thử ngoại lệ cho nhóm dưới 5 người. Chưa xác nhận căn cứ áp dụng cho nhóm trong trường.');
  if(plan.some(x=>x.c.rate>20))warn('Tỷ lệ trên 20% chỉ dùng mô phỏng khi chưa có quyết định của cấp có thẩm quyền.');
  if(plan.some(x=>[...x.groups.keys()].some(g=>g.startsWith('GV ?'))))warn('Có tổ mới chưa được phân nhóm. Tạm tính riêng, cần rà soát lại.');
  const separate=plan.filter(x=>x.c.small==='trial'&&x.unit.some((n,j)=>n>maxXS(x.e[j],x.c.rate)));
  if(separate.length)warn('Có nhóm vượt trần thông thường khi thử ngoại lệ • '+separate.map(x=>x.time).join(', '));
  const over=plan.filter(x=>Math.max(x.cap,x.individual)>x.school);
  if(over.length)warn('Có phương án vượt trần chung trong phạm vi đang xét • '+over.map(x=>x.time).join(', '));
  const vp=units.find(office);
  if(vp&&vp.active===5&&p.c.rate===20)warn('Văn phòng có đúng 5 người. Nếu 1 XS và 4 Tốt thì tỷ lệ là 25%, vượt 20%. Vẫn xét hồ sơ của cả 5 người.');
  if(vp)add(totals,'p','Văn phòng • '+vp.active+' người thuộc diện xét • '+(vp.excluded||0)+' người không tính (bảo vệ, tạp vụ) • '+p.e[units.indexOf(vp)]+' người dự kiến ở hai mức cao nhất.');
  add(totals,'p','Trần chung là số đối chiếu trên phạm vi mô phỏng, chưa bao gồm Hiệu trưởng. Không chuyển suất từ tháng trước. Kéo ngang để xem đủ 12 tháng.');
  const row=table(totals,['Phạm vi',...tags,'Năm']);
  const line=(name,vs)=>row([name,...vs,sum(vs)]);
  line('PA1 • Theo nhóm',plan.map(a=>a.cap));line('PA2 • Từng tổ',plan.map(a=>a.individual));
  line('Theo cấu hình từng tháng',plan.map(a=>a.c.scope==='group'?a.cap:a.individual));line('Trần chung tham khảo',plan.map(a=>a.school));line('Chênh lệch',plan.map(a=>a.cap-a.individual));
  row([mode.value==='pool'?'Gợi ý PA1':'Trần PA2',...tags,'Năm'],true);
  units.forEach((t,j)=>{
   const cells=line(title(t),plan.map(a=>a[mode.value][j]));
   if(i===j)cells.forEach(c=>c.className='eps-selected-unit');
  });
  line('Tổng cộng',plan.map(a=>mode.value==='pool'?a.cap:a.individual)).forEach(c=>c.className='eps-total');
  add(totals,'h3','Đề xuất • '+tags[m]);
  if(summary?.month===times[m]&&Array.isArray(summary.groups)){
   const review=table(totals,['Nhóm đối chiếu','XS','Tốt','Kiểm tra XS / Tốt']);
   const check=(name,indices)=>{
    const groups=indices.map(j=>summary.groups.find(g=>g.unit===units[j].unit&&g.group===units[j].group));
    const xs=sum(groups.map(g=>Number(g?.proposed?.HTXSNV||0))),good=sum(groups.map(g=>Number(g?.proposed?.HTTNV||0)));
    const partial=groups.some(g=>!g||g.reviewed<g.active);
    review([name,xs,good,(xs*100>good*p.c.rate?'Vượt '+p.c.rate+'%':xs+good?'Trong trần':'Chưa có')+(partial?' • thiếu hồ sơ':'')]);
   };
   const idx=units.map((_,j)=>j).filter(j=>units[j].group!=='CBQL');
   if(chosen==='unit')idx.forEach(j=>check(units[j].name,[j]));
   else for(const [name,indices] of p.groups)if(name!=='PHT')check(name,indices);
   check('Cộng GV và NV',idx);
   add(totals,'p','Chỉ đối chiếu hồ sơ đã rà soát trong phạm vi được xem. Chưa đủ dữ liệu để kết luận toàn trường.');
  }else add(totals,'p','Mở tháng '+tags[m]+'/2027 ở màn hình hồ sơ để đối chiếu đề xuất đã rà soát.');
  add(totals,'h3','Phê duyệt • Chưa mở');
  add(totals,'p','Kế hoạch và đề xuất độc lập với kết quả chính thức. Cần đối chiếu điểm, minh chứng và thẩm quyền.');
  if(i>=0&&team){
   const entries=(team.saved?.entries||[]).filter(e=>units[i].people.some(p=>p.id===e.id)),fresh=team.saved?.fresh&&team.saved.state==='SUBMITTED_INTERNAL';
   const xs=entries.filter(x=>x.classification==='HTXSNV').length,limit=p[mode.value][i];
   add(totals,'p',units[i].name+' • '+(fresh?'Tổ gửi '+xs+' XS trên '+entries.length+' đề xuất. '+(xs>limit?(mode.value==='pool'?'Cao hơn gợi ý PA1, đối chiếu trần nhóm.':'Vượt trần PA2 của tổ.'):'Trong mức dự kiến.'):'Chưa có đề xuất đã gửi còn hiệu lực.')+' Hồ sơ tổ trưởng được xem riêng.');
  }
  state();
 }
 function edit(){
  detail.replaceChildren();record.replaceChildren();
  const i=+scope.value,m=+msel.value;if(i<0||!units[i].people.length)return;
  const row=table(detail,['Họ tên','Kế hoạch '+tags[m],'Hồ sơ','Đề xuất tổ','XS lịch sử','Đối chiếu']);
  const pending=team?.saved,valid=pending?.fresh&&pending.state==='SUBMITTED_INTERNAL';
  for(const p of units[i].people){
   const h=history?.people?.find(t=>String(t.id)===p.id),item=team?.items?.find(t=>t.id===p.id);
   const proposal=valid&&pending.entries?.find(t=>t.id===p.id);
   const hist=h?.months?.filter(t=>t.status==='RECORDED')||[];
   const flags=[];
   if(people.find(x=>x.id===p.id)?.personnelReady===false)flags.push('Rà soát nhân sự');
   if(item?.tasks?.some(t=>!t.hasEvidence))flags.push('Có việc chưa ghi minh chứng');
   if(h?.months?.some(t=>['CONFLICT','INVALID'].includes(t.status)))flags.push('Kiểm tra lịch sử');
   const statusMap={MISSING:'Chưa có',DRAFT:'Nháp',STALE:'Đã thay đổi',READY:'Đã gửi',CONFLICT:'Trùng',OUT_OF_SCOPE:'Ngoài phạm vi'};
   const cells=row(['','',statusMap[item?.status]||'—',item?.separate?'Xét riêng':labels[proposal?.classification]||'—',hist.length?hist.filter(t=>t.classification==='HTXSNV').length+'/'+hist.length:'—',flags.join(' • ')||'—']);
   const b=add(cells[0],'button',p.name);b.type='button';b.onclick=()=>{
    record.replaceChildren();add(record,'h3',p.name+' • '+times[m]);add(record,'p','Tự đề xuất: '+(labels[item?.selfClass]||'—')+' • Đề xuất tổ: '+(labels[proposal?.classification]||'—'));
    if(proposal?.reason)add(record,'p','Căn cứ của tổ: '+proposal.reason);
    const histRow=table(record,tags);histRow(times.map(t=>{const v=h?.months?.find(r=>r.month===t);return v?.status==='RECORDED'?labels[v.classification]:['CONFLICT','INVALID'].includes(v?.status)?'Lỗi':'—'}));
    if(item?.tasks?.length){const line=table(record,['Nhiệm vụ','Kết quả','Trạng thái','Minh chứng']);for(const t of item.tasks)line([t.title,t.result,t.status,t.hasEvidence?'Đã ghi':'Chưa ghi'])}
    else add(record,'p','Chưa có chi tiết nhiệm vụ được phép xem trong tháng này.');
    record.scrollIntoView({block:'nearest'});
   };
   const choices=summer(p,m)?[[0,'Nghỉ hè'],[1,options[1]],[2,options[2]],[4,options[4]]]:[[0,'Dự kiến xét'],[1,options[1]],[3,options[3]]];
   choices.push([5,options[5]],[6,options[6]]);
   const s=select(cells[1],'',choices,changes.get(p.id)?.[m]||0);s.setAttribute('aria-label',p.name+' '+tags[m]);
   s.onchange=()=>{const a=(changes.get(p.id)||'000000000000').split('');a[m]=s.value;const code=a.join('');if(+code)changes.set(p.id,code);else changes.delete(p.id);dirty=true;simulator?.invalidate();draw()};
  }
 }
 async function inspect(){
  const req=++seq,i=+scope.value;team=null;draw();edit();
  if(i<0){hint.textContent='Chọn một tổ để rà từng người, trạng thái hồ sơ và nhiệm vụ.';return}
  const t=units[i];if(t.group==='CBQL'){hint.textContent='CBQL chỉ hiển thị quân số theo phân quyền.';return}
  hint.textContent='Đang đối chiếu lịch sử và hồ sơ tổ…';
  const [a,b]=await Promise.allSettled([call('getTeamReview',{unit:t.unit,month:times[+msel.value]}),history||call('getHistoryPeoplePeriod',{start:times[0],end:times[11]})]);
  if(req!==seq||!current())return;
  if(a.value?.version==='EPS-TEAM-1'&&a.value.official===false&&a.value.unit===t.unit&&a.value.month===times[+msel.value])team=a.value;
  if(b.value?.source==='IMPORTED_UNVERIFIED')history=b.value;
  hint.textContent=(team?'':'Không tải được hồ sơ tổ. ')+(history?'Lịch sử nhập chưa xác minh. XS tính trên số tháng đã ghi nhận. ':'Không tải được lịch sử. ')+'Bấm tên để xem nhiệm vụ. Dấu — là thiếu dữ liệu. Minh chứng chỉ kiểm tra có ghi hay chưa.';
  draw();edit();
 }
 async function load(){
  busy=true;area.hidden=true;status.textContent='Đang tải kế hoạch chung…';++seq;history=null;
  try{
   const r=await call('getPlan2027');if(!current())return;
   if(!r?.roster||r.official!==false)throw Error('INVALID_STATE');
   units=model(r.members,r.population,people);persons=new Map(units.flatMap(t=>t.people.map(p=>[p.id,p])));shared=r;changes=new Map(r.plan?.entries||[]);mode.value=r.plan?.mode||'pool';warning='';obsolete=false;dirty=false;
   for(const [id,codes] of changes)if(!persons.has(id)||persons.get(id).group!=='GV'&&/[24]/.test(codes)){changes.delete(id);obsolete=true}
   if(r.changed||obsolete){shared.changed=true;warning='Danh mục đã thay đổi. Đối chiếu lại nhân sự và xác nhận trước khi lưu phiên bản mới.';dirty=true;obsolete=false}
  }catch(e){
   if(!current())return;
   if(e.message==='FORBIDDEN'){status.textContent='Tài khoản không có quyền xem kế hoạch.';return}
   if(e.message==='office-job'){status.textContent='Chưa xác định được công việc của nhân viên Văn phòng. Tải lại danh mục trước khi tính.';return}
   units=model(people,summary.internalPopulation);changes=new Map();dirty=false;shared=null;warning=(e.message==='UNKNOWN_ACTION'?'Máy chủ chưa cập nhật. ':'Chưa đọc được kế hoạch chung. ')+'Chỉ mô phỏng trong phiên này. Hãy xuất Excel trước khi rời trang.';
  }finally{busy=false}
  if(current()){
   versions=shared?.plan?.policies||[];trial=null;fill();log.replaceChildren();
   scope.replaceChildren();add(scope,'option','Toàn trường').value='-1';
   units.forEach((t,i)=>{add(scope,'option',t.name).value=String(i)});scope.value='-1';
   area.hidden=false;
   simulator=openPolicySimulator(simulatorHost,{units,changes:()=>changes,el,groups:new Map(policyAt(versions,+msel.value).groups),build,call,context:()=>shared,initialMonth:+msel.value});
   inspect()
  }
 }
 async function persist(withPolicy=false){
  if(busy||!shared||(!dirty&&!withPolicy)||obsolete||pendingForm||!!trial!==withPolicy)return;
  if(shared.changed&&!await confirm('Danh mục đã thay đổi. Chỉ giữ điều chỉnh của nhân sự còn phù hợp. Lưu phiên bản mới sau đối chiếu?','Xác nhận danh mục'))return;
  if(!current()||busy||pendingForm||!!trial!==withPolicy)return;
  busy=true;area.inert=true;save.disabled=true;status.textContent='Đang lưu…';
  try{
   const r=await call('savePlan2027',{policyVersion:1,...(withPolicy?{policy:trial}:{}),roster:shared.roster,revision:shared.revision,plan:{mode:mode.value,entries:[...changes]}});
   if(!r?.revision||r.official!==false)throw Error('INVALID_STATE');
   shared={...shared,...r,changed:false};dirty=false;warning='';
   if(withPolicy){
    if(!r.plan?.policyChange)throw Error('INVALID_STATE');
    versions=r.plan.policies;trial=null;fill();log.replaceChildren();message.textContent='Đã lưu phiên bản chính sách.';draw();
   }
  }catch(e){obsolete=e.message==='INVALID_STATE';warning=obsolete?'Có thay đổi trên máy chủ. Xuất Excel để giữ bản đang xem rồi tải lại phân hệ.':'Chưa xác nhận lưu. Kiểm tra lại kết nối và quyền trước khi thử lại.'}
  finally{busy=false;area.inert=false;state()}
 }
 msel.onchange=()=>{if(!trial&&!pendingForm)fill();simulator?.setMonth?.(+msel.value);inspect()};scope.onchange=inspect;mode.onchange=()=>{dirty=true;draw()};
 await load();
}

// Normalize the monthly summary from both server revisions without double subtraction.
export function officeScope(directory,allReports){
 const vp=directory.filter(office);
 const missing=vp.some(p=>!String(p.subject||'').trim());
 const skip=new Set(vp.filter(excludedOffice).map(p=>String(p.id)));
 const people=directory.filter(p=>!skip.has(String(p.id)));
 const reports=allReports.filter(r=>!skip.has(String(r.userId)));
 function summary(raw,user){
  const self=office(user)&&!vp.some(p=>String(p.id)===String(user.id))?1:0;
  const fix=(g,planning)=>{
   if(!office(g))return g;
   if(missing)throw Error('CONFIG_REQUIRED');
   const n=vp.length+(planning?self:0);
   if(!n&&g.active)throw Error('CONFIG_REQUIRED');
   if(g.active===n-skip.size)return g;
   if(g.active!==n)throw Error('CONFIG_REQUIRED');
   if(planning)return {...g,active:n-skip.size};
   const ids=new Set(vp.filter(p=>!skip.has(String(p.id))).map(p=>String(p.id)));
   const out={...g,active:ids.size,draft:0,submitted:0,reviewed:0,proposed:{HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0}};
   for(const r of reports){
    if(!ids.has(String(r.userId))||r.month!==raw.month)continue;
    if(r.state==='DRAFT')out.draft++;
    if(['SUBMITTED','REVIEWED'].includes(r.state))out.submitted++;
    if(r.state==='REVIEWED'){
     out.reviewed++;const c=r.data?.review?.proposedClass;
     if(Object.prototype.hasOwnProperty.call(out.proposed,c))out.proposed[c]++;
    }
   }
   return out;
  };
  const pop=raw.internalPopulation;
  return {...raw,groups:raw.groups.map(g=>fix(g,false)),internalPopulation:pop?{...pop,groups:pop.groups.map(g=>fix(g,true))}:pop};
 }
 return {people,reports,summary};
}

