# MotoCare – Ứng dụng chăm sóc xe máy cá nhân (PWA 0 đồng)

**MotoCare** là Web App / PWA tối ưu riêng cho **iPhone (Safari Add to Home Screen)**, hoạt động **100% offline**, chi phí **0 đồng** và lưu toàn bộ dữ liệu cá nhân (lịch sử xăng, bảo dưỡng, ảnh cà vẹt, bằng lái, bảo hiểm) trực tiếp trong bộ nhớ máy (IndexedDB) — không cần đăng nhập Gmail, không gửi dữ liệu cá nhân lên máy chủ bên ngoài.

## Tính năng chính
1. **Thiết lập xe lần đầu:** Chọn loại xe (Xe số / Xe tay ga / Xe côn tay), có sẵn mẫu **Honda Future 125 FI**, màu xe, biển số, ODO, dung tích bình, số khung – số máy và tự khởi tạo bộ mốc bảo dưỡng chuẩn.
2. **Màn hình chính (Dashboard):** Thẻ xe & ODO trực quan, bảng **giá xăng Hà Nội (Vùng 1)** tự cập nhật định kỳ qua GitHub Actions, vòng tròn cảnh báo bảo dưỡng và thống kê chi tiêu tháng.
3. **Đổ xăng & Quét ODO offline:** Chỉ cần nhập số tiền + ODO (hỗ trợ **📷 Quét đồng hồ ODO** bằng Tesseract.js cục bộ + tương thích Live Text iPhone); tự ghi ngày giờ, tự lấy giá xăng mới nhất, tự tính số lít, mức tiêu hao (`km/L`, `L/100km`, `đ/km`) và vẽ biểu đồ.
4. **Bảo dưỡng, Rửa xe & Nhắc nhở:** Theo dõi kép theo **Km hoặc Ngày**, nút 1 chạm *"Đã làm xong"*, nút 1 chạm xuất lịch nhắc (`.ics`) thẳng sang **Lịch iPhone**, nhật ký sửa chữa kèm ảnh hóa đơn và sổ ghi chú lỗi vặt.
5. **Két giấy tờ bảo mật:** Cà vẹt, bằng lái, bảo hiểm TNDS (tự đồng bộ ngày hết hạn sang mục Nhắc nhở), hóa đơn, số khung – số máy; khóa bằng **Mã PIN cục bộ**, chế độ che mờ riêng tư (Privacy Blur) và Copy 1 chạm.
6. **Tài chính & Sao lưu:** Biểu đồ tổng chi phí nuôi xe, quản lý phụ kiện & hạn bảo hành, danh bạ tiệm sửa/cứu hộ gọi nhanh, xuất Excel/CSV và **Sao lưu / Khôi phục 1 file** (hỗ trợ mã hóa AES-256).

## Cách cài lên iPhone (Safari)
1. Mở đường link GitHub Pages bằng **Safari**.
2. Chạm nút **Chia sẻ (Share)** ở cạnh dưới màn hình.
3. Chọn **Thêm vào MH chính (Add to Home Screen)** → **Thêm**.
4. Mở **MotoCare** từ icon ngoài màn hình chính để dùng toàn màn hình, chạy offline và nhận thông báo nhắc bảo dưỡng.
