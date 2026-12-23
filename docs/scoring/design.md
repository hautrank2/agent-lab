# Thiết kế trang Scoring

Trang Scoring quản lý các **bộ đề** (bộ đầu tiên là BIRD Mini-Dev), chọn testcase trong một bộ rồi bấm chạy để biết **Passed / Failed**, và lưu lịch sử mọi lần chạy. Quy tắc chấm: xem [stage-1-plan.md](stage-1-plan.md).

> Trạng thái: đã làm xong, gồm API, worker, lịch sử, báo cáo và ba trang `/scoring`, `/scoring/new`, `/scoring/:id`.

## 1. Architecture

```mermaid
flowchart TB
  UI["Ba trang Scoring (Next.js)<br/>xem, tạo lần chạy, một lần chạy"]
  subgraph server["FastAPI server"]
    API["Scoring API<br/>tạo lần chạy, trả ngay"]
    W["Worker nền<br/>từng câu một, giãn nhịp"]
    S["Bộ chấm<br/>EX, Soft F1, R-VES"]
  end
  LLM["Groq<br/>openai/gpt-oss-120b"]
  BIRD[("PostgreSQL BIRD<br/>Docker, role chỉ đọc")]
  M[("MongoDB<br/>bộ đề, testcase, lịch sử")]
  UI -->|"POST tạo run / GET tiến độ"| API
  API --> M
  API -->|"xếp hàng"| W
  W -->|"prompt, không có gold_sql"| LLM
  LLM -->|"SQL"| W
  W --> S
  S -->|"chạy SQL của model và gold"| BIRD
  W -->|"lưu sau mỗi câu"| M
```

- Mỗi lần bấm chạy tạo một **run**, dù là 1 câu hay nhiều câu. API trả về ngay, trang `/scoring/:id` hỏi tiến độ mỗi vài giây cho tới khi xong. Trang `/scoring` không tự cập nhật, bấm **Reload** để tải lại.
- Worker theo mẫu có sẵn của `ingestion/pipeline.py`: một luồng, server khởi động lại thì xếp hàng lại câu còn dở.
- Kết quả lưu sau **từng câu**, nên dừng giữa chừng không mất phần đã chạy.
- Groq Free có 100 request và 200.000 token / ngày. Chạm hạn mức thì SDK thử lại vài lần theo `Retry-After`; vẫn bị chặn thì run chuyển `paused`, ghi `resume_at` rồi tự chạy tiếp.
- Lỗi hạ tầng 3 câu liền thì run dừng ở `error`, tránh đốt hết danh sách khi mất mạng. Bấm Resume để chạy tiếp câu chưa chấm và câu lỗi.

## 2. ERD

```mermaid
erDiagram
  scoring_datasets ||--|{ scoring_cases : "gồm"
  scoring_datasets ||--o{ scoring_runs : "được dùng"
  users ||--o{ scoring_runs : "chạy"
  agents |o--o{ scoring_runs : "được đo"
  scoring_runs ||--|{ scoring_results : "gồm"
  scoring_cases ||--o{ scoring_results : "có lịch sử"
  users {
    ObjectId _id PK
  }
  agents {
    ObjectId _id PK
  }
  scoring_datasets {
    ObjectId _id PK
    string key UK "vd bird-mini-dev-pg-2026-10"
    string name
    string description
    string engine "PostgreSQL"
    string source_url
    int n_cases
    date created_at
  }
  scoring_cases {
    ObjectId _id PK
    ObjectId dataset_id FK "unique cùng question_id"
    int question_id UK
    string db_id
    string difficulty
    string question
    string evidence
    string gold_sql
    string prompt "prompt cố định của BIRD"
  }
  scoring_runs {
    ObjectId _id PK
    ObjectId owner_id FK
    ObjectId dataset_id FK
    ObjectId agent_id FK "null khi mode = baseline"
    string mode "baseline | agent"
    string provider
    string model
    string status "queued | running | paused | done | stopped | error"
    object totals "total, passed, failed, error"
    object metrics "ex, soft_f1, r_ves, tokens, cost_usd"
    date resume_at "khi paused vì hết hạn mức"
    date created_at
    date finished_at
  }
  scoring_results {
    ObjectId _id PK
    ObjectId run_id FK
    ObjectId case_id FK
    string status "pending | running | passed | failed | error"
    string fail_reason "wrong_result | sql_error | timeout | no_sql"
    string llm_sql
    object pred "vài dòng đầu và tổng số dòng"
    object gold
    ObjectId owner_id FK
    string answer "câu trả lời đầy đủ của LLM"
    float soft_f1
    float rves_reward
    object usage "input, output token"
    float cost_usd
    float llm_ms
    array tool_calls "chỉ khi mode = agent"
    date finished_at
  }
```

