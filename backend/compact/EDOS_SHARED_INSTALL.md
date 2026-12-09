# HVA - EPS: xác thực chung EDOS (bản tích hợp, chưa triển khai)
Căn cứ Core EDOS người dùng cung cấp ngày 07/12/2026: nvsActor_ kiểm tra passwordVersion; nvsPwdChange_ thu hồi phiên. Không sao chép Core, mật khẩu hoặc token sang kho dữ liệu EPS. Không tự kích hoạt hàng loạt người dùng.

## EDOS V5
1. Sao lưu phiên bản đang chạy. Thêm module từ `../integration/EDOS_EPS_SESSION_BRIDGE.gs`. Không thay Core, không thay login/changePassword đang vận hành.
2. Trong doPost của Router EDOS (trước nhánh login) thêm đúng tuyến: `if (['epsAuthHealth','epsValidateSession'].includes(action)) return edosEpsBridge_(action,payload);`
3. Đối chiếu tên biến payload với Router hiện hành. Kiểm tra cấu trúc nguồn nhân sự cột tên đăng nhập và trạng thái. Tạo Script Property EDOS_EPS_BRIDGE_ENABLED=1 sau khi đối chiếu. Deploy phiên bản mới giữ URL hiện hành. Kiểm tra EDOS login/đổi mật khẩu/phiên cũ trước khi mở EPS.

## EPS
1. Chép lại hai module 00_EPS_CORE.gs và 01_EPS_ROUTER.gs. Không nạp module EDOS vào EPS. Giữ các bảng và thuộc tính hiện tại.
2. Chạy EPS_CHECK_EDOS_BRIDGE: bridgeReady phải true. Chưa chuyển mode nếu false. Giữ nguyên active của các tài khoản, không copy mật khẩu.
3. Chỉ sau khi kiểm thử bridge, đổi NQ52_AUTH_MODE thành EDOS_SHARED và cập nhật deployment EPS. DoGet chỉ công bố EDOS_SHARED nếu bridge sẵn sàng. Kiểm thử tài khoản đã được kích hoạt có thẩm quyền, sau đó duyệt danh sách kích hoạt EPS theo chính sách nhà trường. Hiện chỉ có 1 tài khoản active theo log 14:28; 77 tài khoản khác chưa được mở. Không tự sửa quyền TPCM.
4. Các phiên pilot và shared được phân tách theo digest. Mỗi yêu cầu shared phải có phiên EPS hợp lệ và phiên EDOS hợp lệ, danh mục nhân sự đang hoạt động và quyền EPS đã cấp. Không ghi token thô vào Sheet; không dùng thông tin mật khẩu trong bản sao nhân sự.

## Nghiệm thu bắt buộc (chưa chạy GAS)
Tài khoản khởi tạo -> bắt đổi mật khẩu trước nghiệp vụ; mật khẩu cá nhân; mật khẩu sai; mật khẩu mặc định cũ sau đổi; EDOS token hết hạn/thu hồi; token giả; tài khoản chưa active/ineligible; tài khoản TEST EDOS bị loại; role scope; logout EPS; mất kết nối EDOS fail closed; không log password/token; giữ khóa submitReport. Không mở chính thức trước khi các ca này PASS. EPS logout thu hồi phiên EPS, không đăng xuất các thiết bị EDOS khác.
