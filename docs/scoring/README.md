# Kế hoạch Đánh giá LLM / Agent trên Database (Model Scoring)

Tài liệu này mô tả kế hoạch 2 giai đoạn để đo lường **Effectiveness (hiệu quả / độ chính xác)** và **Optimization (tối ưu hóa truy vấn & hiệu năng)** của các LLM/Agent truy vấn database trong **Agent Lab (Nimbus RAG Studio)**, dựa trên bộ benchmark chuẩn **BIRD-SQL**.

---

## 1. Phân vai trong hệ thống

Thay vì dùng toàn bộ pipeline có sẵn của repo benchmark, hệ thống chỉ lấy **2 thành phần dữ liệu cốt lõi** và để **Studio** tự xử lý toàn bộ luồng đánh giá:

| Nguồn | Vai trò | Thành phần sử dụng |
| :--- | :--- | :--- |
| **Hugging Face (`birdsql/bird_mini_dev`)** | Bộ đề thi & đáp án (Testcase Sheet) | 500 câu hỏi, `evidence`, `gold_sql`, `difficulty` (xuất sang Excel/CSV) |
| **GitHub (`bird-bench/mini_dev`)** | Database thật + Công thức chấm điểm | Gói `minidev.zip` (~800 MB gồm 11 DB & `database_description/*.csv`); tham khảo logic từ `evaluation_ex.py`, `evaluation_ves.py`, `evaluation_f1.py` |
| **Agent Lab Studio (Client + Server)** | Thực thi & Chấm điểm | Gọi LLM cần đo → sinh SQL → chạy Read-only trên DB → so sánh kết quả & ghi nhận chỉ số |

> **Lưu ý:** Không cần dùng thư mục `llm/` trong repo BIRD (đó chỉ là code baseline gọi GPT-4/Claude của tác giả).

---

## 2. Lộ trình 2 giai đoạn

> Kế hoạch triển khai Stage 1 và số liệu mới nhất: [stage-1-plan.md](stage-1-plan.md). ERD và architecture của trang Scoring: [design.md](design.md).

### Stage 1: BIRD Mini-Dev + Supabase (PostgreSQL)

Mục tiêu: Dựng nhanh bộ benchmark chuẩn, quy mô vừa phải, chạy trên cloud PostgreSQL (read-only) để kiểm chứng luồng chấm điểm trong Studio.

* **Bộ dữ liệu:** `BIRD Mini-Dev` (bản PostgreSQL — `mini_dev_pg`).
  * **Quy mô:** 500 testcase trên 11 database thực tế, chia 3 mức độ: `simple` (148), `moderate` (250), `challenging` (102).
  * **Dung lượng:** ~800 MB (file nén `minidev.zip`).
* **Lưu trữ trên Supabase (Free Tier):**
  * Supabase Free Tier giới hạn **500 MB database / project** (tối đa 2 project miễn phí).
  * Giải pháp: Thống kê dung lượng từng DB trong 11 DB → **chọn nạp trước 4–6 DB nhỏ** vừa trong 500 MB (vẫn đủ ~250–300 testcase chất lượng) vào 1 project Supabase, hoặc tách sang 2 project nếu muốn phủ hết.
  * Tạo user/role chỉ có quyền `SELECT` (read-only) khi kết nối vào Studio.
* **Chuẩn bị Testcase Sheet (`.xlsx` / `.csv`):**
  * Cấu trúc các cột:
    `question_id` | `db_id` | `difficulty` | `question` | `evidence` | `gold_sql` | `expected_result` *(tùy chọn)*
  * **Mẹo về `expected_result`:**
    * Nếu Studio tự chạy cả `gold_sql` và `llm_sql` rồi so sánh 2 bảng kết quả → giữ nguyên `gold_sql`.
    * Nếu Studio cần so sánh trực tiếp với đáp án tĩnh → sau khi nạp DB lên Supabase, chạy 1 script quét `gold_sql` một lần duy nhất để điền sẵn cột `expected_result` vào file Sheet.
