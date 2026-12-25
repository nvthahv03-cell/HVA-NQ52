# EPS 2027 – triển khai danh sách xét NQ134 tách biệt

## Phạm vi

- Danh sách đánh giá nội bộ luôn giữ toàn bộ nhân sự đang hoạt động thuộc phạm vi phân quyền; không loại theo vị trí hoặc loại hợp đồng.
- Danh sách đối chiếu NQ134 riêng từng tháng, BGH mới có quyền sửa; mặc định chọn toàn bộ danh mục và cho phép bỏ chọn từng người hoặc các nhóm gợi ý. Bản đối chiếu không phải phê duyệt chính thức hoặc quyết định chi trả.
- Khi lưu lần đầu, Backend tạo bảng riêng `EPS_NQ134_SCOPE` theo cơ chế lưu phiên bản; không sửa bảng phân công, đánh giá, kết quả xếp loại hoặc dữ liệu lịch sử.
- Trường hợp nhân sự chưa có tài khoản/không khớp danh mục được hiển thị để đối chiếu, không suy diễn là chưa hoàn thành nhiệm vụ.

## Trình tự nâng cấp

1. Kiểm tra toàn bộ GitHub Actions của PR #7 đều đạt. Giữ PR ở dạng Draft cho đến khi xác nhận Backend.
2. Mở đúng dự án Apps Script đang phục vụ EPS, sao lưu nội dung các tệp hiện hành và ghi lại version triển khai. Kiểm tra ID phiên triển khai khớp URL Web App EPS trong index.html; không thay đổi quyền chạy hoặc quyền truy cập.
3. Thay nội dung đúng hai tệp trong dự án bằng mã đã kiểm thử ở nhánh `eps-2027-policy-simulator`:
   - `backend/compact/01_EPS_ROUTER.gs`
   - `backend/compact/03_EPS_NGHIEP_VU.gs`
   Giữ nguyên các tệp khác, thuộc tính script, kết nối cơ sở dữ liệu và ID Web App. Khi triển khai phiên bản mới, sử dụng deployment hiện hành.
4. Mở lại URL Web App đang dùng. Phản hồi GET phải có `version: "0.2.2"` và `nq134ScopeVersion: "EPS-NQ134-SCOPE-1"`. Không hợp nhất PR nếu chưa xác nhận cả hai dấu hiệu này.
5. Hợp nhất PR #7 sau khi kiểm thử xanh và Backend đã được kiểm chứng. Xác nhận GitHub Pages phát hành đúng commit mới.
6. Nghiệm thu bằng tài khoản được phép: BGH thấy Điều hành/Quản trị và danh mục toàn trường; TTCM/GV không có quyền quản trị NQ134. Kiểm tra danh mục đủ người, các trạng thái chưa đồng bộ, các nhóm gợi ý. Kiểm tra tháng/quý, chuyển chế độ từng tháng/tích lũy, chọn/bỏ chọn NQ134 và lưu/tải lại bản đối chiếu tháng. Không chốt kết quả thật hoặc phát hành nhiệm vụ thử bằng tài khoản thật khi chưa được duyệt.

## Khôi phục

Nếu có lỗi không tương thích, khôi phục deployment về version Apps Script trước đó và đồng thời khôi phục phiên bản giao diện tương ứng. Không xóa bảng `EPS_NQ134_SCOPE` hay lịch sử đánh giá trong khi xử lý sự cố. Không thay đổi khóa/chính sách phân quyền.
