# Lộ trình BK

Công cụ cho sinh viên Đại học Bách khoa TP.HCM: lập kế hoạch học kỳ, tính GPA và xếp thời khóa biểu. Đây là công cụ không chính thức, kết quả chỉ để tham khảo.

## Tính năng

- **Nhập PDF chương trình đào tạo:** trích môn học, tín chỉ, điều kiện môn, khối kiến thức và kế hoạch mẫu. Không đọc được file ảnh quét.
- **Kế hoạch:** kéo thả môn giữa các học kỳ, báo môn thiếu điều kiện, tự sắp lộ trình.
- **GPA:** quy đổi hệ 10, hệ chữ và hệ 4; tính GPA cần đạt và điểm thi cần có.
- **Thời khóa biểu:** dán danh sách lớp từ MyBK, tìm lịch không trùng giờ, xuất `.ics`.

Điểm và lớp hiện sẵn khi mở lần đầu là dữ liệu mẫu.

## Chạy

Không cần cài đặt hay build. Mở `index.html` bằng trình duyệt.

Để đưa lên GitHub Pages: Settings → Pages → Deploy from a branch → `main`, thư mục `/ (root)`.

## Dữ liệu

File PDF, điểm và kế hoạch chỉ nằm trong trình duyệt của bạn. Dùng nút **Sao lưu** trước khi đổi máy hoặc xóa dữ liệu trình duyệt.

## Mã nguồn

| File | Nội dung |
| --- | --- |
| `core.js` | Đọc chương trình đào tạo và dữ liệu MyBK, tính GPA, tự sắp lộ trình, xếp lịch |
| `app.js` | Giao diện kế hoạch, điểm, khối kiến thức |
| `tkb.js` | Giao diện thời khóa biểu |
| `sample-data.js` | Chương trình mẫu Kỹ thuật Xây dựng 2026 |
| `test.js` | Kiểm thử, chạy bằng `node test.js` |

`vendor/` chứa [pdf.js](https://github.com/mozilla/pdf.js) 3.11.174, giấy phép Apache-2.0.
