# EPS 2027 — bàn giao bộ mô phỏng chính sách (25/12/2026)

## Phạm vi đã làm

Trong phân hệ 05 (tài khoản BGH), mở Điều hành 2027 → Mô phỏng đa chế độ.
Bảng này độc lập với kế hoạch, đề xuất và kết luận đang vận hành. Không gọi API mới, không lưu bản mô phỏng lên máy chủ, không chuyển kết quả thành kết luận. Nguồn quân số là danh mục EPS và điều chỉnh từng người từ kế hoạch nội bộ đang mở. Các trường hợp giả định không xác nhận tính pháp lý.

- Mẫu số XS/Tốt hoặc XS/(XS+Tốt), tỷ lệ nguyên 0–100%.
- 3 phạm vi × 2 cách xử lý phần dư, đồng thời đối chiếu 6 phương án trong 12 tháng.
- Phần dư chỉ là phần lẻ của phép chia; lựa chọn cộng dồn không phải cơ chế được xác nhận.
- Nhóm dưới 5: chờ hướng dẫn, trần thường hoặc thử 1 XS. Nhóm PHT tách khỏi Hiệu trưởng theo giả định danh mục 1 HT; PHT có thể giảm số giả định.
- Xét hè theo điều động, không xét hoặc xét cả GV theo giả định.
- Cảnh báo vượt trần tháng/nhóm/toàn trường, hiển thị phần dư, xuất Excel ghi rõ mô phỏng.
- Không thay đổi cơ chế lưu kế hoạch/chính sách nội bộ cũ. Không phải cơ chế phê duyệt chính thức mới.
- Quy mô nhóm lấy từ danh mục hiện tại; điều chỉnh làm thay đổi N. Chưa có danh mục nhân sự theo ngày hiệu lực.

## Backend Apps Script — đặc tả đề xuất, chưa triển khai

Giữ nguyên các action cũ getPlan2027, savePlan2027 và các hồ sơ xếp loại hiện hành. Chỉ sau khi thống nhất căn cứ, xử lý schema mới dưới action độc lập (tên dự kiến):
- getPolicyScenarios2027: tra cứu phiên bản, chỉ trong phạm vi quyền BGH; dữ liệu trả về có revision.
- savePolicyScenario2027: lưu nháp với trạng thái SIMULATION, kiểm tra quyền trên máy chủ, expectedRevision, idempotencyKey; cấu hình chưa được xác minh không được chọn cho kỳ chính thức.
- proposePolicy2027: BGH đề xuất phiên bản có căn cứ văn bản, phạm vi, ngày hiệu lực; không tạo kết quả xếp loại.
- approvePolicy2027: kiểm tra quyền Hiệu trưởng thực tế hoặc cấp có thẩm quyền; kiểm tra căn cứ, không chồng lấn phạm vi thời gian, không sửa kỳ đã chốt. Không tin thông tin role từ client. Không phê duyệt hồi tố.
- getPolicyAudit2027: lịch sử append-only có phân quyền; không để người dùng sửa/xóa nhật ký.

Bản ghi phiên bản đề xuất: id, version, effectiveFrom, effectiveTo, rate, denominator, scope, method, small, summer, groupMapping, legalBasis, legalVerifiedBy, legalVerifiedAt, status, createdBy, createdAt, proposedBy, approvedBy, approvedAt, supersedes, rosterRevision.
Bản ghi mô phỏng nên lưu snapshot quân số từng kỳ, cấp nhóm, giả định PHT, từng trạng thái đủ/không đủ điều kiện, phần dư, trần thông thường, cờ vượt trần. Tách riêng dự kiến và đề xuất xếp loại cá nhân, quyết định chính thức có versionId, kỳ đánh giá và thẩm quyền. Các action ghi phải dùng lock/transaction phù hợp, revision chống ghi đè, kiểm tra kiểu dữ liệu, audit và trả lỗi rõ; không tự kích hoạt chỉ vì có văn bản được nhập.

## Kiểm thử

- Chạy `node assets/eps-policy-simulator.test.mjs`. Kiểm tra công thức, 7 người, 2 PHT, mẫu số, phạm vi, ngoại lệ, hè, kiểm tra dữ liệu đầu vào, 3.402 tình huống cộng dồn.
- Kiểm thử tích hợp mock DOM: mở panel từ openPlan, tính 6 phương án, đổi cấu hình làm mất hiệu lực bản xuất trước, tính lại, không gọi API ghi.
- Kiểm thử trình duyệt thật chưa thực hiện thành công vì Chromium trong môi trường kiểm thử không có binary. Cần thử trên branch/staging giao diện di động và desktop, dữ liệu EPS thực tế và export XLSX trước khi merge.
- Backend, quyền xác thực máy chủ và cơ sở dữ liệu chưa sửa, chưa triển khai.


## Cập nhật tích hợp Backend V2 — 25/12/2026

Hai tệp Apps Script được bàn giao riêng, không đưa mã Backend lên repository công khai:
- 01_EPS_ROUTER_2027_V2.gs (thay nội dung Router hiện hành).
- 03_EPS_NGHIEP_VU_2027_V2.gs (thay nội dung nghiệp vụ hiện hành).

Đã bổ sung action được xác thực: simulatePolicy2027, getPolicyScenarios2027, getPolicyScenario2027, savePolicyScenario2027, proposePolicy2027, approvePolicySimulation2027. Máy chủ tự xây quân số từ danh mục và các điều chỉnh dự kiến đã kiểm tra; không tin số lượt client. So sánh cả sáu kết quả với Frontend trước khi bật nút lưu. Lưu snapshot tổng hợp và nhật ký thêm dòng ở sheet EPS_POLICY_SCENARIOS_2027, kiểm tra revision/roster và idempotencyKey. Chỉ BGH truy cập, chỉ DECIDER duyệt bản mô phỏng. Tất cả trạng thái đều official=false; action approvePolicy2027 khóa. Không thay đổi hồ sơ xếp loại hay cơ chế lưu kế hoạch cũ.

Kiểm thử Node: 432 lượt đối chiếu kết quả frontend/backend; kiểm thử router, quyền, dữ liệu lỗi/thay đổi, chống ghi trùng, lịch sử, khóa phê duyệt chính thức, không chạm bảng hồ sơ. Mock DOM đã kiểm tra nút xác minh/mở khóa lưu. Chưa có kiểm thử trên Apps Script/Google Sheets thật hoặc trình duyệt thật.

Triển khai thử: sao lưu dự án/phiên bản cũ; thay cả hai tệp (không tạo bản sao trùng hàm); lưu và triển khai bản thử mới. Kiểm tra doGet scenarioVersion = EPS_SCENARIO_2027_V1. Mở bản Frontend nhánh PR ở staging, phân hệ 05 bằng tài khoản BGH; đối chiếu 6 phương án, lưu thử, xem lịch sử, kiểm tra quyền DECIDER và dữ liệu cũ. Chỉ merge PR sau nghiệm thu. Không đưa bản mô phỏng vào xếp loại chính thức.