* **Các bước thực hiện Stage 1:**
  1. Tải `minidev.zip` từ [bird-bench/mini_dev](https://github.com/bird-bench/mini_dev) và bộ testcase `mini_dev_pg` từ [birdsql/bird_mini_dev](https://huggingface.co/datasets/birdsql/bird_mini_dev).
  2. Kiểm tra dung lượng từng DB, chọn tập DB vừa hạn mức 500 MB và nạp lên Supabase.
  3. Xuất file Excel testcase đã lọc đúng theo danh sách `db_id` đã nạp.
  4. Kết nối Supabase (read-only) vào Studio, nạp kèm `database_description/*.csv` (nếu cần) làm metadata/context.
  5. Chạy đánh giá các LLM trong Studio và tổng hợp báo cáo Effectiveness & Optimization.

---

### Stage 2: BIRD Full + Google BigQuery

Mục tiêu: Mở rộng đánh giá lên quy mô lớn, đa ngành, tiệm cận môi trường dữ liệu doanh nghiệp mà không tốn tài nguyên lưu trữ trên máy local.

* **Bộ dữ liệu:** `BIRD Full` (95 database thuộc 37 lĩnh vực, ~33.4 GB).
* **Lưu trữ & thực thi:** Đẩy các database lên **Google BigQuery** (tận dụng free tier query 1 TB/tháng, không cần host DB server riêng).
* **Rủi ro & lưu ý kỹ thuật quan trọng (SQL Dialect):**
  * Toàn bộ schema và `gold_sql` của BIRD Full được viết cho **SQLite**, trong khi BigQuery sử dụng **GoogleSQL** (khác kiểu dữ liệu, hàm xử lý thời gian, `CAST`, toán tử nối chuỗi `||`, cách quote tên cột...).
  * Trước khi chạy benchmark trên BigQuery, cần có pipeline tiền xử lý:
    1. Chuyển đổi DDL/dữ liệu từ SQLite sang BigQuery.
    2. Transpile `gold_sql` từ SQLite sang GoogleSQL (ví dụ bằng `sqlglot`).
    3. Chạy kiểm thử toàn bộ `gold_sql` trên BigQuery để lọc/sửa các câu lỗi cú pháp trước khi dùng làm đáp án chuẩn.

---

## 3. Bộ chỉ số đánh giá (Scoring Metrics)

Áp dụng chuẩn đánh giá từ BIRD (`evaluation_ex.py`, `evaluation_ves.py`, `evaluation_f1.py`) kết hợp các chỉ số vận hành của Agent:

### Nhóm 1 — Effectiveness (Hiệu quả / Độ chính xác)
1. **Execution Accuracy (EX):** So sánh tập dòng kết quả trả về giữa `llm_sql` và `gold_sql` (không phân biệt thứ tự dòng). Khớp = `1`, sai / lỗi / timeout = `0`.
2. **Soft F1 / Subset Match:** Chấm điểm mềm theo mức độ trùng khớp dữ liệu bảng (tránh phạt 0 điểm tuyệt đối khi LLM trả thêm cột phụ như `id` bên cạnh `name`).
3. **Error & Timeout Rate:** Tỉ lệ câu truy vấn lỗi cú pháp SQL, sai tên bảng/cột, hoặc vượt ngưỡng timeout (ví dụ 30 giây).

### Nhóm 2 — Optimization (Tối ưu hóa & Chi phí)
1. **Query Efficiency (R-VES — Reward-based Valid Efficiency Score):**
   * Chỉ tính trên các câu trả lời đúng (`EX = 1`).
   * Đo thời gian thực thi của `gold_sql` ($t_{\text{gold}}$) và `llm_sql` ($t_{\text{pred}}$), tính tỉ lệ $R = t_{\text{gold}} / t_{\text{pred}}$ để chấm điểm tối ưu truy vấn (query cồng kềnh, thiếu filter sớm, join dư sẽ bị điểm thấp).
   * *Lưu ý khi chạy qua Cloud (Supabase/BigQuery):* Nên lấy thời gian thực thi phía DB (ví dụ `EXPLAIN ANALYZE` trên PostgreSQL hoặc `total_slot_ms` / execution time từ BigQuery job stats) để loại bỏ nhiễu độ trễ mạng.
2. **Agent Efficiency:**
   * Tổng độ trễ end-to-end (giây / testcase).
   * Tổng token tiêu thụ (input + output) và chi phí ước tính (USD / testcase).
   * Số bước gọi tool / số lần tự sửa lỗi (retry steps) của Agent.

---

## 4. Liên kết tham khảo

* **BIRD Mini-Dev (GitHub):** https://github.com/bird-bench/mini_dev
* **BIRD Mini-Dev (Hugging Face):** https://huggingface.co/datasets/birdsql/bird_mini_dev
* **BIRD Full (GitHub):** https://github.com/bird-bench/bird
