// EPS 2027 — isolated sandbox. No API calls, storage, approvals or official decisions.
export const SCOPES = ['unit','group','school'];
export const METHODS = ['monthly','carry'];
export const SCENARIO_LABELS = {unit:'Từng tổ/bộ phận',group:'Nhóm nhiệm vụ tương đồng',school:'Gộp toàn trường (giả định)',monthly:'Trần từng tháng',carry:'Chuyển phần dư số học'};
const total = a => a.reduce((s,n)=>s+n,0);
const requireInt=(n,min,max,name)=>{if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Không hợp lệ: '+name);return n};
export function simulate(rows, policy) {
 const {rate,denominator,scope,method,small}=policy;
 requireInt(rate,0,100,'tỷ lệ');
 if(!['good','top'].includes(denominator)||!SCOPES.includes(scope)||!METHODS.includes(method)||!['pending','strict','trial'].includes(small))throw Error('Chế độ không hợp lệ');
 if(!Array.isArray(rows)||!rows.length)throw Error('Chưa có dữ liệu nhân sự đủ điều kiện mô phỏng');
 const divisor=denominator==='good'?100+rate:100, buckets=new Map(), seen=new Set();
 for(const row of rows){
  if(typeof row.id!=='string'||!row.id||seen.has(row.id))throw Error('Mã đơn vị trùng hoặc thiếu');
  seen.add(row.id);
  if(!Array.isArray(row.headcounts)||!Array.isArray(row.eligible)||row.headcounts.length!==12||row.eligible.length!==12)throw Error('Cần đủ dữ liệu 12 tháng');
  row.headcounts.forEach((n,m)=>{requireInt(n,0,100000,'quân số');requireInt(row.eligible[m],0,n,'số người dự kiến ở hai mức cao nhất')});
  const key=scope==='school'?'SCHOOL':scope==='unit'?row.id:row.groupKey;
  if(typeof key!=='string'||!key)throw Error('Thiếu nhóm nhiệm vụ');
  if(!buckets.has(key))buckets.set(key,{id:key,name:scope==='school'?'Toàn trường (không gồm HT)':scope==='unit'?row.name:row.groupName,rows:[]});
  buckets.get(key).rows.push(row);
 }
 const groups=[...buckets.values()].map(b=>{
  let remainder=0;
  const months=Array.from({length:12},(_,m)=>{
   const headcount=total(b.rows.map(r=>r.headcounts[m])),n=total(b.rows.map(r=>r.eligible[m]));
   const amount=n*rate,strict=Math.floor(amount/divisor);
   const prior=method==='carry'?remainder:0;
   const candidate=Math.floor((amount+prior)/divisor);
   remainder=method==='carry'?(amount+prior)%divisor:0;
   const ordinary=Math.min(n,candidate);
   const exception=small==='trial'&&headcount>0&&headcount<5&&n>0;
   const slots=exception?Math.max(ordinary,1):ordinary;
   return {headcount,n,strict,slots,prior,remainder,divisor,smallPending:small==='pending'&&headcount>0&&headcount<5,exception:slots>ordinary,aboveMonthly:slots>strict};
  });
  return {id:b.id,name:b.name,months,annual:total(months.map(x=>x.slots))};
 });
 const months=Array.from({length:12},(_,m)=>{
  const n=total(groups.map(g=>g.months[m].n)),slots=total(groups.map(g=>g.months[m].slots)),schoolStrict=Math.floor(n*rate/divisor);
  return {n,slots,schoolStrict,aboveSchool:slots>schoolStrict,aboveGroups:groups.filter(g=>g.months[m].aboveMonthly).map(g=>g.name),pending:groups.filter(g=>g.months[m].smallPending).map(g=>g.name)};
 });
 return {official:false,groups,months,annual:total(months.map(x=>x.slots)),aboveSchoolMonths:months.filter(x=>x.aboveSchool).length};
}
export function scenarioRows(units,changes,options={}) {
 const {summer='assigned',groupIds={},phtCount=null}=options;
 if(!['assigned','skip','all'].includes(summer))throw Error('Chế độ hè không hợp lệ');
 if(units.filter(t=>t.group==='CBQL').length>1)throw Error('Cần xác định rõ nhóm PHT trước khi mô phỏng');
 return units.map((t,i)=>{
  const isPHT=t.group==='CBQL',size=isPHT?(phtCount===null?Math.max(0,t.active-1):requireInt(phtCount,0,Math.max(0,t.active-1),'PHT')):t.active;
  const name=isPHT?'PHT (giả định, không gồm HT)':t.name;
  const label=t.group==='GV'?'GV '+(groupIds[t.unit]||'1'):isPHT?'PHT':'NV '+t.name;
  const groupId=t.group==='GV'?'GV:'+String(groupIds[t.unit]||'1'):isPHT?'PHT':'NV:'+t.unit;
  return {id:JSON.stringify([t.group,t.unit,i]),name,groupKey:groupId,groupName:label,headcounts:Array(12).fill(size),eligible:Array.from({length:12},(_,m)=>{
   if(isPHT)return size;
   return t.people.filter(p=>{
    const v=changes.get(p.id)?.[m]||'0',isSummer=t.group==='GV'&&(m===5||m===6);
    if(!isSummer)return v==='0';
    return summer==='all'?v==='0'||v==='2':summer==='assigned'&&v==='2';
   }).length;
  })};
 });
}
export function openPolicySimulator(host,{units,changes,el,groups,build,call,context}) {
 host.replaceChildren();
 const add=(p,tag,txt='',cls='')=>{const n=el(tag,String(txt),cls);p.append(n);return n};
 const section=add(host,'details','','hvpolicy');add(section,'summary','Mô phỏng đa chế độ • EPS 2027');
 add(section,'p','Chỉ mô phỏng số lượt dự kiến, không phải căn cứ xếp loại hoặc chỉ tiêu chính thức. Không lưu lên máy chủ. Tất cả chế độ, kể cả cộng dồn và ngoại lệ dưới 5, cần đối chiếu hướng dẫn có thẩm quyền.');
 const form=add(section,'div','','hvgrid');
 const select=(p,label,values,initial)=>{const s=add(add(p,'label',label),'select');s.setAttribute('aria-label',label);values.forEach(([v,t])=>add(s,'option',t).value=v);s.value=initial;return s};
 const rate=add(add(form,'label','Tỷ lệ (%)'),'input');rate.type='number';rate.min='0';rate.max='100';rate.step='1';rate.value='20';
 const den=select(form,'Mẫu số',[['good','XS / Tốt'],['top','XS / (XS + Tốt)']],'good');
 const scope=select(form,'Phạm vi xem chi tiết',SCOPES.map(k=>[k,SCENARIO_LABELS[k]]),'unit');
 const method=select(form,'Xử lý phần dư',METHODS.map(k=>[k,SCENARIO_LABELS[k]]),'monthly');
 const small=select(form,'Nhóm dưới 5 người',[['pending','Chờ hướng dẫn • giữ trần thường'],['strict','Theo công thức thông thường'],['trial','Giả định tối thiểu 1 XS']],'pending');
 const summer=select(form,'Tháng 6, 7 đối với GV',[['assigned','Chỉ điều động hè'],['skip','Không xét'],['all','Giả định xét cả GV theo danh mục']],'assigned');
 const managers=units.filter(t=>t.group==='CBQL');const leader=managers.length===1?managers[0]:null;
 let pht=null;if(leader){pht=add(add(form,'label','Số PHT giả định (không gồm HT)'),'input');pht.type='number';pht.min='0';pht.max=String(Math.max(0,leader.active-1));pht.step='1';pht.value=String(Math.max(0,leader.active-1));}
 const groupBox=add(section,'details');add(groupBox,'summary','Điều chỉnh nhóm nhiệm vụ tương đồng');
 const groupForm=add(groupBox,'div','','hvgrid'), groupFields=units.filter(t=>t.group==='GV').map(t=>[t.unit,select(groupForm,t.name,Array.from({length:Math.max(1,units.length)},(_,i)=>[String(i+1),'Nhóm GV '+(i+1)]),String(groups.get(t.unit)||1))]);
 const reason=add(add(section,'label','Căn cứ / ghi chú của bản mô phỏng'),'input');reason.placeholder='Chưa xác nhận căn cứ pháp lý';reason.maxLength=240;
 const tools=add(section,'div','','hvtools');const run=add(tools,'button','Tính và đối chiếu');run.type='button';
 const exportBtn=add(tools,'button','Xuất Excel mô phỏng');exportBtn.type='button';exportBtn.disabled=true;
 const status=add(section,'p','','hvnotice');status.setAttribute('role','status');
 const out=add(section,'div');
 const remoteBox=add(section,'div','','workspace-record');
 add(remoteBox,'h3','Đối chiếu và lưu trên máy chủ (mô phỏng)');
 const remoteTools=add(remoteBox,'div','','hvtools');
 const serverBtn=add(remoteTools,'button','Tính và xác minh trên máy chủ');serverBtn.type='button';
 const saveBtn=add(remoteTools,'button','Lưu phiên bản mô phỏng');saveBtn.type='button';
 const historyBtn=add(remoteTools,'button','Lịch sử mô phỏng');historyBtn.type='button';
 const remoteStatus=add(remoteBox,'p');remoteStatus.setAttribute('role','status');
 const historyBox=add(remoteBox,'div');
 let verified=null,busy=false,epoch=0,saveKey='',historyOffset=0;
 const remoteReady=()=>!!call&&context?.()?.scenarioVersion==='EPS_SCENARIO_2027_V1';
 const key=()=>globalThis.crypto?.randomUUID?.()||('eps_'+Date.now()+'_'+Math.random().toString(36).slice(2));
 function remoteState(){
  const enabled=remoteReady();
  serverBtn.disabled=!enabled||busy||!latest;
  saveBtn.disabled=!enabled||busy||!verified;
  historyBtn.disabled=!enabled||busy;
  if(!enabled)remoteStatus.textContent='Máy chủ chưa có API mô phỏng V2. Chỉ dùng bản tính cục bộ.';
 }
 function resetVerify(){epoch++;verified=null;saveKey='';remoteState();}
 function requestPayload(){
  if(!latest||!remoteReady())throw Error('Chưa có kết quả hoặc máy chủ chưa hỗ trợ.');
  const c=context(),cfg={...latest.config,summer:summer.value,groups:groupFields.map(([name,node])=>[name,Number(node.value)]),phtCount:pht?Number(pht.value):null,basis:reason.value.trim()};
  return {roster:c.roster,revision:c.revision,config:cfg,entries:[...changes()]};
 }
 serverBtn.onclick=async()=>{
  if(busy||!latest||!remoteReady())return;
  resetVerify();const stamp=epoch;busy=true;remoteState();remoteStatus.textContent='Đang xác minh trên máy chủ…';
  try{
   const payload=requestPayload(),reply=await call('simulatePolicy2027',payload);
   if(stamp!==epoch)return;
   if(reply?.version!=='EPS_SCENARIO_2027_V1'||reply.official!==false||!Array.isArray(reply.scenarios)||reply.scenarios.length!==6)throw Error('INVALID_STATE');
   const agrees=latest.scenarios.every(s=>{const r=reply.scenarios.find(x=>x.scope===s.scope&&x.method===s.method);return r&&JSON.stringify(r.result)===JSON.stringify(s.result)});
   if(!agrees)throw Error('Kết quả máy chủ không khớp bản cục bộ. Tải lại EPS và kiểm tra danh mục.');
   verified=payload;saveKey=key();remoteStatus.textContent='Máy chủ xác nhận cả 6 phương án khớp. Có thể lưu bản mô phỏng; không phải kết quả chính thức.';
  }catch(e){if(stamp===epoch)remoteStatus.textContent='Chưa xác minh được: '+String(e.message||e);}
  finally{busy=false;remoteState()}
 };
 saveBtn.onclick=async()=>{
  if(busy||!verified||!remoteReady())return;
  const stamp=epoch;busy=true;remoteState();
  try{const saved=await call('savePolicyScenario2027',{...verified,idempotencyKey:saveKey});
   if(saved?.official!==false||!saved.id)throw Error('INVALID_STATE');
   if(stamp===epoch){verified=null;remoteStatus.textContent='Đã lưu bản mô phỏng '+saved.id+'. Không áp dụng chính thức.';}
  }catch(e){if(stamp===epoch)remoteStatus.textContent='Chưa xác nhận lưu: '+String(e.message||e)+'. Có thể thử lại cùng yêu cầu.';}
  finally{busy=false;remoteState()}
 };
 const statusNames={SIMULATION:'Bản mô phỏng',PROPOSED:'Đã đề xuất bản mô phỏng',APPROVED_SIMULATION:'Đã duyệt bản mô phỏng (không chính thức)'};
 async function showHistory(offset=0){
  if(busy||!remoteReady())return;busy=true;remoteState();historyBox.replaceChildren();
  try{
   const r=await call('getPolicyScenarios2027',{offset,limit:20});
   if(r.official!==false||!Array.isArray(r.items))throw Error('INVALID_STATE');
   historyOffset=offset;
   if(!r.items.length)add(historyBox,'p','Chưa có phiên bản mô phỏng đã lưu.');
   for(const x of r.items){
    const card=add(historyBox,'details');add(card,'summary',x.updatedAt+' • '+(statusNames[x.status]||x.status)+' • '+x.config.rate+'%');
    add(card,'p',x.config.basis||'Chưa xác nhận căn cứ');add(card,'p','Người cập nhật: '+x.updatedBy+' • Mã: '+x.id);
    const details=add(card,'button','Xem bản lưu và nhật ký');details.type='button';
    const nested=add(card,'div');
    details.onclick=async()=>{if(busy)return;busy=true;remoteState();nested.replaceChildren();try{const f=await call('getPolicyScenario2027',{id:x.id});if(f?.official!==false)throw Error('INVALID_STATE');for(const h of f.history)add(nested,'p',h.at+' • '+h.by+' • '+(statusNames[h.status]||h.status));const t=table(nested,['Phương án',...months,'Lượt/năm']);f.scenarios.forEach(s=>t([SCENARIO_LABELS[s.scope]+' • '+SCENARIO_LABELS[s.method],...s.result.months.map(m=>m.slots),s.result.annual]));}catch(e){add(nested,'p','Không tải được bản lưu: '+String(e.message||e));}finally{busy=false;remoteState()}};
    const action=x.status==='SIMULATION'?'proposePolicy2027':x.status==='PROPOSED'&&r.canApproveSimulation?'approvePolicySimulation2027':null;
    if(action){
     const b=add(card,'button',x.status==='SIMULATION'?'Đề xuất bản mô phỏng':'Duyệt bản mô phỏng (không chính thức)');b.type='button';const requestKey=key();
     b.onclick=async()=>{if(busy)return;busy=true;remoteState();let ok=false;try{const res=await call(action,{id:x.id,expectedRevision:x.revision,idempotencyKey:requestKey});if(res?.official!==false)throw Error('INVALID_STATE');ok=true;remoteStatus.textContent='Đã cập nhật trạng thái bản mô phỏng. Không áp dụng chính thức.';}catch(e){remoteStatus.textContent='Chưa cập nhật trạng thái: '+String(e.message||e);}finally{busy=false;remoteState()}if(ok)showHistory(historyOffset)};
    }
   }
   if(offset>0){const b=add(historyBox,'button','Trang trước');b.type='button';b.onclick=()=>showHistory(Math.max(0,offset-20));}
   if(r.nextOffset!==null){const b=add(historyBox,'button','Trang sau');b.type='button';b.onclick=()=>showHistory(r.nextOffset);}
  }catch(e){add(historyBox,'p','Không tải được lịch sử: '+String(e.message||e));}
  finally{busy=false;remoteState()}
 }
 historyBtn.onclick=()=>showHistory(0);
 const months=Array.from({length:12},(_,i)=>'T'+String(i+1).padStart(2,'0'));
 const table=(parent,headers)=>{const t=add(add(parent,'div','','hvscroll'),'table');const row=(cells,head=false)=>{const r=add(t,'tr');for(const cell of cells)add(r,head?'th':'td',cell)};row(headers,true);return row};
 let latest=null;
 function render(){
  latest=null;resetVerify();exportBtn.disabled=true;out.replaceChildren();
  try{
   if(rate.value.trim()===''||pht&&pht.value.trim()==='')throw Error('Điền đầy đủ số liệu');
   const config={rate:Number(rate.value),denominator:den.value,scope:scope.value,method:method.value,small:small.value};
   const rows=scenarioRows(units,changes(),{summer:summer.value,groupIds:Object.fromEntries(groupFields.map(([name,node])=>[name,node.value])),phtCount:pht?Number(pht.value):null});
   const scenarios=SCOPES.flatMap(s=>METHODS.map(m=>({scope:s,method:m,label:SCENARIO_LABELS[s]+' • '+SCENARIO_LABELS[m],result:simulate(rows,{...config,scope:s,method:m})})));
   const selected=scenarios.find(s=>s.scope===config.scope&&s.method===config.method);
   const notes=selected.result.months.flatMap((m,i)=>[...(m.aboveGroups.length?[months[i]+': vượt trần tháng tại '+m.aboveGroups.join(', ')]:[]),...(m.aboveSchool?[months[i]+': vượt trần chung tham khảo']:[]),...(m.pending.length?[months[i]+': chờ hướng dẫn nhóm nhỏ — '+m.pending.join(', ')]:[])]);
   status.textContent='Kết quả mô phỏng • '+selected.result.annual+' lượt/năm. '+selected.result.aboveSchoolMonths+' tháng vượt trần chung tham khảo. Không áp dụng chính thức.';
   add(out,'h3','So sánh 6 phương án');
   const compare=table(out,['Phương án',...months,'Lượt/năm','Tháng vượt trần chung']);
   scenarios.forEach(s=>compare([s.label,...s.result.months.map(m=>m.slots),s.result.annual,s.result.aboveSchoolMonths]));
   add(out,'h3','Chi tiết • '+selected.label);
   const det=table(out,['Nhóm/đơn vị',...months,'Lượt/năm']);
   for(const g of selected.result.groups)det([g.name,...g.months.map(m=>m.slots+(m.aboveMonthly?' ⚠':'')+(m.smallPending?' ?':'')),g.annual]);
   det(['Tổng lượt',...selected.result.months.map(m=>m.slots),selected.result.annual]);
   det(['Trần chung tham khảo',...selected.result.months.map(m=>m.schoolStrict),total(selected.result.months.map(m=>m.schoolStrict))]);
   add(out,'p','⚠ Vượt trần thông thường của tháng; ? nhóm dưới 5 đang chờ hướng dẫn. Hiệu trưởng giả định xét riêng. Gộp toàn trường kể cả PHT chỉ là tình huống đối chiếu. Lượt năm không phải số người khác nhau. Quy mô nhóm nhỏ lấy từ danh mục hiện tại; điều chỉnh từng người làm thay đổi N. Biến động nhân sự thực tế theo tháng cần dữ liệu Backend.');
   add(out,'p','Công thức: '+(config.denominator==='good'?'N × r / (100 + r)':'N × r / 100')+'. N là số người dự kiến thuộc hai mức XS và Tốt; r là tỷ lệ %. Chế độ chuyển phần dư chỉ chuyển phần lẻ của phép chia trong cùng nhóm; không chuyển suất nguyên chưa sử dụng. Tháng không có người đủ điều kiện không sinh suất.');
   if(notes.length){const d=add(out,'details');add(d,'summary','Cảnh báo chi tiết ('+notes.length+')');notes.forEach(n=>add(d,'p',n))}
   const fractions=table(out,['Nhóm/đơn vị · phần dư cuối tháng',...months]);
   selected.result.groups.forEach(g=>fractions([g.name,...g.months.map(m=>m.remainder+'/'+m.divisor)]));
   latest={config,selected,scenarios,rows,notes};exportBtn.disabled=!build;remoteState();
  }catch(e){status.textContent='Chưa tính được: '+e.message;}
 }
 const invalidate=()=>{latest=null;resetVerify();exportBtn.disabled=true;out.replaceChildren();status.textContent='Thông số đã thay đổi. Bấm Tính và đối chiếu để cập nhật.'};
 form.oninput=groupForm.oninput=reason.oninput=invalidate;
 run.onclick=render;
 exportBtn.onclick=()=>{
  if(!latest||!build)return;
  const {config,selected,scenarios,rows,notes}=latest;
  const sheet=(name,data)=>({name,freezeRow:1,widths:[48,...Array(14).fill(14)],rows:data});
  const tabs=[sheet('So_sanh',[['BẢN MÔ PHỎNG — KHÔNG CHÍNH THỨC',...months,'Lượt/năm','Tháng vượt trần'],...scenarios.map(s=>[s.label,...s.result.months.map(m=>m.slots),s.result.annual,s.result.aboveSchoolMonths])]),sheet('Chi_tiet',[['Nhóm',...months,'Lượt/năm'],...selected.result.groups.map(g=>[g.name,...g.months.map(m=>m.slots),g.annual])]),sheet('So_nguoi',[['Đơn vị',...months],...rows.map(r=>[r.name,...r.eligible])]),sheet('Phan_du',[['Nhóm',...months],...selected.result.groups.map(g=>[g.name,...g.months.map(m=>m.remainder+'/'+m.divisor)])]),sheet('Tham_so',[['Mục','Giá trị'],['Trạng thái','MÔ PHỎNG / official=false'],['Tỷ lệ',config.rate],['Mẫu số',config.denominator],['Phạm vi',selected.label],['Ngoại lệ nhóm nhỏ',small.value],['Hè',summer.value],['PHT giả định',pht?pht.value:'Không xác định riêng'],['Ghi chú',reason.value],...notes.map(n=>['Cảnh báo',n])])];
  const a=el('a','');a.href=URL.createObjectURL(build(tabs));a.download='EPS_2027_Da_che_do_MO_PHONG.xlsx';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
 status.textContent='Chọn thông số rồi bấm Tính và đối chiếu.';remoteState();
 return {invalidate};
}

