// Internal planning only. Never convert history, proposals or quotas into decisions.
const times=Array.from({length:12},(_,m)=>'2027-'+String(m+1).padStart(2,'0'));
const tags=times.map(t=>'T'+t.slice(-2)),sum=a=>a.reduce((x,y)=>x+y,0);
const summer=(p,m)=>p.group==='GV'&&(m===5||m===6);
const labels={HTXSNV:'XS',HTTNV:'Tốt',HTNV:'HT',KHTNV:'KHT'};
const options=['Theo danh mục','Không xét','Điều động hè','Dự kiến dưới Tốt','Điều động • dưới Tốt'];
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
export function compute(units,changes){
 const k=units.length,carry=Array(k).fill(0);
 return times.map((time,m)=>{
  const e=units.map(t=>t.group==='CBQL'?t.active:t.people.filter(p=>{
   const c=changes.get(p.id)?.[m]||'0';
   return summer(p,m)?c==='2':c==='0';
  }).length);
  const unit=e.map(n=>Math.floor(n/6)),pool=unit.slice(),cap=Math.floor(sum(e)/6);
  const ranks=e.map((n,i)=>{carry[i]+=n%6;return {n,i,score:carry[i]*(k+1)+(i+m+2)%k}});
  ranks.filter(x=>x.n%6).sort((a,b)=>b.score-a.score).slice(0,cap-sum(unit)).forEach(({i})=>{pool[i]++;carry[i]-=6});
  return {time,e,unit,pool,cap,individual:sum(unit)};
 });
}
export function planSheets(units,plan,mode,changes){
 const sheet=(name,rows)=>({name,freezeRow:1,widths:[34,...tags.map(()=>12),16],rows:rows.map((r,i)=>i?r:r.map(v=>({v,s:3})))});
 const series=(name,a)=>[name,...a,sum(a)];
 const tabs=[sheet('So_sanh',[['Mô phỏng 2027',...tags,'Lượt'],series('PA1 • Toàn trường',plan.map(p=>p.cap)),series('PA2 • Theo tổ',plan.map(p=>p.individual)),series('Chênh lệch',plan.map(p=>p.cap-p.individual)),['Phương án đang xem',mode==='pool'?'PA1':'PA2'],['Dữ liệu tham khảo, chưa phê duyệt']])];
 for(const [field,name] of [['pool','PA1'],['unit','PA2'],['e','So_nguoi']]){
  const rows=[['Tổ / bộ phận',...tags,'Lượt'],...units.map((t,i)=>series(t.name,plan.map(p=>p[field][i])))];
  rows.push(['Tổng',...Array.from({length:13},(_,i)=>{const c=String.fromCharCode(66+i);return {f:'SUM('+c+'2:'+c+rows.length+')',s:9}})]);
  tabs.push(sheet(name,rows));
 }
 const vp=units.find(office);
 if(vp)tabs[0].rows.push(['Văn phòng • diện xét',vp.active],['Loại bảo vệ và tạp vụ',vp.excluded||0]);
 const counts=[['Điều chỉnh theo tháng',...tags,'Lượt']];
 for(const t of units)for(let c=1;c<=4;c++){
  const a=tags.map((_,m)=>t.people.filter(p=>changes.get(p.id)?.[m]===String(c)).length);
  if(sum(a))counts.push(series(t.name+' • '+options[c],a));
 }
 tabs.push(sheet('Dieu_chinh',counts));return tabs;
}
export async function openPlan(host,{people,summary,month,user,call,current,el,build,confirm}){
 if(!user.roles.includes('BGH'))return;
 let units=[],persons=new Map();
 let shared=null,changes=new Map(),dirty=false,seq=0,history=null,team=null,warning='',busy=false,obsolete=false;
 host.replaceChildren();
 const add=(parent,tag,text='',cls='')=>{const n=el(tag,String(text),cls);parent.append(n);return n};
 const root=add(host,'details','','hv27');root.open=true;add(root,'summary','Điều hành năm 2027 • Hồ sơ, đề xuất và kế hoạch 20%');
 const status=add(root,'p','Đang kiểm tra kế hoạch dùng chung…');status.setAttribute('role','status');
 const area=add(root,'div');area.hidden=true;
 const controls=add(area,'div','','hvtools');
 function select(parent,title,items,value){
  const label=add(parent,'label',title+' '),s=add(label,'select');s.setAttribute('aria-label',title);
  for(const [v,name] of items)add(s,'option',name).value=String(v);
  s.value=String(value);return s;
 }
 function button(t,fn){const b=add(controls,'button',t);b.type='button';b.onclick=fn;return b}
 const msel=select(controls,'Tháng',tags.map((t,i)=>[i,t]),Math.max(0,times.indexOf(month)));
 const scope=select(controls,'Đơn vị',[[-1,'Toàn trường']],-1);
 const mode=select(controls,'So sánh',[['pool','PA1 • Toàn trường'],['unit','PA2 • Từng tổ']],'pool');
 const save=button('Lưu kế hoạch chung',persist);
 button('Tải lại kế hoạch',async()=>{if(busy||dirty&&!await confirm('Tải lại sẽ bỏ các điều chỉnh chưa lưu. Tiếp tục?','Kế hoạch 2027'))return;await load()});
 button('Xuất Excel',()=>{
  const a=el('a','');a.href=URL.createObjectURL(build(planSheets(units,compute(units,changes),mode.value,changes)));
  a.download='EPS_2027_'+(mode.value==='pool'?'PA1':'PA2')+(dirty||!shared?'_mo_phong':'')+'.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 });
 add(area,'p','Nguồn gồm tài khoản đang hoạt động tại thời điểm tải. CBQL chỉ tính số lượng. GV tháng 6 và 7 mặc định nghỉ hè. Mỗi người chỉ chọn một trạng thái mỗi tháng. Điều chỉnh ở đây chỉ phục vụ lập kế hoạch.');
 const totals=add(area,'div'),hint=add(area,'p'),detail=add(area,'div'),record=add(area,'div');
 add(area,'p','XS tối đa = phần nguyên của (XS + Tốt) / 6. PA1 chia phần dư giữa các đơn vị để tham khảo. Không phân lượt cho cá nhân. Mức dưới Tốt gồm HTNV và KHTNV.');
 function table(parent,titles){
  const t=add(add(parent,'div','','hvscroll'),'table');
  const row=(a,head=false)=>{const r=add(t,'tr');return a.map(v=>add(r,head?'th':'td',v))};row(titles,true);return row;
 }
 function state(){
  save.disabled=!shared||busy||!dirty||obsolete;
  status.textContent=warning||((shared?.at?'Đã lưu lúc '+new Date(shared.at).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Chưa có bản chung')+(dirty?' • Đã sửa, chưa lưu.':''));
 }
 function draw(){
  const m=+msel.value,i=+scope.value,plan=compute(units,changes),p=plan[m];
  totals.replaceChildren();
  add(totals,'h3',tags[m]+' • '+sum(p.e)+' người dự kiến thuộc hai mức cao nhất • PA1 tối đa '+p.cap+' lượt XS • PA2 tối đa '+p.individual);
  const vp=units.find(office);
  if(vp)add(totals,'p','Văn phòng • '+vp.active+' người thuộc diện xét • '+(vp.excluded||0)+' người không tính (bảo vệ, tạp vụ) • '+p.e[units.indexOf(vp)]+' người dự kiến thuộc hai mức cao nhất trong '+tags[m]+'.');
  if(vp&&p.e[units.indexOf(vp)]===5)add(totals,'p','PA2 • Văn phòng có 5 người. Nếu 1 người xuất sắc và 4 người tốt thì 1/4 = 25%, vượt 20%. Số 0 là trần XS theo tổ trong tháng. Cả 5 người vẫn được xét.');
  const row=table(totals,['Phạm vi',...tags,'Năm']);
  const line=(name,vs)=>row([name,...vs,sum(vs)]);
  line('PA1 • Toàn trường',plan.map(a=>a.cap));line('PA2 • Từng tổ',plan.map(a=>a.individual));
  line('Chênh lệch',plan.map(a=>a.cap-a.individual));
  row([mode.value==='pool'?'Gợi ý PA1':'Trần PA2',...tags,'Năm'],true);
  units.forEach((t,j)=>{
   const cells=line(t.name,plan.map(a=>a[mode.value][j]));
   if(i===j)cells.forEach(c=>c.className='eps-selected-unit');
  });
  line('Tổng cộng',plan.map(a=>mode.value==='pool'?a.cap:a.individual)).forEach(c=>c.className='eps-total');
  if(i>=0&&team){
   const entries=(team.saved?.entries||[]).filter(e=>units[i].people.some(p=>p.id===e.id)),fresh=team.saved?.fresh&&team.saved.state==='SUBMITTED_INTERNAL';
   const xs=entries.filter(x=>x.classification==='HTXSNV').length,limit=p[mode.value][i];
   add(totals,'p',units[i].name+' • '+(fresh?'Tổ gửi '+xs+' XS trên '+entries.length+' đề xuất. '+(xs>limit?(mode.value==='pool'?'Cao hơn gợi ý PA1, đối chiếu trần trường.':'Vượt trần PA2 của tổ.'):'Trong mức dự kiến.'):'Chưa có đề xuất đã gửi còn hiệu lực.')+' Hồ sơ tổ trưởng được xem riêng.');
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
   const s=select(cells[1],'',choices,changes.get(p.id)?.[m]||0);s.setAttribute('aria-label',p.name+' '+tags[m]);
   s.onchange=()=>{const a=(changes.get(p.id)||'000000000000').split('');a[m]=s.value;const code=a.join('');if(+code)changes.set(p.id,code);else changes.delete(p.id);dirty=true;draw()};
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
   if(e.message==='office-job'){status.textContent='Chưa xác định được công việc của nhân viên Văn phòng. Tải lại danh mục trước khi tính.';return}
   if(!units.length)units=model(people,summary.internalPopulation);shared=null;warning=(e.message==='UNKNOWN_ACTION'?'Máy chủ chưa cập nhật. ':'Chưa đọc được kế hoạch chung. ')+'Chỉ mô phỏng trong phiên này. Hãy xuất Excel trước khi rời trang.';
  }finally{busy=false}
  if(current()){
   scope.replaceChildren();add(scope,'option','Toàn trường').value='-1';
   units.forEach((t,i)=>{add(scope,'option',t.name).value=String(i)});scope.value='-1';
   area.hidden=false;inspect()
  }
 }
 async function persist(){
  if(busy||!shared||!dirty||obsolete)return;
  if(shared.changed&&!await confirm('Danh mục đã thay đổi. Chỉ giữ điều chỉnh của nhân sự còn phù hợp. Lưu phiên bản mới sau đối chiếu?','Xác nhận danh mục'))return;
  if(!current()||busy)return;
  busy=true;area.inert=true;save.disabled=true;status.textContent='Đang lưu…';
  try{
   const r=await call('savePlan2027',{roster:shared.roster,revision:shared.revision,plan:{mode:mode.value,entries:[...changes]}});
   if(!r?.revision||r.official!==false)throw Error('INVALID_STATE');
   shared=r;dirty=false;warning='';
  }catch(e){obsolete=e.message==='INVALID_STATE';warning=obsolete?'Có thay đổi trên máy chủ. Xuất Excel để giữ bản đang xem rồi tải lại phân hệ.':'Chưa xác nhận lưu. Kiểm tra lại kết nối và quyền trước khi thử lại.'}
  finally{busy=false;area.inert=false;state()}
 }
 msel.onchange=scope.onchange=inspect;mode.onchange=()=>{dirty=true;draw()};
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
