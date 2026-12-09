# HVA - EPS | Hạng mục 01: Đăng nhập và đổi mật khẩu

Trạng thái: thiết kế kết nối và kế hoạch kiểm thử, chưa nghiệm thu. Không phải bản vá chạy thật.

## Giao thức đã đối chiếu với index.html của EDOS V5

- POST JSON getLoginPasswordMode với username; phản hồi success=true và mode INITIAL hoặc PERSONAL.
- POST JSON login với tenDangNhap, matKhau. INITIAL: ghép HVA@ và đúng 4 chữ số; PERSONAL: giữ nguyên mật khẩu nhập. Phản hồi EDOS có ok, nguoiDung, sessionToken, hetHanLuc. Không tin dữ liệu nguoiDung từ trình duyệt để cấp quyền EPS.
- POST JSON changePassword với sessionToken, matKhauCu, matKhauMoi. Sau thành công, yêu cầu đăng nhập lại; EDOS là nơi quản lý mật khẩu duy nhất.
- Không đưa mật khẩu hoặc token vào URL, log, GitHub hoặc Sheet EPS.

## Thiết kế đề xuất

1. EPS nhận diện hình thức mật khẩu bằng API EDOS đã xác minh. Không tự đoán trạng thái khi lỗi; không gửi kết quả cũ cho username mới. Không mở các lựa chọn thủ công ở chế độ chính thức.
2. Trình duyệt gửi mật khẩu trực tiếp tới Web App EDOS chính thức. Không gửi mật khẩu EDOS tới API EPS. EPS chỉ nhận phiên EDOS qua POST.
3. EPS máy chủ xác minh phiên qua tuyến chuyên dụng EDOS (chưa triển khai), chỉ trả định danh chuẩn, trạng thái hoạt động, bắt buộc đổi mật khẩu, hiệu lực phiên; không trả hồ sơ cá nhân/roles EDOS. Phải kiểm tra thực sự hết hạn, thu hồi, khóa tài khoản, trạng thái bắt buộc đổi mật khẩu ở EDOS. Không giả định nvsActor_ đáp ứng các điều kiện này khi chưa thấy mã triển khai.
4. Ánh xạ username duy nhất với danh mục EPS đã duyệt, kiểm tra người đang hoạt động và quyền EPS phía máy chủ; không tự kích hoạt toàn bộ nhân sự hoặc cấp BGH/DECIDER theo client. Phiên EPS phải kiểm tra hiệu lực EDOS khi thực hiện nghiệp vụ; đổi mật khẩu/thu hồi phiên phải chặn truy cập EPS.
5. Tài khoản chưa đổi mật khẩu phải hoàn tất đổi ở EDOS trước khi mở nghiệp vụ. Đổi mật khẩu trên EPS gọi đúng API EDOS, không tạo mật khẩu EPS riêng. Quên mật khẩu theo quy trình EDOS. Đăng xuất EPS xóa trạng thái EPS; nếu thực hiện đăng xuất toàn hệ thống cần tuyến thu hồi EDOS đã xác nhận.
6. Giữ LOCAL_PILOT và các khóa hiện tại cho đến khi thử nghiệm bản sao và triển khai đồng bộ. Không bật mode mới chỉ bằng sửa giao diện hoặc đổi Script Properties.

## Các ca nghiệm thu bắt buộc

| ID | Tình huống | Kết quả cần đạt |
|---|---|---|
| AUTH01 | Username chưa đổi mật khẩu | Tự hiện HVA@ cố định, chỉ nhập đúng 4 số |
| AUTH02 | Username đã đổi mật khẩu hoặc mật khẩu tạm QT42 | Tự hiện ô mật khẩu cá nhân |
| AUTH03 | Nhập thiếu/thừa số, kí tự không hợp lệ | Không gửi yêu cầu đăng nhập |
| AUTH04 | Mắt hiện/ẩn và chuyển tài khoản | Che mặc định; không giữ mật khẩu tài khoản cũ |
| AUTH05 | Đổi username khi truy vấn đang chạy | Bỏ qua phản hồi cũ |
| AUTH06 | API nhận diện không phản hồi | Báo rõ lỗi, không đoán chế độ |
| AUTH07 | Mật khẩu đúng, nhân sự EPS được duyệt | Vào trang chủ đúng danh tính, đúng quyền |
| AUTH08 | Mật khẩu sai hoặc tài khoản bị khóa | Không cấp phiên EPS |
| AUTH09 | Trình duyệt tự sửa username, role hoặc mustChange | Không tăng quyền hoặc vượt yêu cầu đổi mật khẩu |
| AUTH10 | Token giả, hết hạn, bị thu hồi | Máy chủ EPS từ chối mọi nghiệp vụ |
| AUTH11 | Đăng nhập lần đầu / buộc đổi | Chỉ cho đổi mật khẩu; chưa vào nghiệp vụ |
| AUTH12 | Đổi mật khẩu sai hoặc xác nhận không khớp | Báo lỗi, không đổi |
| AUTH13 | Đổi mật khẩu thành công | Mật khẩu mới dùng ở EDOS và EPS; mật khẩu cũ không còn hợp lệ |
| AUTH14 | Thu hồi/đổi mật khẩu trong EDOS | Phiên EPS cũ không tiếp tục thực hiện nghiệp vụ |
| AUTH15 | Tài khoản EDOS hợp lệ nhưng không có quyền EPS | Không tự kích hoạt hay cấp quyền |
| AUTH16 | BGH, TTCM, TPCM, GV, NV | Đúng phạm vi quyền EPS đã phê duyệt |
| AUTH17 | Đăng xuất, mở lại, nút quay lại | Không hiển thị dữ liệu riêng tư từ phiên cũ |
| AUTH18 | Kiểm tra regression EDOS và LOCAL_PILOT | Không ảnh hưởng hệ thống đang vận hành |

Tất cả ca trên đang CHƯA NGHIỆM THU. Kiểm thử bằng tài khoản được phép và dữ liệu thử, không dùng mật khẩu thật trong báo cáo.

## Điều kiện mở kết nối

Cần mã hiện hành của nvsActor_ và hàm xác minh/thu hồi phiên mà nó gọi; nhánh login, changePassword của Router EDOS và quy tắc bắt buộc đổi mật khẩu. Đối chiếu trên bản Apps Script đang vận hành, không chỉ bản vá GitHub. Cần khả năng triển khai Apps Script của quản trị viên. Sau đó mới viết bộ adapter, kiểm thử và mở kết nối thật.

Hạng mục 02 (trang chủ) chưa chuyển sang triển khai cho đến khi hạng mục 01 được người dùng kiểm tra và xác nhận.
