/** EPS history import preview; local parsing only, no persistence or upload to external services. */
export function parseHistoryCsv(text,month){
 if(typeof text!=='string'||text.length>500000||!/^202[6-9]-(0[1-9]|1[0-2])$/.test(month))throw Error('Tệp hoặc kỳ đánh giá không hợp lệ.');
 const src=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],cell='',state=0;
 const finish=()=>{row.push(cell);if(row.some(v=>v.trim()!==''))rows.push(row);row=[];cell='';state=0;if(rows.length>501)throw Error('Tối đa 500 dòng dữ liệu mỗi tệp.');};
 for(let i=0;i<src.length;i++){
   const ch=src[i];if(state===1){if(ch==='"'){if(src[i+1]==='"'){cell+='"';i++;}else state=2;}else cell+=ch;continue;}
   if(ch===',' ){row.push(cell);cell='';state=0;continue;}
   if(ch==='\r'||ch==='\n'){if(ch==='\r'&&src[i+1]==='\n')i++;finish();continue;}
   if(state===2)throw Error('Dữ liệu sau dấu ngoặc kép không hợp lệ.');
   if(ch==='"'){if(cell!=='')throw Error('Dấu ngoặc kép không hợp lệ.');state=1;}else cell+=ch;
 }
 if(state===1)throw Error('Thiếu dấu ngoặc kép kết thúc.');
 if(cell!==''||row.length||state===2)finish();
 const expected=['Tháng','Mã nhân sự','Xếp loại','Nguồn hồ sơ','Số/ký hiệu hồ sơ','Ghi chú'];
 if(!rows.length||rows[0].length!==expected.length||expected.some((h,i)=>h!==rows[0][i].trim()))throw Error('Tiêu đề cột không đúng mẫu EPS. Tải lại mẫu EPS.');
 const seen=new Set(),classes=['HTXSNV','HTTNV','HTNV','KHTNV'];
 return rows.slice(1).map((r,i)=>{
  const [m='',userId='',classification='',source='',reference='',note='']=r.map(v=>v.trim());
  const errors=[];
  if(r.length!==6)errors.push('Không đúng 6 cột');
  if(m!==month)errors.push('Tháng không trùng kỳ đang chọn');
  if(!userId||userId.length>100)errors.push('Mã nhân sự thiếu hoặc quá dài');
  if(!classes.includes(classification))errors.push('Mã xếp loại không hợp lệ');
  if(!source||source.length>2000||!reference||reference.length>300||note.length>4000)errors.push('Kiểm tra nguồn, số ký hiệu và độ dài ghi chú');
  if(seen.has(userId))errors.push('Trùng mã nhân sự trong tệp');seen.add(userId);
  return {line:i+2,month:m,userId,classification,source,reference,note,errors};
 });
}
export const historyCsvTemplate="﻿Tháng,Mã nhân sự,Xếp loại,Nguồn hồ sơ,Số/ký hiệu hồ sơ,Ghi chú\r\n";


