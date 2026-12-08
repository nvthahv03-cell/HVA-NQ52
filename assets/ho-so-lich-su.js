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
 if(!rows.length||rows[0].length!==expected.length||expected.some((h,i)=>h!==rows[0][i].trim()))throw Error('Tiêu đề cột không đúng mẫu EPS. Tải lại mẫu CSV.');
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
