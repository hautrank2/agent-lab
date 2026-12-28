# Kế hoạch Stage 1: BIRD Mini-Dev trên PostgreSQL

Kế hoạch triển khai cho Stage 1 trong [README](README.md). Số liệu dưới đây kiểm tra ngày 2026-12-22 trên bản phát hành mới của BIRD (cập nhật 2026-10-28); chỗ nào khác README thì theo file này.

## 1. Thay đổi so với README

| README | Thực tế | Quyết định |
| :--- | :--- | :--- |
| 148 simple / 250 moderate / 102 challenging | Bản mới: **8 / 32 / 460** | Báo cáo theo `db_id`; điểm theo `difficulty` chỉ để tham khảo |
| Tải `minidev.zip` (~800 MB) | File zip từ 06/2024, cũ hơn bộ đề mới | Dùng image `3036197201/bird-mini-dev-postgresql:20261009` (nén ~377 MB, PostgreSQL 14, có sẵn dump) |
| Nạp 4–6 DB vào Supabase 500 MB | Image chứa đủ 11 DB | **Docker local** (đã chốt): đủ 500 câu, không nhiễu mạng khi đo R-VES. Xem mục 2 |
| Xuất testcase ra Excel | HF có sẵn `data/mini_dev_postgresql.jsonl` + SHA-256 trong `manifest.json` | Đọc thẳng JSONL, kiểm tra SHA-256; Excel chỉ dùng cho báo cáo |

Số câu mỗi DB: thrombosis_prediction 86, card_games 69, formula_1 55, superhero 50, california_schools 49, financial 46, student_club 37, toxicology 32, codebase_community 31, european_football_2 31, debit_card_specializing 14.

## 2. Nơi chạy database

| | Docker local | Supabase Free |
| :--- | :--- | :--- |
| Phạm vi | Đủ 11 DB, 500 câu | Chỉ các DB vừa 500 MB (đủ 11 DB cần 1,1 GB) |
| Nạp dữ liệu | Image tự nạp khi khởi động | Lấy dump từ image rồi tự nạp, tạo role chỉ đọc |
| Đo R-VES | Không qua mạng | Phải lấy thời gian phía DB (`EXPLAIN ANALYZE`) |
| Truy cập | Chỉ khi máy này bật Docker | Từ mọi nơi, kể cả Studio đã deploy |

Đã chốt Docker local. Bộ chấm chỉ cần một URI PostgreSQL (`SCORING_PG_URI`), nên đổi nơi chạy không phải viết lại code.

Muốn dùng mà không bật Docker trên máy cá nhân: chạy cùng compose này trên VM Oracle Always Free, xem [oracle-vm.md](oracle-vm.md). Không dùng được Oracle thì đưa lên Neon, xem [neon.md](neon.md).

## 3. Hai chế độ đo

| | **Baseline** | **Agent** |
| :--- | :--- | :--- |
| Đầu vào | `prompt` cố định của BIRD | Câu hỏi + evidence, system prompt và tool `query_sql` của Studio |
| Số lượt LLM | 1 | Nhiều, tối đa `MAX_TOOL_ROUNDS` |
| Trả lời câu hỏi | Model giỏi SQL tới đâu? | Studio giúp model tốt lên bao nhiêu? |
| SQL được chấm | Khối ` ```sql ` cuối cùng | Khối ` ```sql ` cuối cùng trong câu trả lời, **không** lấy câu tool chạy sau cùng |

**Model đo:** `openai/gpt-oss-120b` qua Groq, `reasoning_effort` mặc định (`medium`), cố định cho mọi lần chạy.

BIRD **không** công bố điểm của model này trên bản mới, nên không có số để đối chiếu trực tiếp. Kiểm tra bộ chấm bằng hai cách: gold so với gold phải đạt 100%, và so từng câu với kết quả của script gốc `evaluation_*.py`. Tuỳ chọn: chạy thêm Haiku 5.5 (~0.65 USD), model có điểm công bố là 58.6 EX trên PostgreSQL.

## 4. Quy tắc chấm

- **EX:** `set(pred) == set(gold)` như `evaluation_ex.py`: bỏ qua thứ tự dòng và dòng trùng, **có** tính thứ tự cột, không thêm sai số làm tròn. Lỗi / timeout 30 giây / không có SQL = 0.
- **Soft F1:** port `evaluation_f1.py`. Hàm này ghép dòng theo vị trí, nên phụ thuộc thứ tự dòng.
- **R-VES:** chỉ khi EX = 1. Mỗi câu chạy xen kẽ gold / pred 5 lần, bỏ ngoại lệ, lấy trung bình tỉ lệ rồi quy ra mức thưởng 1.25 / 1 / 0.75 / 0.5 / 0.25. Điểm = trung bình `sqrt(reward) * 100`, câu sai tính 0. Chạy tuần tự, không song song.
- **Vận hành:** token vào / ra, USD, độ trễ, số lần gọi tool, số lần tool lỗi.
- Lỗi hạ tầng (rate limit, mất mạng) ghi riêng và chạy lại, **không** tính là model sai.
- LLM không bao giờ thấy `gold_sql`. SQL của LLM chạy bằng role chỉ có quyền `SELECT`.

