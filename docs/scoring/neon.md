# Kế hoạch: đưa database BIRD lên Neon để test

Chuyển 11 database BIRD từ Docker local lên [Neon](https://neon.com) (PostgreSQL có sẵn, gói Free, không cần thẻ), để chấm điểm mà không phải bật Docker. Thay cho [oracle-vm.md](oracle-vm.md) khi không tạo được tài khoản Oracle.

**Trạng thái: chưa làm.** Số liệu Neon kiểm tra ngày 2026-12-24; đối chiếu lại với code ngày 2026-12-28, sau khi có ShoppingBench.

## 1. Có vừa gói Free không

| Giới hạn mỗi project ([nguồn](https://neon.com/docs/introduction/plans)) | Nhu cầu của ta | Kết luận |
| :--- | :--- | :--- |
| 1 GB dữ liệu | 11 DB nặng 1,1 GB | Phải chia **2 project**, mỗi bên khoảng 550 MB |
| 5 GB truyền ra mỗi tháng | Chạy hết 500 gold SQL trả về ~0,24 MB; một lần chấm đủ 500 câu ước tính vài MB | Dư. Trừ khi model viết SQL trả cả triệu dòng, xem mục 5 |
| 100 CU-giờ mỗi tháng, tối đa 2 CU | 50 giờ nếu luôn chạy 2 CU, 400 giờ ở 0,25 CU | Đủ; tự ngủ sau 5 phút không có truy vấn |

| Project | Database | Dung lượng | Số câu |
| :--- | :--- | ---: | ---: |
| `bird-1` | 9 database còn lại | ~550 MB | 438 |
| `bird-2` | `codebase_community`, `european_football_2` | ~553 MB | 62 |

**Không dùng chung project với ShoppingBench**: project đó đã chiếm 802 MB / 1 GB và chạy PostgreSQL 18 (xem [import.md](../shop-assist/import.md)). Tổng cộng 3 project khoảng 1,9 GB, dưới mức 20 GB của cả tài khoản.

## 2. Việc của bạn

1. Đăng nhập https://console.neon.tech, dùng lại tài khoản đang chứa ShoppingBench.
2. Tạo project `bird-1` và `bird-2`: **Postgres 14**, region **AWS Singapore** (`aws-ap-southeast-1`). Nếu không còn chọn được bản 14 thì dừng lại và báo, vì đổi phiên bản có thể làm kết quả lệch với đáp án BIRD.
3. Ở mỗi project, bấm **Connect**, **tắt Connection pooling**, copy chuỗi kết nối rồi tự dán vào `agent-lab-server/.env`. Không gửi vào chat, không commit:

   ```dotenv
   # Quyền quản trị, chỉ dùng lúc nạp. Nạp xong thì xoá hai dòng này.
   SCORING_NEON_ADMIN_1=postgresql://…
   SCORING_NEON_ADMIN_2=postgresql://…
   ```

4. Bật Docker Desktop và container `agent-lab-bird`: đó là nguồn dữ liệu để chép.
5. Chỉ bật server trên **một máy** khi đang chấm hoặc đang chuyển, nếu nhiều máy dùng chung MongoDB (xem mục 5).

## 3. Các bước triển khai

Mỗi bước phải đạt mới sang bước sau.

| # | Việc | Đạt khi |
| :--- | :--- | :--- |
| 1 | **Thử với `superhero` (10 MB)**: nạp, tạo role chỉ đọc, nối bằng `executor.connect` | Neon nhận `statement_timeout` và `default_transaction_read_only` lúc kết nối; role mới đọc được nhưng không ghi được |
| 2 | **Sửa code** (mục 4) | `test_scoring.py`, `test_scoring_api.py` (Docker local) và `test_scoring_shopping.py` đều đạt. Chạy cả ba **trước** khi sửa để có mốc so sánh |
| 3 | **Nạp 10 database còn lại** bằng `scripts/load_scoring_neon.py` | Mỗi project dưới 1 GB trong Neon Console |
| 4 | **Bạn xoá** hai dòng `SCORING_NEON_ADMIN_*` trong `.env` rồi khởi động lại server (script đã ghi sẵn URI chỉ đọc) | `.env` chỉ còn URI của `bird_ro` |
| 5 | **Kiểm tra dữ liệu và quyền**: `test_scoring_db.py` | Đủ bảng, đủ dòng, chỉ đọc, đã ANALYZE, đúng bản 14 |
| 6 | **Kiểm tra bộ chấm**: `test_scoring.py` | Gold so với gold đạt 100% trên 500 câu |
| 7 | **Chấm thử** ở `/scoring/new`: 11 câu, mỗi database một câu, khi đã tắt container local | Không có câu `error` |
| 8 | **Để yên hơn 5 phút rồi chấm tiếp 1 câu** | Neon tự thức dậy, không báo mất kết nối |

Bước 1–6 không gọi LLM. Bước 7–8 cần 12 câu, nên chạy bằng Ollama hoặc khi Groq còn hạn mức.

## 4. Thay đổi code

- **`executor.py`**: `uri()` thành `uri(db_id)`. Thứ tự ưu tiên: `SCORING_PG_URI_<TÊN_DB>`, `SCORING_PG_URI`, rồi Docker local. Không đặt biến nào thì mọi thứ chạy như hiện nay. Thông báo lỗi kết nối không còn chỉ nói về Docker.
- **`worker.py`**: file này giờ chấm cả ShoppingBench, chỉ sửa nhánh BIRD (`conn` khác `None`). `_data_source` dùng `uri(db_id)`. Sau khi LLM trả lời, kiểm tra lại kết nối và nối lại nếu đã đứt: LLM chậm hơn 5 phút thì Neon có thể đã ngủ, nếu không sửa câu đó sẽ thành `error`.
- **`scripts/load_scoring_neon.py`** (mới): dùng `pg_dump` / `pg_restore` 14 có sẵn trong container, tạo `bird_ro` với mật khẩu ngẫu nhiên, thu quyền ghi, `ANALYZE`. Database đích đã có bảng thì dừng, không ghi đè. Script tự ghi URI của `bird_ro` vào `.env` như `import_shopping_bench.py` đang làm, không in ra màn hình.
- **Client `scoring-new/index.tsx`**: với bộ BIRD, cảnh báo luôn bảo "Start Docker". Đổi thành hiện lý do server trả về (`databaseError`) như bộ mua sắm đang làm.
- **Tài liệu**: `.env.example`, mô tả đầu file `test_scoring_db.py`, và trong `agent-lab-server`: `docs/api.md`, `.claude/rules/structure.md`.

`.env` sau khi xong:

```dotenv
SCORING_PG_URI=postgresql://bird_ro:…@<bird-1>
SCORING_PG_URI_CODEBASE_COMMUNITY=postgresql://bird_ro:…@<bird-2>
SCORING_PG_URI_EUROPEAN_FOOTBALL_2=postgresql://bird_ro:…@<bird-2>
```

## 5. Rủi ro

| Rủi ro | Xử lý |
| :--- | :--- |
| Neon không nhận tham số lúc kết nối, hoặc không cho cấp `pg_read_all_data` | Tham số: rủi ro thấp, vì connector của Studio dùng cùng kiểu tham số và đã đọc được catalog trên Neon. Quyền: dự phòng bằng `GRANT SELECT` từng database, như role `shop_reader`. Bước 1 thử cả hai |
| Hai server dùng chung MongoDB: server vừa khởi động xếp hàng lại run máy kia đang chấm, một câu có thể bị chấm hai lần hoặc run báo lỗi vì máy đó không nối được BIRD | Tạm thời chỉ bật một server. Sửa hẳn cần cơ chế khoá run theo máy, nằm ngoài kế hoạch này |
| Database mở ra Internet, khác Docker local | Role chỉ đọc, mật khẩu ngẫu nhiên (Neon từ chối mật khẩu yếu như `bird_ro`), bắt buộc SSL. Dữ liệu là dữ liệu công khai |
| R-VES nhiễu do đo cả thời gian mạng | Trên Neon chỉ dùng **EX và Soft F1**. R-VES chính thức đo bằng Docker local |
| Model viết SQL trả rất nhiều dòng (trần hiện tại 1 triệu), tốn lượt truyền; hết 5 GB thì project bị tắt tới kỳ sau | Theo dõi Usage trong Console; nếu tăng nhanh thì hạ `MAX_ROWS` |
| Neon yếu hơn máy cá nhân, câu nặng chạm mốc 30 giây | Bước 6 sẽ lộ ra câu nào |

**Quay lại Docker local:** xoá các dòng `SCORING_PG_URI*` trong `.env` rồi khởi động lại server. Giữ container và volume cho tới khi xong bước 8.

Việc này không giải quyết hạn mức của Groq; muốn chấm đủ 500 câu miễn phí vẫn cần Ollama.
