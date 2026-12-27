# Tool mua sắm của agent

Bốn tool giúp agent tìm hàng trong catalog ShoppingBench (nạp theo [import.md](import.md)). Code ở
[shopping_tools.py](../../agent-lab-server/src/service/rag/shopping_tools.py).

| Tool | Việc |
| --- | --- |
| `find_products` | Tìm theo từ khoá; lọc shop, giá, dịch vụ; 10 sản phẩm mỗi trang, tối đa 5 trang |
| `view_products` | Xem phân loại, thuộc tính, mô tả của tối đa 10 sản phẩm |
| `check_voucher` | Tính tổng tiền, giảm giá và so với ngân sách bằng code |
| `recommend_products` | Chốt danh sách theo thứ tự món khách hỏi. [Bộ chấm](scoring.md) đọc lần gọi cuối |

## Khi nào agent có các tool này

Tự động, khi data source là PostgreSQL và có bảng `products` đủ các cột của catalog. Data source đó
**không còn** `query_sql`, nên agent không trả lời được câu thống kê kiểu "shop nào có nhiều sản
phẩm nhất". Data source khác không bị ảnh hưởng. Ẩn một cột bắt buộc (ví dụ `price`) thì data source
quay về `query_sql`.

Agent có catalog được gọi tool tối đa 16 lượt mỗi câu, thay vì 6. Agent nhúng vào web khác (embed)
không dùng data source nên cũng không có các tool này.

## Cách xếp hạng tìm kiếm

Mỗi sản phẩm được cộng điểm theo độ hiếm (IDF) của từng từ khớp; từ nằm trong tên được cộng thêm
một nửa. Ứng viên phải khớp ít nhất một trong 6 từ hiếm nhất của câu tìm. Đo ngày 26/12/2026 bằng
cách gõ nguyên câu hỏi của khách, chưa qua LLM:

| Cách xếp hạng | Số câu | Đáp án đứng đầu | Trong 10 kết quả | Trong 50 kết quả | Thời gian (trung vị) |
| --- | --- | --- | --- | --- | --- |
| `ts_rank` của PostgreSQL | 50 | 7 | 16 | 22 | 0,91 giây, có câu quá 15 giây |
| Theo độ hiếm (đang dùng) | 50 | 16 | 31 | 37 | 0,09 giây |
| Theo độ hiếm, câu chưa dùng để chỉnh | 100 | 26 | 56 | 70 | 0,13 giây |

Thời gian là của câu truy vấn, chưa gồm mở kết nối; cả lần gọi tool mất khoảng 0,3–0,7 giây.

## Đã kiểm tra

- `check_voucher` tính đúng giá trong đáp án của cả 250 câu voucher.
- Agent thật trả đúng đáp án ở một câu mỗi loại: sản phẩm, 4 món cùng shop, voucher. Đây chỉ là chạy
  thử, **chưa phải tỉ lệ đúng** trên bộ đề.

```powershell
.venv/Scripts/python.exe scripts/test_shopping_tools.py
.venv/Scripts/python.exe scripts/test_shopping_tools.py --live
```

## Hạn chế đã biết

- Groq miễn phí giới hạn token mỗi phút: câu nhiều món thường dừng giữa chừng với lỗi "Rate limit
  reached". Câu 4 món ở trên đúng với cả `gemini-flash-lite-latest` (28.000 token, 35 giây) lẫn
  `gpt-oss-120b` trên Groq (20.000 token, 70 giây), nhưng với Groq phải tự chờ hạn mức rồi gọi lại.
- Agent có thể đưa ra hơn một sản phẩm cho một món. Câu nhiều món mà làm vậy thì lệch thứ tự và bị
  chấm sai; câu một món chỉ tính sản phẩm đầu.
- Tìm theo từ, chưa theo nghĩa: "sofa" không ra "couch".