/** Local XLSX template generation and bounded import. No external script or network. */
const xmlHead='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const enc=s=>new TextEncoder().encode(s);
const escapeXml=v=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const crcTable=Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zipStore(files){
 const out=[],central=[];let pos=0,size=0;
 for(const [name,content] of Object.entries(files)){
  const n=enc(name),d=enc(content),crc=crc32(d),h=new Uint8Array(30+n.length),v=new DataView(h.buffer);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint32(14,crc,true);v.setUint32(18,d.length,true);v.setUint32(22,d.length,true);v.setUint16(26,n.length,true);h.set(n,30);
  const ch=new Uint8Array(46+n.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint32(16,crc,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,pos,true);ch.set(n,46);central.push(ch);size+=ch.length;out.push(h,d);pos+=h.length+d.length;
 }
 const e=new Uint8Array(22),ev=new DataView(e.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,central.length,true);ev.setUint16(10,central.length,true);ev.setUint32(12,size,true);ev.setUint32(16,pos,true);
 return new Blob([...out,...central,e],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG='http://schemas.openxmlformats.org/package/2006/relationships';
const headings=['Tháng','Mã nhân sự','Xếp loại','Nguồn hồ sơ','Số/ký hiệu hồ sơ','Ghi chú'];
const cell=(ref,v,s=0)=>'<c r="'+ref+'" s="'+s+'" t="inlineStr"><is><t xml:space="preserve">'+escapeXml(v)+'</t></is></c>';
export function makeHistoryXlsx(month){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Kỳ đánh giá không hợp lệ.');
 const row1='<row r="1" ht="32" customHeight="1">'+headings.map((h,i)=>cell(String.fromCharCode(65+i)+'1',h,1)).join('')+'</row>';
 const styleRows=Array.from({length:100},(_,i)=>{const r=i+2;return '<row r="'+r+'" ht="24" customHeight="1">'+headings.map((_,j)=>'<c r="'+String.fromCharCode(65+j)+r+'" s="'+(i%2?2:3)+'"/>').join('')+'</row>';}).join('');
 const guide=[['HVA - EPS | HƯỚNG DẪN NHẬP HỒ SƠ LỊCH SỬ'],['Trường THPT Hòa Vang'],['Kỳ đánh giá: '+month],['1. Nhập dữ liệu vào sheet NHAP_HO_SO, giữ nguyên hàng tiêu đề.'],['2. Cột Tháng: '+month+' (dạng văn bản YYYY-MM).'],['3. Mã nhân sự: mã định danh EPS đúng với danh mục hệ thống; không dùng mật khẩu, CCCD hoặc tên đăng nhập thay thế.'],['4. Xếp loại: HTXSNV = Hoàn thành xuất sắc; HTTNV = Hoàn thành tốt; HTNV = Hoàn thành; KHTNV = Không hoàn thành.'],['5. Nguồn hồ sơ và Số/ký hiệu hồ sơ: điền căn cứ thực tế. Ghi chú nếu cần.'],['6. Mỗi người một dòng trong một tháng; không nhập trùng. Tối đa 500 dòng.'],['7. Lưu dạng .xlsx; chọn file để kiểm tra. Hồ sơ chưa được xác minh hoặc lưu chính thức.']];
 const guideRows=guide.map((a,i)=>'<row r="'+(i+1)+'" ht="'+(i===0?34:i<3?24:36)+'" customHeight="1">'+cell('A'+(i+1),a[0],i===0?1:4)+'</row>').join('');
 return zipStore({
 '[Content_Types].xml':xmlHead+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 '_rels/.rels':xmlHead+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':xmlHead+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets><sheet name="NHAP_HO_SO" sheetId="1" r:id="rId1"/><sheet name="HUONG_DAN" sheetId="2" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':xmlHead+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+REL+'/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':xmlHead+'<styleSheet xmlns="'+NS+'"><fonts count="3"><font><sz val="11"/><name val="Calibri"/><color rgb="FF203B3A"/></font><font><b/><sz val="12"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><sz val="11"/><name val="Calibri"/><color rgb="FF134E4A"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0FAF7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5E5E3"/></left><right style="thin"><color rgb="FFD5E5E3"/></right><top style="thin"><color rgb="FFD5E5E3"/></top><bottom style="thin"><color rgb="FFD5E5E3"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" fontId="2" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
 'xl/worksheets/sheet1.xml':xmlHead+'<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+[15,23,19,38,30,46].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1" style="3"/>').join('')+'</cols><sheetData>'+row1+styleRows+'</sheetData><autoFilter ref="A1:F501"/><dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" sqref="C2:C501"><formula1>"HTXSNV,HTTNV,HTNV,KHTNV"</formula1></dataValidation></dataValidations></worksheet>',
 'xl/worksheets/sheet2.xml':xmlHead+'<worksheet xmlns="'+NS+'"><cols><col min="1" max="1" width="110" customWidth="1"/></cols><sheetData>'+guideRows+'</sheetData></worksheet>'
 });
}
async function unzipHistoryPart(bytes,entry){
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),off=entry.off;
 if(off+30>bytes.length||view.getUint32(off,true)!==0x04034b50)throw Error('Cấu trúc XLSX không hợp lệ.');
 const start=off+30+view.getUint16(off+26,true)+view.getUint16(off+28,true);
 if(start+entry.compressed>bytes.length||entry.size>2000000)throw Error('Tệp Excel vượt giới hạn đọc.');
 const raw=bytes.slice(start,start+entry.compressed);let result;
 if(entry.method===0)result=raw;
 else if(entry.method===8&&typeof DecompressionStream==='function'){
  const reader=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),chunks=[];let length=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>entry.size||length>2000000)throw Error('Dữ liệu Excel quá lớn.');chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  result=new Uint8Array(length);let i=0;for(const a of chunks){result.set(a,i);i+=a.length;}
 }else throw Error('Kiểu nén Excel chưa được hỗ trợ. Dùng Excel lưu lại dạng .xlsx hoặc CSV UTF-8.');
 if(result.length!==entry.size||crc32(result)!==entry.crc)throw Error('Tệp Excel bị lỗi dữ liệu.');
 return new TextDecoder('utf-8',{fatal:true}).decode(result);
}
function historyZipIndex(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0||v.getUint16(end+4,true)||v.getUint16(end+6,true))throw Error('Tệp không phải XLSX hợp lệ.');
 const count=v.getUint16(end+10,true),size=v.getUint32(end+12,true),base=v.getUint32(end+16,true);if(count>200||base+size>end)throw Error('Cấu trúc XLSX vượt giới hạn.');
 const map=new Map();let p=base;
 for(let i=0;i<count;i++){if(p+46>base+size||v.getUint32(p,true)!==0x02014b50)throw Error('Danh mục XLSX lỗi.');
  const flags=v.getUint16(p+8,true),method=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),compressed=v.getUint32(p+20,true),expanded=v.getUint32(p+24,true),n=v.getUint16(p+28,true),x=v.getUint16(p+30,true),c=v.getUint16(p+32,true),off=v.getUint32(p+42,true);
  if(flags&1||p+46+n+x+c>base+size)throw Error('Không nhận tệp mã hóa hoặc không hợp lệ.');
  const name=new TextDecoder().decode(bytes.subarray(p+46,p+46+n));if(map.has(name))throw Error('Tệp có mục trùng.');map.set(name,{method,crc,compressed,size:expanded,off});p+=46+n+x+c;
 }return map;
}
function historyXml(text){if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('XML không hợp lệ.');const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.getElementsByTagName('parsererror').length)throw Error('XML Excel không hợp lệ.');return doc;}
const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
export async function parseHistoryXlsx(file,month){
 if(file.size>3000000)throw Error('Tệp Excel tối đa 3 MB.');
 const bytes=new Uint8Array(await file.arrayBuffer()),index=historyZipIndex(bytes);
 const read=async name=>{const entry=index.get(name);if(!entry)throw Error('Thiếu thành phần Excel: '+name);return historyXml(await unzipHistoryPart(bytes,entry));};
 const wb=await read('xl/workbook.xml'),sheet=tags(wb,'sheet').find(s=>s.getAttribute('name')==='NHAP_HO_SO');
 if(!sheet)throw Error('Không tìm thấy sheet NHAP_HO_SO. Tải lại mẫu EPS.');
 const id=sheet.getAttributeNS(REL,'id'),rels=await read('xl/_rels/workbook.xml.rels'),rel=tags(rels,'Relationship').find(r=>r.getAttribute('Id')===id);
 const target=rel?.getAttribute('Target')||'',path=target.startsWith('/')?target.slice(1):'xl/'+target;
 if(!/^xl\/worksheets\/[A-Za-z0-9_.-]+\.xml$/.test(path))throw Error('Liên kết sheet không hợp lệ.');
 const shared=index.has('xl/sharedStrings.xml')?tags(await read('xl/sharedStrings.xml'),'si').map(s=>tags(s,'t').map(t=>t.textContent).join('')):[];
 const doc=await read(path),rows=[],seen=new Set();
 for(const row of tags(doc,'row')){
  const n=Number(row.getAttribute('r'));if(!Number.isInteger(n)||n<1)throw Error('Dòng Excel không hợp lệ.');
  const values=Array(6).fill('');
  for(const c of tags(row,'c')){
   const ref=c.getAttribute('r')||'',m=/^([A-F])(\d+)$/.exec(ref);if(!m)continue;
   if(tags(c,'f').length)throw Error('Không nhận công thức ở vùng nhập hồ sơ.');
   const type=c.getAttribute('t'),v=tags(c,'v')[0]?.textContent||'';
   const value=type==='inlineStr'?tags(c,'t').map(t=>t.textContent).join(''):type==='s'?shared[Number(v)]:v;
   if(value===undefined||type==='e')throw Error('Ô Excel có giá trị lỗi.');values[m[1].charCodeAt(0)-65]=String(value);
  }
  if(!values.some(x=>x.trim()))continue;
  if(n>501||seen.has(n))throw Error('Tối đa 500 dòng dữ liệu và không trùng số dòng.');seen.add(n);rows.push({n,values});
 }
 rows.sort((a,b)=>a.n-b.n);if(rows[0]?.n!==1)throw Error('Thiếu hàng tiêu đề.');
 const csv=rows.map(r=>r.values.map(s=>'"'+s.replace(/"/g,'""')+'"').join(',')).join('\r\n');
 const parsed=parseHistoryCsv(csv,month);parsed.forEach((r,i)=>r.line=rows[i+1].n);return parsed;
}


/** Read-only reports. Uses only aggregate rows already authorized by getHistoryPeriod. */
export function historyReportModel(data){
 const keys=['HTXSNV','HTTNV','HTNV','KHTNV'],months=data.school.map(r=>r.month);
 if(!months.length||months.length>12||months.some(m=>!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))||new Set(months).size!==months.length)throw Error('Kỳ báo cáo không hợp lệ.');
 const blank=m=>({month:m,hasData:false,HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0,total:0,conflicts:0,invalid:0});
 const count=v=>{const n=Number(v??0);if(!Number.isSafeInteger(n)||n<0)throw Error('Số liệu báo cáo không hợp lệ.');return n;};
 const sum=rows=>{const r=blank('');for(const x of rows){r.hasData||=x.hasData===true;for(const k of [...keys,'conflicts','invalid'])r[k]+=count(x[k]);}r.total=keys.reduce((n,k)=>n+r[k],0);return r;};
 const normalize=(r,m)=>{const v=sum([r||blank(m)]);v.month=m;return v;};
 const school=months.map(m=>normalize(data.school.find(r=>r.month===m),m));
 const names=[...new Set([...(data.eligibleUnits||[]),...data.units.map(u=>u.unit)])].sort((a,b)=>a.localeCompare(b,'vi'));
 const units=names.map(unit=>({unit,months:months.map(m=>normalize(data.units.find(u=>u.unit===unit)?.months.find(r=>r.month===m),m))}));
 const quarterGroups=[...new Set(months.map(m=>Math.ceil(Number(m.slice(5))/3)))].map(q=>({q,months:months.filter(m=>Math.ceil(Number(m.slice(5))/3)===q)}));
 const period=m=>m?'Tháng '+m.slice(5)+'/'+m.slice(0,4):'Cộng kỳ';
 const row=(unit,label,r)=>{if(!r.hasData)return [unit,label,...Array(12).fill(null),'Chưa có dữ liệu'];const p=(a,b)=>b?a/b:null;return [unit,label,r.total,...keys.map(k=>r[k]),...keys.map(k=>p(r[k],r.total)),p(r.HTXSNV,r.HTTNV),p(r.HTXSNV,r.HTXSNV+r.HTTNV),r.conflicts+r.invalid,'Hồ sơ nhập chưa xác minh'];};
 const scope=data.scope==='SCHOOL_AUTHORIZED'?'Toàn trường (phạm vi được phép)':'Phạm vi tổ / bộ phận';
 const sheets=[{name:'TONG_HOP_THANG',title:'TỔNG HỢP THEO THÁNG',rows:[...school.map(r=>row(scope,period(r.month),r)),row(scope,'Cộng kỳ',sum(school))]},
 {name:'TONG_HOP_TO',title:'TỔNG HỢP THEO TỔ / BỘ PHẬN',rows:units.map(u=>row(u.unit,'Cộng kỳ',sum(u.months)))},
 {name:'CHI_TIET_TO_THANG',title:'CHI TIẾT TỪNG TỔ THEO THÁNG',rows:units.flatMap(u=>u.months.map(r=>row(u.unit,period(r.month),r)))},
 {name:'TONG_HOP_QUY',title:'TỔNG HỢP THEO QUÝ',rows:quarterGroups.flatMap(({q,months:ms})=>{const label='Quý '+q+(ms.length!==3?' (chưa đủ 3 tháng)':'');return [row(scope,label,sum(school.filter(r=>ms.includes(r.month)))),...units.map(u=>row(u.unit,label,sum(u.months.filter(r=>ms.includes(r.month)))))];})},
 ...months.map(m=>({name:'T'+m.slice(5),title:'KẾT QUẢ '+period(m).toUpperCase(),rows:[row(scope,period(m),school.find(r=>r.month===m)),...units.map(u=>row(u.unit,period(m),u.months.find(r=>r.month===m)))]}))];
 return {scope,start:months[0],end:months.at(-1),sheets,headers:['Tổ / bộ phận','Kỳ đánh giá','Tổng lượt','HTXSNV','HTTNV','HTNV','KHTNV','% XS/Tổng','% Tốt/Tổng','% HT/Tổng','% KHT/Tổng','XS/Tốt','XS/(XS+Tốt)','Cần đối chiếu','Trạng thái']};
}
export function makeHistoryReportXlsx(data){return makeHistoryWorkbook(historyReportModel(data));}
function makeHistoryWorkbook(model){
 const sheets=model.sheets;
 const styles=xmlHead+'<styleSheet xmlns="'+NS+'"><fonts count="3"><font><sz val="11"/><name val="Calibri"/><color rgb="FF203B3A"/></font><font><b/><sz val="11"/><name val="Calibri"/><color rgb="FFFFFFFF"/></font><font><b/><sz val="16"/><name val="Calibri"/><color rgb="FF115E59"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F766E"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0FAF7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5E5E3"/></left><right style="thin"><color rgb="FFD5E5E3"/></right><top style="thin"><color rgb="FFD5E5E3"/></top><bottom style="thin"><color rgb="FFD5E5E3"/></bottom></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'+[0,3].map(fill=>'<xf numFmtId="0" fontId="0" fillId="'+fill+'" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>').join('')+[0,3].map(fill=>'<xf numFmtId="10" fontId="0" fillId="'+fill+'" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>').join('')+'<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
 const files={'[Content_Types].xml':xmlHead+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+sheets.map((_,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join('')+'</Types>',
 '_rels/.rels':xmlHead+'<Relationships xmlns="'+PKG+'"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 'xl/workbook.xml':xmlHead+'<workbook xmlns="'+NS+'" xmlns:r="'+REL+'"><sheets>'+sheets.map((s,i)=>'<sheet name="'+s.name+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets></workbook>',
 'xl/_rels/workbook.xml.rels':xmlHead+'<Relationships xmlns="'+PKG+'">'+sheets.map((_,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join('')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>',
 'xl/styles.xml':styles};
 for(const [i,s] of sheets.entries()){
  const intro=['HVA - EPS | '+s.title,'TRƯỜNG THPT HÒA VANG | '+model.scope+' | '+model.start+' đến '+model.end,'Dữ liệu lịch sử chưa xác minh; chưa đủ căn cứ xác định hạn mức. Cộng kỳ = lượt người-tháng. Ô trống: chưa có dữ liệu hoặc mẫu số bằng 0.'];
  const top=intro.map((v,j)=>'<row r="'+(j+1)+'" ht="'+(j===0?30:23)+'" customHeight="1">'+cell('A'+(j+1),v,j===0?6:0)+'</row>').join('');
  const header='<row r="4" ht="34" customHeight="1">'+model.headers.map((v,j)=>cell(String.fromCharCode(65+j)+'4',v,1)).join('')+'</row>';
  const body=s.rows.map((r,j)=>'<row r="'+(j+5)+'" ht="32" customHeight="1">'+r.map((v,k)=>{const ref=String.fromCharCode(65+k)+(j+5),style=(k>=7&&k<=12?4:2)+(j%2);return v===null?'<c r="'+ref+'" s="'+style+'"/>':typeof v==='number'?'<c r="'+ref+'" s="'+style+'"><v>'+v+'</v></c>':cell(ref,v,style);}).join('')+'</row>').join('');
  files['xl/worksheets/sheet'+(i+1)+'.xml']=xmlHead+'<worksheet xmlns="'+NS+'"><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+[36,26,13,12,12,12,12,15,15,15,15,14,17,16,32].map((w,k)=>'<col min="'+(k+1)+'" max="'+(k+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols><sheetData>'+top+header+body+'</sheetData><autoFilter ref="A4:O'+(s.rows.length+4)+'"/><mergeCells count="3"><mergeCell ref="A1:O1"/><mergeCell ref="A2:O2"/><mergeCell ref="A3:O3"/></mergeCells></worksheet>';
 }
 return zipStore(files);
}

export function personalHistoryRows(person){
 const keys=['HTXSNV','HTTNV','HTNV','KHTNV'];
 if(!person||!Array.isArray(person.months)||!person.months.length||person.months.length>12)throw Error('Dữ liệu cá nhân không hợp lệ.');
 return person.months.map(m=>{
  const r={month:m.month,HTXSNV:0,HTTNV:0,HTNV:0,KHTNV:0,total:0,conflicts:0,invalid:0,hasData:m.status!=='MISSING'};
  if(m.status==='RECORDED'&&keys.includes(m.classification)){r[m.classification]=1;r.total=1;}
  else if(m.status==='CONFLICT')r.conflicts=1;
  else if(m.status!=='MISSING')r.invalid=1;
  return r;
 });
}
export function personalHistoryModel(person){
 const model=historyReportModel({scope:'UNIT_AUTHORIZED',school:personalHistoryRows(person),units:[],eligibleUnits:[]});
 const name=String(person.name||'Cá nhân'),unit=String(person.unit||'');
 model.scope=name+' | '+unit;model.headers[0]='Họ và tên';
 model.sheets=model.sheets.filter(s=>['TONG_HOP_THANG','TONG_HOP_QUY'].includes(s.name)).map(s=>({...s,title:s.name==='TONG_HOP_THANG'?'KẾT QUẢ CÁ NHÂN THEO THÁNG':'KẾT QUẢ CÁ NHÂN THEO QUÝ',rows:s.rows.map(r=>[name,...r.slice(1)])}));
 return model;
}
export function makePersonalHistoryXlsx(person){return makeHistoryWorkbook(personalHistoryModel(person));}


export const historyGroupLabels={CBQL:'Cán bộ quản lý',GV:'Giáo viên',NV:'Nhân viên'};
export function historyScopedAggregate(people,months,kind,selection=''){
 if(!Array.isArray(people)||!Array.isArray(months)||!months.length||!['school','unit','group'].includes(kind))throw Error('Dữ liệu thống kê không hợp lệ.');
 if(new Set(people.map(p=>String(p.id))).size!==people.length)throw Error('Trùng mã nhân sự.');
 if(kind==='group'&&people.some(p=>typeof p.group!=='string'))throw Error('Cần cập nhật Backend để thống kê nhóm đánh giá.');
 const keys=['HTXSNV','HTTNV','HTNV','KHTNV','total','conflicts','invalid'];
 const empty=month=>({month,hasData:false,...Object.fromEntries(keys.map(k=>[k,0]))});
 const school=months.map(empty),buckets=new Map();
 const bucket=name=>{if(!buckets.has(name))buckets.set(name,months.map(empty));return buckets.get(name);};
 const add=(a,b)=>{a.hasData||=b.hasData;for(const k of keys)a[k]+=b[k];};
 for(const p of people){
  const group=historyGroupLabels[p.group]||'Chưa xác định nhóm';
  const currentUnit=p.unit||'Chưa xác định tổ / bộ phận';
  const defaultName=kind==='group'?group:currentUnit;
  if(!selection||selection===defaultName)bucket(defaultName);
  const rows=personalHistoryRows(p);
  for(const [i,m] of months.entries()){
   const row=rows.find(r=>r.month===m);if(!row)continue;
   const record=p.months.find(r=>r.month===m);
   const name=kind==='group'?group:(record?.unit||currentUnit);
   if(selection&&selection!==name)continue;
   add(school[i],row);add(bucket(name)[i],row);
  }
 }
 return {scope:'UNIT_AUTHORIZED',school,eligibleUnits:[...buckets.keys()],units:[...buckets].map(([unit,months])=>({unit,months})),official:false};
}
export function makeScopedHistoryXlsx(data,kind,scopeLabel){
 const model=historyReportModel(data),old=model.scope;model.scope=scopeLabel;
 if(kind==='group')model.headers[0]='Nhóm đánh giá';
 for(const s of model.sheets){
  if(kind==='group')s.title=s.title.replace(/TỔ \/ BỘ PHẬN|TỪNG TỔ/g,'NHÓM ĐÁNH GIÁ');
  s.rows=s.rows.map(r=>r[0]===old?[scopeLabel,...r.slice(1)]:r);
 }
 return makeHistoryWorkbook(model);
}
