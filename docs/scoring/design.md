# Thiết kế trang Scoring

Trang Scoring quản lý các **bộ đề** (**BIRD Mini-Dev** chấm SQL, **ShoppingBench** chấm agent mua sắm), chọn testcase trong một bộ rồi bấm chạy để biết **Passed / Failed**, và lưu lịch sử mọi lần chạy. Quy tắc chấm: BIRD xem [stage-1-plan.md](stage-1-plan.md), ShoppingBench xem [scoring.md](../shop-assist/scoring.md).

> Trạng thái: đã làm xong, gồm API, worker, lịch sử, báo cáo và các trang `/scoring`, `/scoring/new`, `/scoring/:id`, `/dataset`, `/dataset/:id`, `/testcase/:id`.

> Hai hình ở mục 1 và 2 vẽ các bộ dựng sẵn. Phần chấm trên nguồn của Studio ở [mục 5](#5-chấm-trên-nguồn-của-studio).

## 1. Architecture

[![Scoring architecture](assets/architecture.png)](assets/architecture.png)

<details>
<summary>Nguồn Mermaid của hình (sửa ở đây thì xuất lại ảnh)</summary>

```mermaid
flowchart TB
  UI["Scoring pages (Next.js)<br/>runs, new run, test cases"]
  subgraph server["FastAPI server"]
    API["Scoring API<br/>creates a run, returns at once"]
    W["Background worker<br/>one thread, one case at a time"]
    T["Agent tools<br/>query_sql or shopping tools"]
    G1["SQL grader<br/>EX, Soft F1, R-VES"]
    G2["Shopping grader<br/>Success, Rule score"]
  end
  LLM["LLM provider<br/>Groq, Gemini, Ollama…"]
  EMB["Gemini Embedding<br/>compares product titles"]
  M[("MongoDB<br/>datasets, cases, history")]
  BIRD[("PostgreSQL BIRD<br/>Docker, read-only role")]
  SHOP[("Neon: product catalog<br/>read-only role")]
  UI -->|"POST run / GET progress"| API
  API <--> M
  API -->|"queue"| W
  W <-->|"read cases, save scores"| M
  W <--->|"answers never sent"| LLM
  W -->|"LLM tool calls"| T
  T -->|"BIRD, agent mode"| BIRD
  T -->|"ShoppingBench, both modes"| SHOP
  W -->|"sql dataset"| G1
  W -->|"shopping dataset"| G2
  G1 -->|"model SQL and gold SQL"| BIRD
  G2 -->|"read chosen products"| SHOP
  G2 --> EMB
```

</details>

- `scoring_datasets.kind` quyết định cách chấm: `sql` hoặc `shopping`. Bộ BIRD ở mode `baseline` không dùng tool, model chỉ trả lời một lượt.
- Mỗi lần bấm chạy tạo một **run**, dù là 1 câu hay nhiều câu. API trả về ngay, trang `/scoring/:id` hỏi tiến độ mỗi vài giây cho tới khi xong. Trang `/scoring` và `/dataset` không tự cập nhật, bấm **Reload** để tải lại.
- Worker theo mẫu có sẵn của `ingestion/pipeline.py`: một luồng, server khởi động lại thì xếp hàng lại câu còn dở.
- Kết quả lưu sau **từng câu**, nên dừng giữa chừng không mất phần đã chạy.
- Groq Free có 100 request và 200.000 token / ngày. Chạm hạn mức thì SDK thử lại vài lần theo `Retry-After`; vẫn bị chặn thì run chuyển `paused`, ghi `resume_at` rồi tự chạy tiếp.
- Lỗi hạ tầng 3 câu liền thì run dừng ở `error`, tránh đốt hết danh sách khi mất mạng. Bấm Resume để chạy tiếp câu chưa chấm và câu lỗi.

## 2. ERD

[![Scoring ERD](assets/erd.png)](assets/erd.png)

<details>
<summary>Nguồn Mermaid của hình (sửa ở đây thì xuất lại ảnh)</summary>

```mermaid
erDiagram
  scoring_datasets ||--|{ scoring_cases : "contains"
  scoring_datasets ||--o{ scoring_runs : "used by"
  users ||--o{ scoring_runs : "starts"
  agents |o--o{ scoring_runs : "scored in"
  scoring_runs ||--|{ scoring_results : "contains"
  scoring_cases ||--o{ scoring_results : "has history"
  users ||--o{ scoring_results : "owns"
  shopping_cases |o--o| scoring_cases : "copied to (ShoppingBench only)"
  users {
    ObjectId _id PK
  }
  agents {
    ObjectId _id PK
  }
  scoring_datasets {
    ObjectId _id PK
    string key UK "e.g. bird-mini-dev-pg-2026-10"
    string kind "sql | shopping"
    string name
    string description
    string engine "PostgreSQL"
    string source_url
    int n_cases
    date created_at
  }
  scoring_cases {
    ObjectId _id PK
    ObjectId dataset_id FK "unique with question_id"
    int question_id UK
    string db_id "BIRD: database name; shopping: product | shop | voucher"
    string difficulty "shopping: number of items"
    string question
    string evidence
    string gold_sql
    string prompt "fixed BIRD prompt"
    array answers "gold products, shopping only"
    object voucher "voucher cases only"
  }
  shopping_cases {
    string _id PK "loaded by the import script"
    string kind "product | shop | voucher"
    string question
    array answers
    object voucher
    string source_commit
  }
  scoring_runs {
    ObjectId _id PK
    ObjectId owner_id FK
    ObjectId dataset_id FK
    ObjectId agent_id FK "null when mode = baseline"
    string agent_name "name at run time"
    object agent_config "system_prompt, temperature, effort at run time"
    string mode "baseline | agent"
    string provider
    string model
    string status "queued | running | paused | done | stopped | error"
    string error
    object totals "total, passed, failed, error"
    object metrics "ex, soft_f1, r_ves, rule_score, tokens, cost_usd"
    date resume_at "set when paused by a rate limit"
    date created_at
    date finished_at
  }
  scoring_results {
    ObjectId _id PK
    ObjectId run_id FK
    ObjectId case_id FK
    string status "pending | running | passed | failed | error"
    string fail_reason "depends on dataset kind"
    string error
    string llm_sql "sql only"
    object pred "first rows and total row count"
    object gold
    ObjectId owner_id FK
    string answer "LLM answer, up to 20,000 characters"
    float soft_f1 "sql only"
    float rves_reward "sql only, when passed"
    float pred_ms "sql only"
    float gold_ms "sql only"
    float rule_score "shopping only"
    array checks "shopping only: item, requirement, actual, ok"
    object usage "input and output tokens"
    float cost_usd
    float llm_ms
    array tool_calls "empty for BIRD baseline"
    date finished_at
  }
```

</details>

| Bộ đề | `fail_reason` |
| :--- | :--- |
| `sql` | `wrong_result`, `sql_error`, `timeout`, `no_sql` |
| `shopping` | `no_products`, `wrong_product`, `different_shops`, `over_budget` |

- **Không có khoá ngoại thật:** MongoDB không tự kiểm tra các FK trong hình, code tự kiểm tra. `shopping_cases` nối theo thứ tự khi chép (`question_id` = 1…750), không lưu ID gốc.
- **`error` khác `failed`:** `failed` là model trả lời sai; `error` là lỗi hạ tầng (mất mạng, hết hạn mức), không tính vào điểm và chạy lại được.
- **Lịch sử:** không ghi đè. Trạng thái hiện trên mỗi testcase là kết quả mới nhất của user; các kết quả cũ vẫn xem được.
- **Bộ đề:** một run chỉ chứa testcase của một bộ. Bản phát hành mới của bộ đề là một bộ mới, để điểm cũ vẫn so được. Thêm bộ: viết module đọc testcase như `service/scoring/bird.py` rồi khai báo ở `DATASETS` trong `service/scoring/datasets.py`. Bộ chấm SQL hiện chỉ chạy được trên PostgreSQL; bộ dùng engine khác cần thêm executor. Cách chấm mới cần thêm một `kind` và một nhánh trong `worker.py`.
- `scoring_datasets` và `scoring_cases` dùng chung cho mọi user; `scoring_runs` thuộc về người chạy.
- Dữ liệu bảng của BIRD và catalog sản phẩm chỉ nằm trong PostgreSQL, MongoDB chỉ giữ vài dòng xem trước.

## 3. Giao diện

| Trang | Việc |
| :--- | :--- |
| `/scoring` | Bảng các lần chạy, bấm một dòng để mở lần chạy đó |
| `/scoring/new` | Chọn bộ đề, chế độ, model, testcase rồi chạy; chạy xong bước tạo thì chuyển sang trang của lần chạy đó |
| `/scoring/:id` | Một lần chạy: tiến độ, điểm, kết quả từng câu, Stop / Resume, tải báo cáo Excel / Markdown |
| `/dataset` | Bảng các bộ đề, bấm một dòng để mở bộ đó. **Add test cases** để chọn nguồn và cách chấm |
| `/dataset/:id` | Bảng testcase của bộ đề kèm kết quả mới nhất; tìm, lọc. Bộ lọc nằm trên URL nên quay lại đúng chỗ đang xem. Bấm câu hỏi mở hộp thoại, bấm chỗ khác trên dòng mở `/testcase/:id` |
| `/testcase/:id` | Chi tiết một testcase; câu tự nhập có **Edit** và **Delete** |

- **Chi tiết một câu** (trang `/testcase/:id`; ở các bảng testcase thì bấm câu hỏi để mở hộp thoại): câu hỏi, evidence, SQL của model cạnh gold SQL (hoặc từng yêu cầu đạt / không đạt với bộ mua sắm), hai bảng kết quả, lý do trượt, các lần chạy trước.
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

## 5. Chấm trên nguồn của Studio

Người dùng nhập testcase cho một **knowledge base, data source hoặc drive**, rồi chấm agent của mình trên đó.

```mermaid
flowchart LR
  E["evaluations<br/>source + how to grade"] --> C["testcases<br/>question + expected"]
  C --> W["Background worker"]
  W -->|"question only"| Q["Same path as Q&A<br/>agent reads this source"]
  Q --> A["Agent answer"]
  A --> G{"How to grade"}
  G -->|"sql"| S["Compare query results"]
  G -->|"answer"| J["Judge model"]
  G -->|"shopping"| R["Shopping rules"]
```

| Nguồn | Cách chấm |
| :--- | :--- |
| Data source PostgreSQL | So kết quả SQL (`sql`), hoặc giám khảo |
| Catalog ShoppingBench | Luật mua sắm (`shopping`), hoặc hai cách trên |
| Data source khác, knowledge base, drive | LLM giám khảo (`answer`) |

- **Agent:** worker gọi `prepare_turn` và `run_turn` của Q&A, chỉ thay nguồn của agent bằng nguồn đang chấm. `stream_turn` bọc `run_turn` để đổi lỗi thành event cho trang chat; worker cần lỗi gốc để biết khi nào hết hạn mức.
- **SQL:** SQL của agent và SQL đúng đều phải qua bước kiểm tra chỉ đọc, đúng bảng cho phép. Kết quả quá 1.000.000 dòng thì báo lỗi, không so bảng đã cắt. Cột bị ẩn hiện là `(hidden)`. Không đo R-VES vì phải chạy lại SQL nhiều lần trên database của người dùng.
- **Giám khảo:** trả đúng / sai kèm lý do. Trả sai định dạng hai lần, hoặc gọi lỗi, thì câu đó là `error`, không phải `failed`. Câu trả lời rỗng là `failed` mà không cần hỏi.
- **Drive:** mọi lần đọc đều lỗi thì câu đó là `error`.
- **Bản chụp:** run giữ nguồn, cách chấm, giám khảo, cấu hình agent và tool tự tạo của data source. Đổi giám khảo hoặc sửa tool chỉ ảnh hưởng run sau.
- **Sửa câu đã chấm:** tạo bản mới cùng số, ẩn bản cũ. Xoá bộ hoặc câu đã có run cũng chỉ ẩn.
- **Quyền:** testcase chỉ người tạo đọc được.
- **ShoppingBench:** chọn data source trỏ tới catalog thì 750 câu được chép vào `testcases`, bộ dựng sẵn ẩn khỏi danh sách của người đó. Run cũ vẫn mở được.

| Collection | Field |
| :--- | :--- |
| `evaluations` | `owner_id`, `source_type`, `source_id`, `source_name`, `kind`, `judge_provider`, `judge_model`, `archived` |
| `testcases` | `owner_id`, `evaluation_id`, `source_type`, `source_id`, `kind`, `number`, `group`, `question`, `expected`, `archived`; bộ mua sắm có thêm `answers`, `voucher` |
| `scoring_runs` | Thêm `evaluation`; `dataset_id` trỏ tới `evaluations` thay vì `scoring_datasets` |
| `scoring_results` | Thêm `judge_reason`, `passages`, `drive_reads`; `fail_reason` thêm `wrong_answer` |
