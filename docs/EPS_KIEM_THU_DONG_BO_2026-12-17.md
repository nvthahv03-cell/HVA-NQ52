# EPS – Đồng bộ bộ giao việc, ngày 17/12/2026

## Kết quả và giới hạn
- GitHub Pages đã có nút lưu thay đổi, lưu toàn bộ và phát hành màu xanh dương, cam, xanh lá; mỗi nút cách nhau 12 px. Chỉ mục được chọn mới được phát hành.
- Máy chủ Web App hiện hữu tại thời điểm kiểm tra đọc-only trả về `systemName: HVA - EPS`, chưa có `loginPerformanceVersion`. Đây là dấu hiệu chưa triển khai mã router mới; không suy ra mọi API đều thiếu.
- Bản vá giảm số lần đọc bảng nhân sự trong một lần liệt kê nhiệm vụ, báo cáo xuống tối đa một lần ở tầng nghiệp vụ, không đổi quyền hay khóa ghi. Kiểm thử Node với 613 nhiệm vụ giả lập, 15 ca: kết quả phân quyền/chiếu báo cáo giữ nguyên. Không đo thời gian thực trên Apps Script.

## Các bước cập nhật (quản trị dự án thực hiện)
1. Sao lưu phiên bản Web App và mã Apps Script đang chạy; xác nhận đúng dự án EPS, không phải EDOS. Đối chiếu chỉnh sửa riêng trước khi hợp nhất. Bộ hiện hành trên GitHub có bảy tệp `.gs` trong `backend/compact` (00 đến 06); chỉ thay thế các mô-đun compact tương ứng, không nạp trùng bộ mã gốc.
2. Nếu đang dùng bộ compact tương ứng và các mô-đun còn lại đã đồng bộ, cập nhật `00_EPS_CORE.gs`, `01_EPS_ROUTER.gs`, `03_EPS_NGHIEP_VU.gs`. Nếu chưa rõ các mô-đun còn lại, đối chiếu cả bảy tệp, giữ nguyên cấu hình, Script Properties, quyền truy cập, `appsscript.json` và liên kết dữ liệu. Không chạy hàm khởi tạo/cấp tài khoản.
3. Biên dịch, chạy kiểm tra đọc-only trên bản sao. Thử giao việc, nhận việc và tự báo cáo với tài khoản/dữ liệu riêng trong môi trường thử nghiệm. Không phát hành nhiệm vụ thử tới nhân sự thật.
4. Sau khi nghiệm thu bản thử và quản trị duyệt, cập nhật phiên bản mới cho Web App hiện hữu, giữ nguyên URL và quyền truy cập. Không công khai thêm bất kỳ quyền hay mật khẩu nào. Nếu lỗi, quay về phiên bản triển khai trước.
5. Kiểm tra GET của Web App: `systemName: EPS`, `loginPerformanceVersion: EPS_KDF_BATCH_V1`, `assignmentReadVersion: EPS_ASSIGNMENT_READ_V2`. Marker xác nhận phiên bản mã tương ứng, không xác nhận luồng ghi đã nghiệm thu.

## Ca nghiệm thu TTCM → GV
- Đăng nhập TTCM, chọn tháng/tổ, tạo riêng một nhiệm vụ B cho GV thử nghiệm; kiểm tra nút và khoảng cách, lưu bản nháp, tải lại và thấy đúng nội dung.
- Đánh dấu riêng B, phát hành; những nhiệm vụ A chưa chọn còn trong nháp; không tạo lặp khi thử lại cùng nội dung.
- Đăng nhập GV thử, thấy đúng nhiệm vụ, nhận việc, cập nhật kết quả và lưu tự báo cáo tháng; đối chiếu TTCM thấy đúng thông tin. Kiểm tra GV ngoài phạm vi không nhìn thấy và không thao tác được.
- Kiểm tra lại trạng thái khóa nộp đánh giá chính thức. Không thay đổi phân quyền, không nộp chính thức để thử nghiệm.

## Vấn đề còn phải nghiệm thu
- Hạn mức nhiều đợt giao cộng dồn vượt 80 nhiệm vụ/tháng có thể xung đột giới hạn tự báo cáo; cần thống nhất chính sách/hạn mức trước khi thay đổi.
- Lưu toàn bộ bản nháp rồi phát hành tuần tự nhiều GV còn tạo nhiều yêu cầu mạng. Đo thời gian thực sau đồng bộ; chỉ tối ưu ghi nhiều người khi có ca kiểm thử phân quyền, lỗi giữa chừng và chống trùng.
