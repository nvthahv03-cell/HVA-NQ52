# Chuẩn hóa tên cơ sở dữ liệu HVA - EPS
Giai đoạn 1: bản tương thích. Chưa đổi tên dữ liệu trên Drive.
- Chép lại 00_EPS_CORE.gs, 01_EPS_ROUTER.gs, 02_EPS_NHAN_SU_AUTH.gs và 05_EPS_TRO_LY_AI.gs trong dự án đang chạy. Giữ nguyên 03,04 nếu đã cập nhật các nghiệp vụ trước.
- Chạy EPS_CHECK_DATABASE_NAMES; phải có 10 bảng, không trùng alias, cùng ID sheet. Chạy EPS_TEST_FULL để đối chiếu với kết quả trước. Không chạy setup, không tạo lại database, không cấp lại quyền.
- Cập nhật deployment hiện tại và thử đăng nhập / đọc dữ liệu. doGet có marker databaseNameCompatibility=EPS_ALIAS_V1.
Giai đoạn 2: sau khi kiểm tra phiên bản đang phục vụ, sao lưu CSDL hạn chế truy cập, tạm dừng thao tác, đổi tên workbook HVA_NQ52_DATABASE -> HVA_EPS_DATABASE và 10 sheet NQ52_* -> EPS_* bằng một batchUpdate theo sheetId. Giữ nguyên dữ liệu, hàng tiêu đề, ID, cấu hình, quyền chia sẻ, EPS_LICH_SU_NHAP. Không tạo sheet trùng.
- Đọc lại metadata, chạy EPS_CHECK_DATABASE_NAMES (renamed=true), EPS_TEST_FULL và kiểm thử đăng nhập, truy xuất dữ liệu. Nếu cần khôi phục, đổi tên ngược theo chính ID cũ.
- Giữ các khóa Script Properties, cấu trúc dữ liệu, tên hàm và định danh API nội bộ để tránh làm mất khóa băm, phiên, kết nối hoặc gọi API cũ. Không đổi hàng loạt các chuỗi NQ52 bằng tìm/thay thế. Các file 13 module gốc là bản lưu, không nạp đồng thời với compact.