- **`error` khác `failed`:** `failed` là model trả lời sai; `error` là lỗi hạ tầng (mất mạng, hết hạn mức), không tính vào điểm và chạy lại được.
- **Lịch sử:** không ghi đè. Trạng thái hiện trên mỗi testcase là kết quả mới nhất của user; các kết quả cũ vẫn xem được.
- **Bộ đề:** một run chỉ chứa testcase của một bộ. Bản phát hành mới của bộ đề là một bộ mới, để điểm cũ vẫn so được. Thêm bộ: viết module đọc testcase như `service/scoring/bird.py` rồi khai báo ở `DATASETS` trong `service/scoring/datasets.py`. Hiện bộ chấm chỉ chạy được trên PostgreSQL; bộ dùng engine khác cần thêm executor.
- `scoring_datasets` và `scoring_cases` dùng chung cho mọi user; `scoring_runs` thuộc về người chạy.
- Dữ liệu bảng của BIRD chỉ nằm trong PostgreSQL, MongoDB chỉ giữ vài dòng xem trước.

## 3. Giao diện

| Trang | Việc |
| :--- | :--- |
| `/scoring` | Chỉ xem. Tab **Test runs**: lịch sử, bấm một dòng để mở lần chạy. Tab **Datasets**: chọn bộ đề, xem testcase và kết quả mới nhất |
| `/scoring/new` | Chọn bộ đề, chế độ, model, testcase rồi chạy; chạy xong bước tạo thì chuyển sang trang của lần chạy đó |
| `/scoring/:id` | Một lần chạy: tiến độ, điểm, kết quả từng câu, Stop / Resume, tải báo cáo Excel / Markdown |

- **Chi tiết một câu** (mở từ cả ba trang): câu hỏi, evidence, SQL của model cạnh gold SQL, hai bảng kết quả, lý do trượt, các lần chạy trước.
- Bảng cao vừa phần còn lại của trang, cuộn bên trong và giữ dòng tiêu đề. Trên màn hình hẹp, bảng cao tối đa 70% màn hình.

## 4. API

| Method | Path | Việc |
| :--- | :--- | :--- |
| GET | `/api/scoring/datasets` | Các bộ đề |
| GET | `/api/scoring/datasets/{id}/cases` | Testcase của một bộ (client tự lọc và phân trang) |
| GET | `/api/scoring/datasets/{id}/results` | Kết quả mới nhất của mỗi testcase trong bộ |
| GET | `/api/scoring/cases/{id}` | Chi tiết một câu và các lần chạy trước |
| POST | `/api/scoring/runs` | Tạo run: `dataset_id`, `case_ids`, `mode`, `provider`, `model`, `agent_id` |
| GET | `/api/scoring/runs` | Lịch sử |
| GET | `/api/scoring/runs/{id}` | Tiến độ và kết quả từng câu |
| GET | `/api/scoring/runs/{id}/report?format=xlsx\|md` | Tải báo cáo |
| POST | `/api/scoring/runs/{id}/stop`, `/resume` | Dừng / chạy tiếp |
