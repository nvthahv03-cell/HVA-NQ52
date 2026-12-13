# HVA–NQ52

Nền tảng số hỗ trợ tự báo cáo, tự đánh giá và theo dõi hiệu quả thực hiện nhiệm vụ hằng tháng của Trường THPT Hòa Vang. Bản thử nghiệm, chưa nghiệm thu chấm điểm hoặc xếp loại chính thức.

## Nhánh main
- index.html: giao diện chính, kết nối Backend NQ52.
- NQ52_CuocHop.html: trang xem trước nghiệp vụ họp đánh giá.
- assets/: nhận diện nhà trường.
- backend/: các module Google Apps Script độc lập với EDOS. README trong backend là tài liệu lịch sử cần cập nhật theo xác thực LOCAL_PILOT, không dùng hướng dẫn Firebase cũ để triển khai.

## Mã nguồn tham chiếu
Nhánh [nq52-original-html](https://github.com/nvthahv03-cell/HVA-NQ52/tree/nq52-original-html) giữ nguyên ba HTML gốc và các file trước khi dọn kho. Không đưa các HTML còn gọi Backend EDOS vào website đang vận hành.

Không đưa dữ liệu nhân sự, mật khẩu, token hoặc thông tin cấu hình riêng tư lên GitHub.

## Cổng chống tái phát lỗi EPS
- Nguồn backend đang phát triển: `backend/compact/` (7 tệp .gs). Bộ mô-đun rời trong `backend/` chỉ để đối chiếu lịch sử; không trộn hai bộ trong cùng dự án Apps Script.
- Trước mỗi thay đổi: lấy mã mới nhất, tạo nhánh sửa, kiểm tra phạm vi ảnh hưởng; không chép đè từ bản cũ.
- Chạy `node tests/eps-preflight.cjs` và `node tests/eps-task-report.cjs` tại thư mục gốc (Node 20+). Mỗi lỗi được sửa cần có ca kiểm thử tái hiện nếu khả thi.
- GitHub Actions: [EPS regression guard](https://github.com/nvthahv03-cell/HVA-NQ52/actions/workflows/eps-regression.yml). Quy trình chạy khi push main hoặc mở/cập nhật PR vào main. Chỉ hợp nhất sau khi các kiểm tra đạt. Việc bắt buộc status check trước khi merge còn phụ thuộc cấu hình bảo vệ nhánh.
- Không hạ tiêu chuẩn kiểm thử để làm xanh trạng thái. Nếu phát hiện lỗi, sửa nguyên nhân và kiểm tra lại các ca cũ. Không xóa hồ sơ thật để xử lí xung đột.
- PASS kiểm thử mã nguồn không đồng nghĩa PASS Apps Script hoặc nghiệm thu vận hành. Đối chiếu phiên bản triển khai, thử tài khoản đại diện trên dữ liệu thử, xác nhận kết quả trước khi đưa vào sử dụng. Giữ khóa nộp/xếp loại chính thức.