## 5. Các bước

### Bước 0: Dựng database (xong)
- `agent-lab-server/scoring/docker-compose.yml`: image trên, chỉ mở cổng ở `127.0.0.1`, tạo role chỉ đọc.
- `service/scoring/bird.py`: tự tải testcase + prompt ở lần dùng đầu, kiểm tra SHA-256. Dữ liệu để ngoài git (giấy phép CC BY-SA 4.0).
- **Xong khi:** đọc được bảng của cả 11 DB, role chỉ đọc không ghi được.

### Bước 1: Bộ chấm (xong)
- `src/service/scoring/`: `bird.py`, `datasets.py` (các bộ đề), `executor.py`, `metrics.py`, `grader.py`; kiểm chứng bằng `scripts/test_scoring.py`; kiểu dữ liệu ở `src/schemas/scoring.py`.
- `executor.py` lấy đủ dòng và giá trị gốc, không qua `sql.run()`: hàm đó cắt 500 dòng, cắt chuỗi 500 ký tự và ẩn cột. Vẫn dùng kết nối chỉ đọc và chặn câu lệnh ghi.
- **Xong khi:** gold so với gold đạt EX = F1 = 100% trên 500 câu, và vài câu cố tình sai bị chấm 0, và kết quả khớp script gốc của BIRD.

### Bước 2: Chế độ baseline (xong phần code, chưa chạy hết bộ câu)
- Ghi token sử dụng ở `llm/claude.py` và `llm/openai_compat.py`; bảng giá ở `service/scoring/worker.py` (hiện chỉ có `gpt-oss-120b`).
- Chạy từ trang Scoring, lưu lịch sử vào MongoDB theo [design.md](design.md).
- Hết hạn mức Groq thì run tạm dừng rồi tự chạy tiếp từ câu còn lại (server phải đang bật).
- Kiểm tra bằng `scripts/test_scoring_api.py` (LLM giả, không tốn token).
- **Xong khi:** chạy thử 20 câu ổn, rồi chạy hết bộ câu đã chọn với `gpt-oss-120b`.

### Bước 3: Chế độ agent (xong phần code, chưa so sánh)
- Mỗi DB một data source; mỗi câu chỉ gắn đúng DB của nó (agent giới hạn 10 data source, Mini-Dev có 11).
- Đã sửa quy tắc ẩn cột ở `connectors/__init__.py`: mẫu `salt` từng khớp nhầm `hasalternativedecklimit` và `isalternative` của card_games, làm agent không thấy hai cột này.
- Yêu cầu agent kết thúc bằng đúng một khối ` ```sql `.
- **Xong khi:** có bảng so sánh baseline và agent trên cùng model, cùng bộ câu.

### Bước 4: Đo và báo cáo (xong phần code, chưa có số đo đủ bộ câu)
- Báo cáo tải ở tab History, tạo bởi `service/scoring/report.py`: tổng quan, theo DB, lý do sai (lệch số dòng / số cột / giá trị, lỗi SQL), danh sách câu sai kèm SQL.
- Chưa có báo cáo đặt hai run cạnh nhau (baseline so với agent).
- **Xong khi:** có báo cáo và nhận xét vì sao sai.

Giao diện Scoring trong Studio **nằm trong** Stage 1: danh sách testcase, chạy từng câu / nhiều câu, Passed / Failed, lịch sử. Thiết kế ở [design.md](design.md).

## 6. Hạn mức và chi phí Groq

Theo tài liệu Groq ngày 2026-12-22 cho `openai/gpt-oss-120b`. Ước tính baseline giả định ~3.000 token vào và ~2.000 token ra mỗi câu.

| | Free | Trả phí (Developer) |
| :--- | :--- | :--- |
| Request | 10 / phút, 100 / ngày | 1.000 / phút, 500.000 / ngày |
| Token | 8.000 / phút, **200.000 / ngày** | 250.000 / phút |
| Baseline 500 câu | **~12 ngày** (~40 câu / ngày) | ~1.2 USD (0.33 vào / 0.71 ra mỗi 1M token) |

Chế độ agent tốn nhiều request và token hơn cho mỗi câu, nên trên gói Free còn chậm hơn.

Nếu ở lại gói Free, chạy trước 3 DB có schema ngắn: toxicology (32), debit_card_specializing (14), superhero (50), tổng 96 câu, khoảng 2 ngày. Kết quả chỉ đại diện cho 3 DB này, không so được với điểm trên đủ 500 câu.

## 7. Rủi ro

- **Bộ đề công khai:** model có thể đã gặp câu hỏi khi huấn luyện. Dùng để so sánh tương đối, không kết luận về dữ liệu riêng.
- **Hạn mức Groq Free:** xem mục 6; Q&A hằng ngày trong Studio dùng chung hạn mức này.
- **Trần điểm:** theo BIRD, 97% số câu PostgreSQL có ít nhất một model làm đúng; đừng kỳ vọng 100%.
- **Tính ngẫu nhiên:** kết quả thay đổi giữa các lần chạy; chênh 1–2 điểm trên 500 câu chưa đủ để kết luận.
