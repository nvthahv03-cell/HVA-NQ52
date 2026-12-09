# HVA–EPS – Bộ Backend tinh gọn (6 tệp)

Nguồn: commit `9305cd3d9fa1b10bde00ea0937587073782c861c`. Đây là bộ đóng gói lại nguyên văn 13 mô-đun; chưa kết nối xác thực EDOS hay mô hình AI. Không phải bản đã nghiệm thu GAS.

| Tệp mới | Tệp nguồn thay thế |
|---|---|
| `00_EPS_CORE.gs` | `00_CORE.gs`, `03_SETUP.gs` |
| `01_EPS_ROUTER.gs` | `01_ROUTER.gs` |
| `02_EPS_NHAN_SU_AUTH.gs` | `04_NHAN_SU.gs`, `05_TAI_KHOAN.gs`, `06_PHAN_QUYEN.gs` |
| `03_EPS_NGHIEP_VU.gs` | `02_WORKFLOW.gs`, `08_BAO_CAO.gs` |
| `04_EPS_DANH_GIA.gs` | `07_QD32.gs`, `09_LANH_DAO_RASOAT.gs`, `10_KY_DANH_GIA_CAN_DOI.gs` |
| `05_EPS_TRO_LY_AI.gs` | `11_TRO_LY_MINH_CHUNG.gs`, `12_EPS_CHI_SO_THAM_DINH.gs` |

## Cài đặt an toàn
1. Sao lưu toàn bộ dự án Apps Script EPS và xác nhận đang ở đúng dự án, không phải EDOS. So sánh các tệp đang chạy với nguồn GitHub; nếu có chỉnh sửa riêng, phải hợp nhất chúng trước khi thay thế.
2. Trong bản sao thử nghiệm dự án, thay thế đúng 13 tệp nêu trên bằng sáu tệp mới; không giữ cả hai bộ vì trùng tên hàm và hằng số. Giữ nguyên các tệp ngoài danh sách và appsscript.json, không sửa dự án EDOS.
3. Không chạy initializeNQ52, createNQ52Accounts, provisionNQ52PilotAccount hoặc applyNQ52InitialPermissions chỉ vì gom tệp. Giữ nguyên Script Properties, ID dữ liệu, quyền, phiên bản chính sách. Không kết nối bản thử với dữ liệu thật để kiểm thử ghi; dùng bản sao dữ liệu hạn chế chia sẻ, tài khoản thử riêng.
4. Kiểm tra biên dịch V8, kiểm tra schema chỉ đọc checkNQ52Database(), kiểm tra đăng nhập thử, giao nhiệm vụ, báo cáo, rà soát và phân quyền bằng dữ liệu giả lập. Chạy nqEpsVerifiedIndicatorsSelfTest() và xác nhận khóa submitReport vẫn hoạt động. Chỉ triển khai phiên bản mới của Web App EPS hiện hữu khi toàn bộ ca cần thiết đạt.
5. Nếu lỗi, khôi phục bản triển khai trước đó; không xóa bảng, mật khẩu hoặc hồ sơ. Bộ 13 tệp nguồn vẫn được giữ trên GitHub để đối chiếu.

## Phạm vi
Không đổi API, tên hàm, Sheet hoặc cấu hình xác thực. Chế độ LOCAL_PILOT vẫn giữ nguyên. Việc dùng chung EDOS cần hợp đồng xác thực, quản lý phiên và phân quyền máy chủ đã kiểm chứng; không sao chép mật khẩu/hash. Bộ trợ lý hiện chỉ là kiểm tra quy tắc và chỉ số tham chiếu, chưa có AI thật.

## Kiểm tra đóng gói
13 tệp nguồn, 6 tệp đích; 123 khai báo cấp đầu dòng được rà soát, không trùng; từng nội dung tệp nguồn được giữ nguyên; khóa nộp chính thức được giữ. Kiểm tra tĩnh không thay thế chạy Apps Script.


### Cập nhật nhận diện 09/12/2026
Sáu tệp đã chuẩn hóa chú thích HVA - EPS và tên hiển thị cấu hình mặc định. Không đổi định danh kỹ thuật NQ52, tên Sheet, thuộc tính, tên database, API hoặc tên hàm. Không sửa giá trị SYSTEM_NAME đã tồn tại trong cơ sở dữ liệu. Đây là bản đóng gói bảo toàn logic, chưa tích hợp xác thực EDOS; không triển khai chính thức. Các mốc SHA nguồn ghi trong từng mô-đun là mốc đối chiếu trước chỉnh sửa nhận diện.
