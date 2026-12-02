# LONG ĐẠT MA — Experience Network

Bản MVP chạy local. `data/menu.csv` và `data/bbq-menu.csv` là hai nguồn dữ liệu riêng cho menu cơm nhà và BBQ. Airbnb vẫn là kênh đặt phòng; website này chỉ giới thiệu dịch vụ/trải nghiệm bổ sung.

## Chạy website và quản lý thực đơn trên máy
- Cần cài Node.js (không cần Microsoft Excel).
- Mở `start.bat`; website chạy tại `http://127.0.0.1:8765/`.
- Mở `http://127.0.0.1:8765/menu-manager.html` để sửa bảng, lọc/tìm/sắp xếp, nhập/xuất CSV, tạo bản sao lưu và khôi phục.
- Mở `http://127.0.0.1:8765/bbq-manager.html` để quản lý menu BBQ độc lập; dữ liệu và bản sao lưu BBQ không ghi đè menu cơm nhà.
- Bấm **LƯU THAY ĐỔI** để ghi thật vào `data/menu.csv`. Công cụ chỉ bind vào loopback trên máy này; nên dùng đúng cửa sổ server để dừng.
- `data/menu.csv` là nguồn dữ liệu thực đơn duy nhất, UTF-8 BOM, gồm 12 cột. FOOD MENU đọc dữ liệu từ API local của `server.js`; khi Manager lưu CSV, trang menu đang mở tự cập nhật. Các bản cũ lưu trong `data/backups/`.
- `data/bbq-menu.csv` dùng cùng 12 cột, lưu món BBQ, giá và trạng thái riêng; BBQ Manager dùng API `/api/bbq/*` và sao lưu trong `data/bbq-backups/`. Cả hai menu cập nhật độc lập khi Manager lưu.
- Chế độ B là local-only: trang khách không tải catalog hoặc gửi đơn lên Supabase. Đơn đặt món/dịch vụ được chuẩn bị để khách gửi qua WhatsApp; việc mở WhatsApp không tự gửi hoặc xác nhận đơn. Trang `admin.html` và các tệp Supabase cũ được giữ nguyên nhưng không tham gia luồng FOOD MENU local.
- Không mở `index.html` bằng `file://` để dùng menu: trình duyệt cần server local để đọc CSV.

## Cấu hình liên hệ
Mở `config.js`, điền `whatsappNumber` bằng số WhatsApp của doanh nghiệp theo định dạng quốc tế chỉ gồm chữ số, ví dụ `8490xxxxxxx`. Không điền số giả.

## Dữ liệu món ăn
- Danh sách 29 món cơm nhà được khởi tạo trong `data/menu.csv`; chỉ 14 món có giá đã xác nhận. 15 món cũ giữ nguyên ID/tên và để giá, mô tả, nguyên liệu, cách chế biến trống.
- `data/bbq-menu.csv` khởi tạo các mục cho bảy danh mục BBQ; giá để trống đến khi được xác nhận. Khi khách gửi yêu cầu, giỏ BBQ và thông tin đặt tiệc được gửi riêng qua WhatsApp; đó chưa phải xác nhận đặt tiệc.
- Ảnh JPG nằm trong `assets/LONG_DAT_MA_FOOD_IMAGES/food-images/`; đường dẫn trong CSV phải trỏ tới JPG trong thư mục này.
- Giỏ hàng tiếp tục lưu trên thiết bị bằng localStorage (khóa `ldm-food-cart`). Lưu CSV không gửi đơn thử.
- Chạy kiểm thử bằng `node --test tests/*.test.js`.

## Lưu ý triển khai
- Trên GitHub Pages của repository này, trang khách và menu BBQ đọc `data/menu.csv` / `data/bbq-menu.csv` tĩnh dưới base path `/long-dat-ma-experience/`. Giữ các liên kết và asset ở dạng tương đối để chúng không trỏ nhầm ra domain root.
- GitHub Pages không chạy `server.js` và không có API để lưu/backup CSV. BBQ Manager và menu manager cần local server; mở trang Manager trên GitHub Pages sẽ không đọc/lưu được dữ liệu qua API. Chạy `start.bat` rồi dùng `http://127.0.0.1:8765/bbq-manager.html` để chỉnh CSV.

## Lưu ý trước khi nhận đặt dịch vụ thật
- Đây là MVP frontend, chưa có database, đăng nhập đối tác/admin, lịch trống, thanh toán hay tính hoa hồng tự động.
- Form hiện chuyển yêu cầu sang WhatsApp nếu đã cấu hình số; nếu chưa, nó sao chép nội dung yêu cầu để gửi thủ công.
- Cần xác minh giá, đối tác, điều kiện an toàn, thời gian hoạt động và chính sách huỷ trước khi công bố dịch vụ.
- Không thu tiền phòng Airbnb trên website này. Thanh toán dịch vụ ngoài chỉ triển khai minh bạch, có xác nhận và chứng từ phù hợp.
- Email đối tác trong trang hiện là placeholder; thay bằng email thật trước khi xuất bản.
