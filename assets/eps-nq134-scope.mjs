// Internal personnel and NQ134 selection are deliberately separate. No official entitlement or decision.
const version='EPS-NQ134-SCOPE-1',classes=['HTXSNV','HTTNV','HTNV','KHTNV'];
const labels={HTXSNV:'Hoàn thành xuất sắc',HTTNV:'Hoàn thành tốt',HTNV:'Hoàn thành',KHTNV:'Không hoàn thành'};
const stateLabel={MATCHED:'Đã khớp tài khoản',MISSING:'Chưa có tài khoản',UNMATCHED:'Chưa khớp danh mục'};
const employmentLabel={WORKING:'Đang làm việc',UNPAID_LEAVE:'Nghỉ không hưởng lương',OTHER_REVIEW:'Cần xác minh tình trạng'};
const reportLabel={MISSING:'Chưa có hồ sơ',DRAFT:'Bản nháp',SUBMITTED:'Đã gửi',REVIEWED:'Đã rà soát',CONFLICT:'Cần đối chiếu',SEPARATE_AUTHORITY:'Đánh giá theo thẩm quyền riêng'};
const fold=x=>String(x??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase().trim();
export function scopeModel(data,month){
 if(!data||data.version!==version||data.month!==month||data.official!==false||typeof data.roster!=='string'||!data.roster||typeof data.revision!=='string'||!Array.isArray(data.rows)||!data.rows.length||!Array.isArray(data.excluded))throw Error('CONFIG_REQUIRED');
 const ids=new Set();
 for(const r of data.rows){
  if(!r.id||typeof r.id!=='string'||ids.has(r.id)||!['CBQL','GV','NV'].includes(r.group)||typeof r.name!=='string'||typeof r.unit!=='string'||typeof r.suggested!=='string'||!Object.hasOwn(stateLabel,r.account)||!Object.hasOwn(employmentLabel,r.employment)||r.classification&&!classes.includes(r.classification))throw Error('CONFIG_REQUIRED');
  ids.add(r.id);
 }
 if(new Set(data.excluded).size!==data.excluded.length||data.excluded.some(id=>!ids.has(id)))throw Error('CONFIG_REQUIRED');
 return {...data,rows:data.rows.slice(),excluded:new Set(data.excluded)};
}
export function summarizeScope(rows,excluded){
 const units=new Map(),total={all:0,selected:0,excluded:0,pending:0,classes:Object.fromEntries(classes.map(c=>[c,0]))};
 const add=(b,r)=>{b.all++;if(excluded.has(r.id)){b.excluded++;return;}b.selected++;if(classes.includes(r.classification))b.classes[r.classification]++;else b.pending++;};
 for(const r of rows){if(!units.has(r.unit))units.set(r.unit,{unit:r.unit,all:0,selected:0,excluded:0,pending:0,classes:Object.fromEntries(classes.map(c=>[c,0]))});add(units.get(r.unit),r);add(total,r);}
 return {total,units:[...units.values()]};
}
export function suggestedExclusions(rows,excluded=new Set()){return new Set([...excluded,...rows.filter(r=>r.suggested).map(r=>r.id)])}
export async function openNq134Scope(panel,internal,{month,el,current,call,confirm,errorText}){
 const monthLabel='Tháng '+Number(month.slice(5))+'/'+month.slice(0,4);
 let data,excluded=new Set(),dirty=false,busy=false;
 const add=(parent,tag,text='',cls='')=>{const x=el(tag,text,cls);parent.append(x);return x};
 const btn=(parent,label,cls='btn')=>{const b=add(parent,'button',label,cls);b.type='button';return b};
 const field=(host,label,tag)=>add(add(host,'label',label),tag);
 function table(host,headers){
  const wrap=add(host,'div','','eps-scope-scroll'),t=add(wrap,'table','','eps-scope-table'),tr=add(add(t,'thead'),'tr');
  headers.forEach(h=>{const th=add(tr,'th',h);th.scope='col';});
  return add(t,'tbody');
 }
 const cell=(tr,v)=>add(tr,'td',String(v??''));
 panel.replaceChildren();internal.replaceChildren();
 add(panel,'h3','Danh sách đối tượng xét NQ134 · '+monthLabel);
 add(panel,'p','Đây là danh sách đối chiếu dự kiến của BGH. Bỏ chọn tại đây chỉ ảnh hưởng bảng NQ134 trong tháng này; không thay đổi nhiệm vụ, hồ sơ đánh giá nội bộ hoặc xếp loại cuối năm.','eps-scope-note');
 const status=add(panel,'p','Đang tải danh mục toàn trường…','eps-scope-count');status.setAttribute('role','status');
 const retry=btn(panel,'Thử tải lại');retry.hidden=true;retry.onclick=()=>load();
 const app=add(panel,'div');app.hidden=true;const controls=add(app,'div','','eps-scope-controls');
 const unit=field(controls,'Tổ / bộ phận','select'),search=field(controls,'Tìm họ tên / vị trí','input');search.type='search';search.placeholder='Nhập tên hoặc vị trí';
 const only=field(controls,'Hiển thị','select');for(const [v,l] of [['all','Tất cả nhân sự'],['excluded','Đã bỏ chọn'],['suggested','Nhóm gợi ý bỏ chọn'],['review','Cần đối chiếu nhân sự']]){const o=add(only,'option',l);o.value=v;}
 const actions=add(app,'div','','eps-scope-actions'),bulk=btn(actions,'Bỏ chọn nhóm gợi ý'),reset=btn(actions,'Chọn lại tất cả');
 add(app,'p','Gợi ý nhận diện từ danh mục: bảo vệ, phục vụ, tạp vụ và GV có hợp đồng lao động. Chỉ là gợi ý theo yêu cầu quản lý của nhà trường; BGH kiểm tra căn cứ, tình trạng thực tế trước khi lưu.','workspace-note');
 const metrics=add(app,'div','','eps-scope-counts'),list=add(app,'div'),summary=add(app,'div');
 const bottom=add(app,'div','','eps-scope-actions'),save=btn(bottom,'Lưu danh sách đối chiếu tháng','btn primary'),reload=btn(bottom,'Tải lại danh sách'),csv=btn(bottom,'Xuất danh sách CSV');
 const full=add(internal,'details'),fullHeader=add(full,'summary','Danh sách nhân sự toàn trường (đang tải)'),fullBody=add(full,'div');
 function fullRoster(){
  const rows=data.rows;fullHeader.textContent='Danh sách đánh giá nội bộ toàn trường · '+rows.length+' người trong danh mục';
  fullBody.replaceChildren();
  const unresolved=rows.filter(r=>r.account!=='MATCHED'||r.employment!=='WORKING');
  add(fullBody,'p','Tất cả nhân sự được giữ trong danh mục đánh giá nội bộ, không lọc theo hợp đồng hay vị trí. '+(unresolved.length?unresolved.length+' người cần đối chiếu tài khoản hoặc tình trạng làm việc; không coi thiếu hồ sơ là không hoàn thành.':'Danh mục hiện tại đã khớp tài khoản.'),'workspace-note');
  const body=table(fullBody,['Họ và tên','Tổ / bộ phận','Vị trí','Tình trạng','Hồ sơ tháng']);
  for(const r of rows){const tr=add(body,'tr');[r.name,r.unit,r.position||'—',stateLabel[r.account]+' · '+employmentLabel[r.employment],reportLabel[r.reportState]||r.reportState].forEach(v=>cell(tr,v));}
 }
 function renderTotals(){
  const m=summarizeScope(data.rows,excluded);metrics.replaceChildren();
  for(const [label,n] of [['Toàn danh mục',m.total.all],['Đang chọn xét NQ134',m.total.selected],['Không chọn xét NQ134',m.total.excluded],['Chưa có kết quả đã rà soát hoặc xét riêng',m.total.pending]]){const x=add(metrics,'span',label+': ');add(x,'strong',String(n));}
  summary.replaceChildren();add(summary,'h4','Tổng hợp theo tổ / bộ phận · danh sách đang chọn');
  const body=table(summary,['Tổ / bộ phận','Tổng','Đang chọn','Bỏ chọn','XS','Tốt','Hoàn thành','Không HT','Chưa xác nhận / xét riêng']);
  for(const r of [...m.units,{...m.total,unit:'Toàn trường'}]){const tr=add(body,'tr');[r.unit,r.all,r.selected,r.excluded,...classes.map(c=>r.classes[c]),r.pending].forEach(v=>cell(tr,v));}
  save.disabled=busy||!dirty;bulk.disabled=busy||data.rows.every(r=>!r.suggested||excluded.has(r.id));reset.disabled=busy||!excluded.size;reload.disabled=busy;csv.disabled=busy;unit.disabled=search.disabled=only.disabled=busy;
  status.textContent=(data.changed?'Danh mục đã thay đổi; kiểm tra lại toàn bộ lựa chọn. ':'')+(dirty?'Đã điều chỉnh, chưa lưu.':data.at?'Đã lưu bản đối chiếu tháng này.':'Chưa có danh sách đã lưu; mặc định chọn tất cả.');
 }
 function renderList(){
  list.replaceChildren();
  const body=table(list,['Chọn xét NQ134','Họ và tên','Tổ / bộ phận','Vị trí / hợp đồng','Tình trạng / ghi chú','Đề xuất đã rà soát']);
  const rows=data.rows.filter(r=>(!unit.value||unit.value===r.unit)&&fold([r.name,r.unit,r.position,r.contractLabel,r.suggested].join(' ')).includes(fold(search.value))&&(only.value==='all'||only.value==='excluded'&&excluded.has(r.id)||only.value==='suggested'&&r.suggested||only.value==='review'&&(r.account!=='MATCHED'||r.employment!=='WORKING'||r.contract==='UNKNOWN')));
  for(const r of rows){
   const tr=add(body,'tr');tr.dataset.excluded=String(excluded.has(r.id));const td=cell(tr,'');const box=add(td,'input');box.type='checkbox';box.checked=!excluded.has(r.id);box.disabled=busy;box.setAttribute('aria-label','Chọn xét NQ134 '+r.name);
   cell(tr,r.name);cell(tr,r.unit);const pos=cell(tr,r.position||'—');add(pos,'small',r.contractLabel||'Chưa xác định hợp đồng');
   const flags=cell(tr,stateLabel[r.account]+' · '+employmentLabel[r.employment]);if(r.suggested)add(flags,'small','Gợi ý bỏ chọn: '+r.suggested);
   cell(tr,labels[r.classification]||reportLabel[r.reportState]||'Chưa xác nhận');
   box.onchange=()=>{if(busy)return;if(box.checked)excluded.delete(r.id);else excluded.add(r.id);dirty=true;tr.dataset.excluded=String(excluded.has(r.id));renderTotals();if(only.value==='excluded')renderList();};
  }
  if(!rows.length)add(list,'p','Không có nhân sự phù hợp bộ lọc.','workspace-note');
 }
 function render(){renderTotals();renderList();fullRoster();}
 async function load(){
  busy=true;retry.hidden=true;reload.disabled=true;save.disabled=true;app.inert=true;status.textContent='Đang tải danh mục toàn trường…';let loaded=false;
  try{const r=scopeModel(await call('getNq134Scope',{month}),month);if(!current())return;data=r;excluded=new Set(r.excluded);dirty=!!r.changed;unit.replaceChildren();for(const n of ['',...new Set(r.rows.map(t=>t.unit))]){const o=add(unit,'option',n||'Tất cả tổ / bộ phận');o.value=n;}unit.value='';only.value='all';search.value='';app.hidden=false;loaded=true;}
  catch(e){if(current()){status.textContent='Chưa tải được danh mục. '+(e.message==='UNKNOWN_ACTION'?'Cần triển khai Router và nghiệp vụ EPS V3.':errorText(e));fullHeader.textContent='Danh sách nhân sự: chưa đồng bộ';retry.hidden=false;}}
  finally{busy=false;app.inert=false;if(current()&&loaded)render();else if(current()&&data){render();status.textContent='Chưa tải lại được danh mục; dữ liệu đang xem là bản trước. Hãy tải lại trước khi lưu.';save.disabled=true;}}
 }
 unit.onchange=only.onchange=renderList;search.oninput=renderList;
 bulk.onclick=()=>{if(busy)return;excluded=suggestedExclusions(data.rows,excluded);dirty=true;render();};
 reset.onclick=()=>{if(busy)return;excluded.clear();dirty=true;render();};
 reload.onclick=async()=>{if(!busy&&(!dirty||await confirm('Bỏ các điều chỉnh chưa lưu và tải lại danh sách?','Tải lại danh sách')))await load();};
 save.onclick=async()=>{
  if(busy||!dirty)return;const previous=[...excluded].sort().join('\n');
  if(!await confirm('Lưu '+(data.rows.length-excluded.size)+' người được chọn và '+excluded.size+' người bỏ chọn cho '+monthLabel+'? Đây chỉ là bản đối chiếu NQ134, không phê duyệt chi trả.','Lưu danh sách NQ134'))return;
  if(busy||!current()||previous!==[...excluded].sort().join('\n'))return;
  busy=true;app.inert=true;renderTotals();
  try{const r=scopeModel(await call('saveNq134Scope',{month,roster:data.roster,revision:data.revision,excluded:[...excluded]}),month);if(!current())return;data=r;excluded=new Set(r.excluded);dirty=false;}
  catch(e){if(current()){status.textContent=e.message==='INVALID_STATE'?'Danh mục hoặc bản lưu đã thay đổi. Tải lại và đối chiếu trước khi lưu.':'Chưa lưu được danh sách: '+errorText(e);return;}}
  finally{busy=false;app.inert=false;if(current()){const message=status.textContent;render();if(dirty&&/Danh mục hoặc bản lưu|Chưa lưu được/.test(message))status.textContent=message;}}
 };
 csv.onclick=()=>{
  const safe=x=>{let s=String(x??'');if(/^[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
  const rows=[['EPS | ĐỐI CHIẾU NQ134 | '+month+' | '+(dirty?'BẢN CHƯA LƯU':'THAM KHẢO, KHÔNG PHÊ DUYỆT')],['Họ tên','Tổ / bộ phận','Vị trí','Hợp đồng','Tình trạng nhân sự','Chọn xét NQ134','Gợi ý','Đề xuất đã rà soát'],...data.rows.map(r=>[r.name,r.unit,r.position,r.contractLabel,stateLabel[r.account]+' · '+employmentLabel[r.employment],excluded.has(r.id)?'Không':'Có',r.suggested,labels[r.classification]||reportLabel[r.reportState]||'Chưa xác nhận'])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(safe).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='EPS_NQ134_Doi_chieu_'+month+'.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 await load();
}
