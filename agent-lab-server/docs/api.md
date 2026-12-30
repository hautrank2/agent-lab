# Agent API — Nimbus RAG Studio

> Mặc định mới: Gemini Embedding + Groq LLM, không dùng model embedding local.
> Xem [cấu hình cloud và chuyển dữ liệu cũ](cloud-embedding.md).

Backend cho RAG Studio: **knowledge base** (kho tài liệu) → **chunk + vector** trong MongoDB → **agent** (LLM + system prompt + các kho được đọc + **data source** là database ngoài được truy vấn chỉ đọc) → **hội thoại** lưu lịch sử. Kèm endpoint **Lab** để học từng bước, và endpoint **ask** để tích hợp agent vào ứng dụng khác.

| Mục | Giá trị |
|-----|---------|
| Base path | `/api` |
| Tag (Swagger) | `agent` |
| Database | MongoDB (`MONGODB_URI`, `MONGODB_DB` trong `agent-lab-server/.env`) |
| Auth | Token Bearer: `POST /api/auth/login` → header `Authorization: Bearer <token>` cho **mọi** endpoint (kể cả `/ask`). Xem [Xác thực](#xác-thực). API key LLM nằm trong `.env`, **không** nhận từ client |
| Client | `../agent-lab-client`: console `/`, hỏi đáp `/qa` |
| Hướng dẫn học | [`docs/rag-guide.md`](rag-guide.md) |

## Cấu hình (`agent-lab-server/.env`)

| Biến | Mặc định | Ý nghĩa |
|------|----------|---------|
| `MONGODB_URI` | *(trống → API trả 503)* | Atlas `mongodb+srv://…`, local `mongodb://localhost:27017`, hoặc `mongomock://` (RAM, mất khi restart) |
| `MONGODB_DB` | `ai4us_agent` | Tên database |
| `AGENT_VECTOR_SEARCH` | `local` | `local` (numpy, mọi MongoDB) hoặc `atlas` (`$vectorSearch`) |
| `AGENT_ATLAS_INDEX_PREFIX` | `chunks_` | Tên index Atlas cho Gemini: `chunks_gemini_embedding_001` |
| `AGENT_STORAGE_BACKEND` | `local` | Nơi lưu file gốc (để xử lý lại): `local` (ổ đĩa server) hoặc `r2` (Cloudflare R2, bucket private) |
| `AGENT_STORAGE_DIR` | `storage/agent` | Thư mục file gốc khi backend `local` |
| `R2_ENDPOINT` *(hoặc `R2_ACCOUNT_ID`)*, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | | Cấu hình khi backend `r2`. Thiếu biến nào thì upload / xử lý trả `503`. Không cần Public Development URL |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | | Gemini tạo embedding; Groq là LLM mặc định. Cần cả hai cho luồng RAG mặc định |
| `ANTHROPIC_API_KEY`, `OPENROUTER_API_KEY` | | Key cho các LLM khác, tuỳ chọn |
| `<PROVIDER>_MODEL`, `<PROVIDER>_BASE_URL` | | Ghi đè model / địa chỉ mặc định của từng provider |
| `AGENT_URL`, `AGENT_MODEL` | | LLM local (Ollama): địa chỉ gốc của server (vd `http://localhost:11434`, tự thêm `/v1`) và model mặc định |
| `CUSTOM_API_KEY` | | Key cho LLM bên ngoài (provider `custom`) nếu server đó cần — key không bao giờ nhận từ client |
| `AGENT_DATA_SOURCES` | *(tắt)* | `1` = bật data source. Tắt thì mọi endpoint `/data-sources` trả `403` và agent bỏ qua data source đã gắn. Mọi tài khoản đã đăng nhập đều dùng được; URI database lưu ở server |
| `AGENT_URL_DOCS_ALLOW_PRIVATE` | *(tắt)* | `1` = tài liệu URL được tải qua `http` và tới địa chỉ nội bộ (localhost, LAN). Chỉ bật trên máy dev |
| `AGENT_TRUST_PROXY` | *(tắt)* | `1` khi API đứng sau reverse proxy: route public lấy IP khách từ phần tử cuối của `X-Forwarded-For` để giới hạn request. Không bật khi API lộ trực tiếp ra Internet (khách tự đặt được header) |
| `AGENT_EMBED_KEY_RATE_PER_MIN` | `60` | Tổng số câu hỏi mỗi phút của một khoá embed (mọi IP cộng lại) |
| `AGENT_GUEST` | *(bật)* | `0` = tắt [các trang khách](#trang-khách-trial-explorechallenge) (`403`) |
| `AGENT_GUEST_PROVIDER`, `AGENT_GUEST_MODEL` | `groq` / model mặc định | LLM trả lời khách; khách không đổi được |
| `AGENT_GUEST_DAILY_LIMIT` | `300` | Tổng số câu hỏi của mọi khách mỗi ngày (UTC), đếm trong RAM nên về 0 khi restart |
| `AGENT_ONEDRIVE` | *(tắt)* | `1` = bật Drive. Tắt thì mọi endpoint `/drives` trả `403` và agent bỏ qua drive đã gắn. Chỉ bật trên server không public |
| `ONEDRIVE_CLIENT_ID` | — | Application (client) ID mặc định cho drive không nhập riêng |
| `AUTH_SESSION_DAYS` | `7` | Thời hạn một phiên đăng nhập (token) |
| `AUTH_DEFAULT_USERNAME`, `AUTH_DEFAULT_PASSWORD` | `hautrank2` / `Admin@123` | Tài khoản tạo tự động khi collection `users` còn rỗng. **Đổi mật khẩu ngay sau lần đăng nhập đầu** |

## Dữ liệu (collections)

```
knowledge_bases  {name, description, embedding_model, chunk_size, chunk_overlap, revision,
                  sync_hook_hash (SHA-256 của secret webhook, tuỳ chọn), created_at, updated_at}
documents        {kb_id, filename, ext, size, content_hash, status, error, n_pages, n_chars, n_chunks,
                  embedding_model, chunk_size, chunk_overlap, processing_ms,
                  storage_key: "knowledge_base/<kb_id>/<doc_id><ext>" (khoá file gốc trong storage),
                  source: upload|url, source_url, last_synced_at, last_sync_error, ...}
chunks           {kb_id, document_id, index, page, text, n_chars, embedding_model,
                  vectors: {bge_m3: [1024 số]} | {e5_small: [384 số]}}
agents           {name, description, color, provider, model, base_url, system_prompt, temperature,
                  effort, label_ids[], knowledge_base_ids[], data_source_ids[], top_k, min_score, history_turns, suggestions[]}
agent_labels     {owner_id, label_id (unique theo owner_id), title, created_at}
data_sources     {name, description, type: mongodb|postgres|mysql|huggingface, uri (có mật khẩu, không trả ra API),
                  database, all_tables, tables: [{name, description, hidden_fields[]}], row_limit, timeout_s,
                  table_schemas: [{name, fields: [{name, type}], n_rows}], inspected_at,
                  tools: [{id, name, description, parameters: [{name, type, description, required}], table, query, order_by}], ...}
users            {username (unique), password_hash: "pbkdf2_sha256$<vòng>$<salt>$<hash>", password_changed_at, ...}
sessions         {token_hash (SHA-256 của token, unique), user_id, created_at, expires_at (TTL index)}
conversations    {agent_id, owner_id, title, n_messages, created_at, updated_at,
                  source: "embed", embed_id, visitor_id (chỉ có ở hội thoại của khách qua widget)}
embeds           {agent_id, owner_id, key: "pk_…" (unique), name, allowed_origins[], enabled,
                  rate_limit_per_min, title, greeting, created_at, updated_at}
messages         {conversation_id, role, content, status: done|error|stopped, error,
                  meta: {provider, model, retrieval, tool_calls[], prompt[], llm_ms, temperature}, created_at}
scoring_datasets {key (unique), kind: sql|shopping, name, description, engine, source_url, n_cases}
scoring_cases    {dataset_id, question_id (unique cùng dataset_id), db_id, difficulty, question, evidence, gold_sql, prompt,
                  answers[], voucher (chỉ bộ mua sắm)}
shopping_cases   {_id, kind: product|shop|voucher, question, answers[], voucher, source_commit} — do scripts/import_shopping_bench.py nạp
evaluations      {owner_id, source_type: knowledge_base|data_source|drive, source_id, source_name, kind: sql|shopping|answer, judge_provider,
                  judge_model, archived, created_at}
testcases        {owner_id, evaluation_id, source_type, source_id, kind, number, group, question, expected, archived, created_at}
scoring_runs     {owner_id, dataset_id (scoring_datasets hoặc evaluations), evaluation: {source, kind, judge} | null, agent_id, agent_name,
                  agent_config: {system_prompt, temperature, effort, top_k, min_score} | null,
                  mode: baseline|agent, provider, model,
                  status: queued|running|paused|done|stopped|error, error, totals, metrics, resume_at, created_at, finished_at}
scoring_results  {run_id, owner_id, case_id, status: pending|running|passed|failed|error, fail_reason, llm_sql, answer, error,
                  pred, gold (vài dòng đầu), pred_ms, gold_ms, soft_f1, rves_reward, rule_score, checks[], usage, cost_usd, llm_ms, tool_calls[], finished_at}
```

- Index tạo tự động ở lần kết nối đầu (vd unique `(kb_id, content_hash)` để chặn upload trùng trong một kho).
- Vector nằm ở `vectors.<model>`: mỗi model một đường dẫn, vì Atlas Vector Search index cố định số chiều theo field.
- `revision` của kho tăng mỗi khi tập chunk đổi → cache vector (chế độ `local`) biết khi nào phải tải lại.

## Luồng xử lý

```
Upload (202, trả ngay) → lưu file gốc + document "queued"
   └─ worker nền (1 luồng): queued → processing → tách chữ → chia chunk → embedding → insert chunks → ready | error
Hỏi:  câu hỏi → embedding (theo model của từng kho) → top-k cosine (local: numpy / atlas: $vectorSearch)
      → prompt = system prompt + lịch sử + <context>[1]…[k]</context> + câu hỏi → LLM stream → lưu message
```

Server khởi động lại giữa chừng → tài liệu `processing`/`queued` được xếp hàng lại ở lần kết nối DB đầu tiên.

## Quy ước chung

- Body JSON (trừ upload: `multipart/form-data`). Id là chuỗi ObjectId 24 ký tự hex.
- Lỗi: JSON `{ "detail": "..." }` — `400` dữ liệu sai · `401` thiếu / sai / hết hạn token · `403` không phải chủ sở hữu / tính năng tắt / website không được nhúng · `404` không tồn tại · `422` validation (detail là mảng) · `429` vượt giới hạn request (route public, kèm `Retry-After`) · `502` LLM báo lỗi (ask) · `503` chưa cấu hình / mất kết nối MongoDB.
- Mọi endpoint là `def` (threadpool) — embedding và pymongo không chặn event loop.
- Lỗi không dự kiến trả `500` với `{"detail": "Internal server error"}`;
  chi tiết exception được ghi vào log server.

---

## Xác thực

Mọi endpoint dưới `/api` cần header `Authorization: Bearer <token>`, trừ `POST /auth/login`,
`GET /drives/oauth/google/callback` (Google chuyển trình duyệt về, đã kiểm tra bằng `state`)
và các route [public](#public-không-cần-token) `/public/...` (guest playground, embed widget, webhook sync).
Thiếu / sai / hết hạn token → `401` kèm `WWW-Authenticate: Bearer`.

| Method | Path | Mô tả |
|--------|------|-------|
| POST | `/auth/login` | Body `{username, password}` → `{token, expires_at, user}`. Sai tài khoản / mật khẩu → `401` |
| POST | `/auth/logout` | Huỷ token đang dùng → `204` |
| GET | `/auth/me` | Tài khoản của token: `{id, username, created_at, password_changed_at}` |
| POST | `/auth/change-password` | Body `{current_password, new_password}` → user. Mật khẩu mới ≥ 8 ký tự, có chữ hoa, chữ thường, chữ số. Sai mật khẩu hiện tại → `400`. Thành công thì mọi phiên **khác** của tài khoản bị đăng xuất |

- Server chỉ lưu SHA-256 của token; mật khẩu băm PBKDF2-SHA256 (600 000 vòng, salt riêng).

### Dữ liệu theo người dùng

- Knowledge base, agent, data source, drive và hội thoại có `owner_id` (người tạo).
  Dữ liệu có từ trước khi có đăng nhập được gán cho tài khoản mặc định ở lần dùng đầu.
- `GET /knowledge-bases`, `/agents`, `/data-sources`, `/drives` nhận `?scope=mine` (mặc định)
  hoặc `?scope=all`. Mỗi mục có `owner_id` và `is_mine`.
- Mục của người khác: **xem và dùng được** (đọc chi tiết, tìm trong kho, gắn vào agent của mình,
  agent đọc drive đó khi trả lời), nhưng sửa / xoá / upload / xử lý lại / đăng nhập drive /
  kiểm tra link chỉ chủ sở hữu được làm — người khác nhận `403`.
- **Hội thoại (Q&A) chỉ của bản thân**: danh sách chỉ trả hội thoại của mình; mở / đổi tên /
  xoá / gửi tin vào hội thoại của người khác trả `404`; chỉ tạo hội thoại với agent của mình
  (agent người khác → `403`, hãy Duplicate agent đó).
- File gốc (`/documents/{id}/file`) cũng cần token: client tải bằng `fetch` thành blob rồi mở / tải về.

## Tổng quan

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/config` | Model embedding, provider LLM (`configured` = đã có key), trạng thái DB, system prompt mặc định, `prompt_presets` (mẫu prompt theo phòng ban: `{id, label, prompt}`), giới hạn upload |
| GET | `/llm-models?provider=&base_url=` | Model chat đang có: `ollama` / `custom` hỏi thẳng `GET <url>/models` (bỏ model embedding), cloud trả danh sách gợi ý. Trả `{provider, base_url, models[], error}` — lỗi kết nối nằm trong `error`, không trả 5xx |
| GET | `/overview` | Trạng thái DB + số lượng kho / tài liệu / chunk / agent / hội thoại / tin nhắn |
| GET | `/dashboard?days=30&model=` | Hiệu suất Q&A theo model, loại KB và loại data source; `days=0` lấy toàn bộ, `model` có dạng `provider/model` |

### Scoring (`/scoring`)

Chấm LLM / agent theo bộ đề. `dataset.kind` cho biết cách chấm:

- `sql` — BIRD Mini-Dev (500 câu). Cần container BIRD: `docker compose -f scoring/docker-compose.yml up -d --wait`.
- `answer` — testcase tự nhập, LLM giám khảo so câu trả lời với đáp án. `metrics` chỉ có `ex`; kết quả từng câu có `judge_reason`, `passages[]`, `drive_reads[]`. Token và chi phí không tính giám khảo.
- `shopping` — ShoppingBench (750 câu). Cần chạy `scripts/import_shopping_bench.py`, `SHOP_PG_READER_URI` và `GEMINI_API_KEY`. Luật chấm: [docs/shop-assist/scoring.md](../../docs/shop-assist/scoring.md). `db_id` là loại câu (`product`, `shop`, `voucher`), `metrics.ex` là phần trăm câu đạt, `metrics.rule_score` là phần trăm yêu cầu đạt; `soft_f1`, `r_ves`, `gold_sql`, `llm_sql` để trống. Cả hai `mode` đều có tool mua sắm.

Thiết kế: [docs/scoring/design.md](../../docs/scoring/design.md). Client: `/scoring` (các lần chạy), `/scoring/new` (chạy một hoặc nhiều agent), `/scoring/compare?runs=a,b` (so sánh 2–4 lần chạy), `/scoring/stats` (thống kê, so sánh agent từ các run đã chạy), `/scoring/:id` (một lần chạy), `/dataset` (các bộ đề), `/dataset/:id` (testcase của một bộ), `/testcase/:id` (một testcase). Run chỉ người tạo đọc được.

| Method | Path | Mô tả |
|--------|------|-------|
| GET | `/scoring/datasets` | Các bộ có `listed=True` trong `DATASETS` (hiện chỉ ShoppingBench). BIRD và bộ testcase tự nhập không nằm trong danh sách nhưng vẫn mở được bằng id |
| POST | `/scoring/evaluations` | `{source_type, source_id, kind, judge_provider, judge_model}` → 201, một bộ rỗng. `answer` cần giám khảo; `sql` chỉ cho data source PostgreSQL; `shopping` cần bảng catalog và chép luôn 750 câu. 400 nếu nguồn đã có bộ cùng `kind` |
| PATCH | `/scoring/evaluations/{id}` | `{judge_provider, judge_model}`: đổi giám khảo cho run sau |
| DELETE | `/scoring/evaluations/{id}` | Bỏ bộ testcase; nguồn và run cũ giữ nguyên |
| POST | `/scoring/evaluations/{id}/testcases` | `{question, expected, group}` → 201. `expected` là SQL đúng khi `kind=sql`, được kiểm tra chỉ đọc và đúng bảng cho phép |
| POST | `/scoring/evaluations/{id}/testcases/import` | Multipart `file`: CSV UTF-8 ≤ 5 MB, cột `question`, `expected`, `group` (tuỳ chọn), phân cách `,` hoặc `;`. Một dòng sai thì không thêm câu nào → `{added}` |
| PUT | `/scoring/testcases/{id}` | Sửa câu. Câu đã có trong một run thì trả bản mới với **id mới**, bản cũ được ẩn |
| DELETE | `/scoring/testcases/{id}` | Bỏ câu; đã có trong một run thì chỉ ẩn |
| GET | `/scoring/datasets/{id}/cases` | `{dataset, database_error, cases[]}`; `database_error` khác null = container BIRD / catalog chưa sẵn sàng. 400 nếu chưa import testcase ShoppingBench |
| GET | `/scoring/cases/{id}` | Câu hỏi, `gold_sql` hoặc `requirements` (yêu cầu từng món), 50 lần chạy gần nhất của mình (`results[]`; câu mua sắm có `checks[] {item, requirement, actual, ok}`) |
| GET | `/scoring/datasets/{id}/results` | Kết quả mới nhất của mỗi testcase trong bộ |
| GET | `/scoring/datasets/{id}/stats` | Các run đã chạy, gộp theo agent + model: `{key, agent_id, agent_name, provider, model, n_runs, last_run_at, results[] {case_id, group, passed, rule_score, llm_ms, tokens, cost_usd}}`. Câu chạy nhiều lần chỉ tính lần mới nhất; bỏ câu lỗi hạ tầng |
| POST | `/scoring/runs` | `{dataset_id, case_ids[1..2000], mode, provider, model, agent_id}` → 201, chạy nền. `mode=agent` cần agent của mình; chưa hỗ trợ provider `custom`. Bộ có `source_type` bắt buộc `mode=agent`: agent đọc đúng nguồn đó thay cho nguồn của nó, qua cùng đường với trang Q&A. 400 nếu nguồn chưa sẵn sàng hoặc có testcase không thuộc bộ |
| GET | `/scoring/runs`, `/scoring/runs/{id}` | Lịch sử (100 run gần nhất của các bộ đang hiện); tối đa 4 run chạy cùng lúc; tiến độ, điểm và kết quả từng câu kèm câu hỏi (`results[].case`). Chi tiết có `agent_config`: cấu hình agent chụp lúc tạo run, `null` khi `mode=baseline` hoặc run cũ chưa lưu; `evaluation`: nguồn, giám khảo và `tools` (tool tự tạo của data source lúc tạo run), `null` với bộ dựng sẵn |
| GET | `/scoring/runs/{id}/report?format=xlsx\|md` | Tải báo cáo: tổng quan, theo database (hoặc loại câu) / độ khó, lý do sai, SQL hoặc sản phẩm từng câu. 400 nếu run chưa chấm câu nào |
| POST | `/scoring/runs/{id}/stop` | Dừng sau câu đang chạy |
| POST | `/scoring/runs/{id}/resume` | Chạy tiếp câu chưa chấm và câu `error` |

`failed` = model trả lời sai; `error` = lỗi hạ tầng, không tính vào điểm.

### Dashboard hiệu suất

Client: `/dashboard`. Response gồm `generated_at`, `days`, tổng hiện tại
`knowledge_bases`, `data_sources`, `agents`, danh sách `models` trong khoảng thời
gian, `summary`, `by_model`, `by_knowledge_type`, `by_source_type`.
Mỗi dòng gồm `provider`, `model`, `category`, `stats`.

- `requests`, `completed`, `errors`, `stopped`: lượt assistant, không đếm câu hỏi user.
- `samples`, `avg_total_ms`, `avg_llm_ms`: mẫu hoàn tất có đủ thời gian.
  Tổng = retrieval + LLM; LLM đã bao gồm tools nên không cộng source thêm lần nữa.
- `retrieval_samples`, `avg_retrieval_ms`: số lượt truy xuất KB và thời gian TB.
- `source_samples`, `source_errors`, `avg_source_ms`: số truy vấn thành công có số
  đo, số truy vấn lỗi và thời gian TB mỗi truy vấn thành công.
- Không có mẫu trả `null`, không thay bằng 0. Trung bình tổng được tính trực tiếp
  từ mẫu, không lấy trung bình của trung bình từng model.
- Loại KB là model embedding; lượt dùng nhiều loại kho hiển thị tổ hợp model vì
  retrieval hiện chỉ đo thời gian chung. Một lượt có thể xuất hiện ở nhiều nhóm
  data source; không cộng số lượt giữa các nhóm.
- Chỉ dùng lịch sử Q&A hiện còn lưu; Ask API không lưu nên không được thống kê.
  Lượt lỗi/dừng không tham gia trung bình thời gian toàn lượt. Bộ lọc thời gian
  tính lùi từ hiện tại; tổng kho, nguồn và agent không phụ thuộc bộ lọc.
- Endpoint không trả nội dung hội thoại, prompt, câu truy vấn hoặc URI database.

## Knowledge base

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/knowledge-bases` | | `KnowledgeBase[]` (kèm `n_documents`, `n_ready`, `n_chunks`) |
| POST | `/knowledge-bases` | `{name, description?, embedding_model?, chunk_size?, chunk_overlap?}` | `201 KnowledgeBase` |
| GET | `/knowledge-bases/{id}` | | `KnowledgeBase` |
| PATCH | `/knowledge-bases/{id}` | field muốn đổi | `{knowledge_base, reindexed}` |
| DELETE | `/knowledge-bases/{id}` | | `204` — xoá tài liệu, chunk, file gốc; gỡ khỏi agent |
| POST | `/knowledge-bases/{id}/search` | `{query, top_k?, min_score?}` | `Retrieval` — thử Retrieval, không gọi LLM |

`chunk_overlap` ≤ `chunk_size / 2`. PATCH đổi `embedding_model` / `chunk_size` / `chunk_overlap` → xoá mọi chunk của kho và xử lý lại toàn bộ tài liệu (`reindexed` = số tài liệu).

## Tài liệu

| Method | Path | Trả về |
|--------|------|--------|
| GET | `/knowledge-bases/{id}/documents` | `Document[]` mới nhất trước |
| POST | `/knowledge-bases/{id}/documents` | `202 {documents, skipped}` — field `files` lặp cho mỗi file |
| POST | `/knowledge-bases/{id}/documents/url` | Body `{url, filename?}` → `202 Document` (`source: "url"`). Hỗ trợ file tài liệu và trang web HTML. Xem [Tài liệu từ URL](#tài-liệu-từ-url) |
| POST | `/knowledge-bases/{id}/documents/url/discover` | Body `{url, max_pages?, max_depth?}` → `{base_url, items[], truncated}` — quét danh sách subpath thuộc URL website |
| POST | `/knowledge-bases/{id}/documents/url/batch` | Body `{urls[]}` → `202 {documents, skipped}` — nạp hàng loạt nhiều URL đã chọn |
| POST | `/documents/{id}/sync` | `{document, changed}` — tải lại URL; `changed=false` khi nội dung không đổi |
| POST | `/knowledge-bases/{id}/sync-hook` | `201 {kb_id, path, secret}` — tạo / đổi secret webhook sync kho. Secret **chỉ trả một lần** |
| DELETE | `/knowledge-bases/{id}/sync-hook` | `204` — tắt webhook |
| GET | `/documents/{id}` | `Document` — trạng thái và `processing_steps`, không đọc lại file hoặc tải vector; dùng để poll tiến độ |
| GET | `/documents/{id}/processing-data?kind=sections&offset=0&limit=5` | `{document_id, run_id, kind, offset, limit, total, items[]}` — nội dung thật của lần xử lý hiện tại, có phân trang; `kind=sections\|chunks\|vectors`, `offset>=0`, `1<=limit<=20` |
| GET | `/documents/{id}/chunks` | `{document, chunks[], pipeline}` — mỗi chunk có `overlap_chars` + `vector {dim, norm, preview[32]}`; `pipeline` gồm `storage_backend`, `storage_key`, `storage_location` (đường dẫn hoặc `r2://bucket/key`), các section sau khi tách chữ, model / field vector |
| GET | `/documents/{id}/vectors` | `{document_id, embedding_model, dim, vector_field, chunks[{index, page, vector[dim]}]}` — vector đầy đủ, làm tròn 5 chữ số |
| GET | `/documents/{id}/reader` | `{document_id, sections[{page, text, spans[{index, start, end}]}], unmatched[]}` — toàn bộ chữ đã tách theo trang / sheet, vùng của từng chunk là `text[start:end]` (so khớp bỏ khoảng trắng). Dùng cho trang trình đọc `/document/:id` |
| GET | `/documents/{id}/file?download=` | File gốc đúng như đã upload, `Content-Disposition: inline` (hoặc `attachment` khi `download=true`) với tên file gốc. `404` nếu file không còn trong storage |
| GET | `/documents/{id}/preview` | `{kind: pdf\|docx\|xlsx\|text, blocks[], sheets[], text, truncated}` — xem trước file gốc: DOCX theo khối (heading / paragraph / list_item / table), XLSX ≤ 500 hàng mỗi sheet, TXT / MD ≤ 200k ký tự. PDF chỉ trả `kind`, xem bằng `/file` |
| POST | `/documents/{id}/reindex` | `202 Document` (status `queued`) |
| DELETE | `/documents/{id}` | `204` |

```bash
curl -F "files=@chinh-sach.pdf" -F "files=@ghi-chu.md" \
  http://localhost:8100/api/knowledge-bases/<kb_id>/documents
```

File bị bỏ qua (kèm `reason`): đuôi không phải pdf/docx/xlsx/txt/md, rỗng, > 20MB, hoặc trùng nội dung với tài liệu đã có trong kho. Tối đa 20 file mỗi lần.

### Tài liệu từ URL

Server tải URL rồi xử lý như file upload (tách chữ → chunk → embedding). Dùng khi nguồn
thông tin nằm ở nơi khác và thay đổi theo thời gian, ví dụ `https://<portfolio>/ai/profile.md`.

- **Thêm:** `POST /knowledge-bases/{id}/documents/url` `{url, filename?}`. Hỗ trợ file tài liệu (`md`, `txt`, `pdf`, `docx`, `xlsx`) và trang web HTML (`text/html`, tự lọc nội dung chính sang Markdown sạch `.md`).
- **Quét & nạp nhiều subpath:** `POST /knowledge-bases/{id}/documents/url/discover` `{url, max_pages=20, max_depth=2}` đọc `sitemap.xml` kết hợp quét link HTML cùng prefix để trả danh sách trang (kèm cờ `already_in_kb`), sau đó gọi `POST /knowledge-bases/{id}/documents/url/batch` `{urls[]}` để nạp các trang đã chọn.
- **Sync:** `POST /documents/{id}/sync`. Giữ nguyên document id. Nội dung đổi (sha256 khác)
  → ghi đè file gốc, xoá chunk cũ, xử lý lại (`changed: true`, status `queued`). Không đổi →
  chỉ cập nhật `last_synced_at` (`changed: false`), không gọi embedding.
- Tải lỗi → `400`, lỗi được ghi vào `last_sync_error` và **chunk cũ được giữ nguyên**.
  Sync tài liệu upload, hoặc tài liệu đang `queued` / `processing` → `400`.
- Chỉ chủ kho được thêm / sync (`403`).
- **Webhook sau deploy:** chủ kho tạo secret bằng `POST /knowledge-bases/{id}/sync-hook`
  (KnowledgeBase có `sync_hook_enabled`); website nguồn gọi `POST /public/kb-sync/<secret>`
  sau mỗi lần deploy để sync **mọi** tài liệu URL của kho. Xem [Public](#public-không-cần-token).
- An toàn: chỉ `https` tới địa chỉ công khai, kiểm tra lại sau mỗi lần chuyển hướng; tối đa
  20MB, timeout 20 giây. Máy dev muốn tải từ `http://localhost` đặt `AGENT_URL_DOCS_ALLOW_PRIVATE=1`.

```bash
curl -X POST -H "Authorization: Bearer <token>" -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/ai/profile.md"}' \
  http://localhost:8100/api/knowledge-bases/<kb_id>/documents/url
```

`Document.processing_steps` là danh sách tiến độ thực của lần xử lý hiện tại:
`read` → `extract` → `chunk` → `embed` → `store`. Mỗi bước có `id`, `title`,
`status` (`pending`, `running`, `complete`, `error`), `detail`, `output`,
`preview` (mẫu đầu ra giới hạn 500 ký tự), `started_at`, `completed_at`,
`elapsed_ms`, `completed_units`, `total_units`. Bước embedding cập nhật số
chunk đã encode sau mỗi batch (16 chunk); lúc tải model, số hoàn tất vẫn là 0.
Đầu ra gồm số byte file, số section/ký tự, số chunk, số vector và số chiều,
rồi số bản ghi đã lưu. Chỉ bước hoàn tất mới có `output`; mẫu vector chỉ gồm
8 chiều đầu của vector đầu tiên. Không có phần trăm thời gian ước lượng.

Client poll danh sách tài liệu hoặc `GET /documents/{id}` trong khi
`queued`/`processing`, dừng khi `ready`/`error`. Các bước hoàn tất được giữ lại
để xem sau; reindex hoặc khôi phục worker sau restart xóa tiến độ cũ trước
khi chạy lại. Tài liệu cũ chưa có lịch sử bước trả `processing_steps: []`.
Lỗi được gắn vào bước đang chạy, các bước sau vẫn là `pending`.

`Document.processing_run_id` định danh lần xử lý hiện tại, `null` khi đang chờ
hoặc với tài liệu cũ. `/processing-data` chỉ trả artifact thuộc run đó, không
trộn đầu ra của các lần reindex. Mỗi item có `index`, `page`, `n_chars`, `text`
đầy đủ, `overlap_chars`, và `vector` đầy đủ khi `kind=vectors`. Sections và
chunks không mang vector trong response. Vector được công bố sau từng batch,
trước khi tài liệu chuyển `ready`; số lượng `total` tăng theo đầu ra thật.
Đầu ra lưu trong collection riêng `ingestion_artifacts`, không đưa các chunk
đang làm dở vào collection truy xuất `chunks`. Tài liệu / kho bị xóa thì artifact
cũng được xóa. Chạy lại thay thế artifact cũ; metadata tiến độ vẫn nhẹ khi poll.
Tài liệu đã xử lý trước tính năng này cần reindex để có artifact chi tiết.

`Retrieval`:

```json
{
  "mode": "local",
  "models": ["minilm"],
  "n_chunks": 11,
  "embed_ms": 17.9,
  "search_ms": 0.4,
  "elapsed_ms": 24.4,
  "hits": [
    { "rank": 1, "kb_id": "…", "kb_name": "Chính sách HR", "document_id": "…",
      "filename": "chinh-sach-nghi-phep.txt", "chunk_id": "…", "chunk_index": 0,
      "page": null, "text": "… 14 ngày phép năm …", "score": 0.8861 }
  ]
}
```

## Agent

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/agents` | `?label=<id>` lặp lại được | `Agent[]` (kèm `n_conversations`); nhiều `label` = agent có đủ mọi label |
| POST | `/agents` | xem bảng dưới | `201 Agent` |
| GET | `/agents/{id}` | | `Agent` |
| PATCH | `/agents/{id}` | field muốn đổi | `Agent` |
| DELETE | `/agents/{id}` | | `204` — xoá cả hội thoại của agent |
| POST | `/agents/{id}/ask` | `{question, history?, provider?, model?}` | `{answer, provider, model, sources, tool_calls, retrieval_ms, llm_ms}` |

| Field agent | Kiểu | Mặc định | |
|-------------|------|:--------:|---|
| `name` | string 1–80 | — | |
| `description` | string | `""` | |
| `color` | `sky`/`violet`/`emerald`/`amber`/`rose`/`slate` | `sky` | Màu avatar |
| `provider` | `anthropic`/`groq`/`gemini`/`openrouter`/`ollama`/`custom` | `groq` | `anthropic` = Claude (không dùng `temperature`); `custom` = LLM bên ngoài tương thích OpenAI |
| `model` | string | `""` | Rỗng = model mặc định của provider; bắt buộc với `custom` |
| `base_url` | string ≤ 500 | `""` | Chỉ dùng với `custom` (bắt buộc, http/https). Chỉ có host thì tự thêm `/v1`. Provider khác luôn lưu `""` |
| `system_prompt` | string | — | `/config.default_system_prompt` hoặc một mục của `/config.prompt_presets` là mẫu |
| `temperature` | 0–1.5 | `0.2` | |
| `effort` | `default`/`low`/`medium`/`high` | `default` | Model suy nghĩ kỹ tới đâu. `default` = provider tự quyết (Claude: `medium`). Provider khác Claude nhận qua `reasoning_effort`; model không hỗ trợ có thể trả lỗi. Không dùng khi đổi LLM cho riêng một câu hỏi |
| `label_ids` | string[] ≤ 20 | `[]` | Id label của mình; label lạ → `400`. Response có thêm `labels: [{id, title}]` |
| `knowledge_base_ids` | string[] | `[]` | Rỗng = chat thuần với LLM, không RAG |
| `data_source_ids` | string[] ≤ 10 | `[]` | Database ngoài agent được truy vấn (xem [Data source](#data-source)) |
| `top_k` | 1–20 | `5` | |
| `min_score` | -1–1 | `0` | |
| `history_turns` | 0–10 | `3` | Số cặp hỏi–đáp cũ gửi kèm |
| `suggestions` | string[] ≤ 6 | `[]` | Câu gợi ý ở trang QA |

`provider` / `model` (tuỳ chọn) trong **ask** và khi gửi tin nhắn đổi LLM cho riêng câu hỏi đó — knowledge base, prompt và Retrieval vẫn của agent; bỏ trống = LLM của agent. `custom` chỉ dùng được URL đã lưu trên agent. `meta.provider` / `meta.model` của câu trả lời ghi model thực sự đã chạy.

### Label

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/agent-labels` | | `Label[]` = `{id, title, n_agents, created_at}`, chỉ label của mình |
| POST | `/agent-labels` | `{title}` (1–40) | `201 Label`; `400` nếu trùng id |
| PATCH | `/agent-labels/{id}` | `{title}` | `Label`, giữ nguyên `id` |
| DELETE | `/agent-labels/{id}` | | `204`, gỡ khỏi mọi agent của mình |

`id` sinh từ `title` lúc tạo: "Used to score" → `used_to_score`, "Dùng để chấm" → `dung_de_cham`.

### Ask

**ask** là endpoint tích hợp: không lưu hội thoại, chờ câu trả lời đầy đủ rồi trả JSON. `400` nếu provider thiếu API key hoặc LLM bên ngoài thiếu URL / model, `502` nếu LLM báo lỗi.

```bash
curl -X POST http://localhost:8100/api/agents/<agent_id>/ask \
  -H "Content-Type: application/json" \
  -d '{"question": "Được nghỉ phép bao nhiêu ngày một năm?"}'
```

## Hội thoại

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/conversations?agent_id=&limit=50` | | `Conversation[]` mới cập nhật trước |
| POST | `/conversations` | `{agent_id, title?}` | `201 Conversation` |
| GET | `/conversations/{id}` | | `{conversation, messages[]}` |
| PATCH | `/conversations/{id}` | `{title}` | `Conversation` |
| DELETE | `/conversations/{id}` | | `204` |
| POST | `/conversations/{id}/messages` | `{content, provider?, model?}` | **Server-Sent Events** |
| POST | `/conversations/{id}/ag-ui` | AG-UI `RunAgentInput` | **AG-UI 1.0 over SSE** — client QA sử dụng |

### AG-UI

Tạo hội thoại bằng `POST /api/conversations` trước, sau đó gửi run tới
`POST /api/conversations/{id}/ag-ui` với `Content-Type: application/json`:

```json
{
  "threadId": "<conversation id trong URL>",
  "runId": "<UUID mới cho mỗi lượt>",
  "protocolVersion": "1.0",
  "messages": [
    {"id": "<message UUID>", "role": "user", "content": "Quy trình triển khai là gì?"}
  ],
  "state": {},
  "tools": [],
  "context": [],
  "forwardedProps": {"provider": "ollama", "model": "gemma3"}
}
```

`forwardedProps` không bắt buộc; chỉ chấp nhận `provider` và `model`, với cùng
quy tắc override LLM như API `/messages`. `protocolVersion` có thể bỏ trống;
nếu gửi phải là `1.0`. `threadId` phải khớp URL, `runId` không được rỗng,
message cuối phải là user text không rỗng, tối đa 4.000 ký tự.

Server dùng lịch sử đã lưu trong MongoDB; các message trước message cuối từ client
không được ghép vào prompt. Kho tài liệu, quyền tool và Drive lấy từ agent đã cấu hình.
Endpoint này chưa hỗ trợ frontend tools, resume, context bổ sung hoặc shared state
khác `{}`/`null`; đầu vào yêu cầu những tính năng này trả `400` thay vì bị bỏ qua.

Response `text/event-stream`, mỗi khối chứa `data: {"type": "...", ...}` do SDK
AG-UI chính thức mã hóa. Các event:

| Event | Ý nghĩa |
|---|---|
| `RUN_STARTED` | Mở run với `threadId`, `runId`, `protocolVersion` |
| `TEXT_MESSAGE_START/CONTENT/END` | Stream text; mỗi đoạn trước/sau tool có message ID riêng |
| `TOOL_CALL_START/ARGS/END` | Tên tool, ID và arguments JSON; END nghĩa là đã truyền xong arguments |
| `TOOL_CALL_RESULT` | Cùng `toolCallId`; `content` là JSON của kết quả truy vấn hoặc đọc Drive |
| `CUSTOM`, name `nimbus.message` | `value` là câu hỏi đã lưu (`Message`) |
| `CUSTOM`, name `nimbus.context` | `value` là `{provider, model, retrieval, prompt}` |
| `CUSTOM`, name `nimbus.saved` | `value` là `{message: Message}`: bản câu trả lời đã lưu, đầy đủ metadata |
| `RUN_FINISHED` | Kết thúc thành công, sau khi đã lưu câu trả lời |
| `RUN_ERROR` | Kết thúc lỗi; lỗi LLM phát sau `nimbus.saved` với `status=error` |

Mỗi run có đúng một event kết thúc `RUN_FINISHED` hoặc `RUN_ERROR`; client chủ động
disconnect sẽ không nhận event kết thúc. Đóng HTTP stream sẽ đóng generator RAG và lưu
phần trả lời đã nhận với `status=stopped`. Stream thiếu event kết thúc được client coi là lỗi.
`TOOL_CALL_RESULT.content` chứa `drive_id` đối với Drive; các kết quả còn lại là
`AgentToolCallModel`. Các custom event giữ nguyên schema dữ liệu của UI hiện có.

Lỗi trước khi mở stream dùng JSON HTTP (`400` semantic/config, `404` hội thoại,
`422` schema, `503` database). Validation và chuẩn bị RAG diễn ra trước khi lưu câu hỏi.
API `/messages` cũ và `/agents/{id}/ask` tiếp tục hoạt động.

Tham chiếu: [AG-UI protocol](https://docs.ag-ui.com/concepts/events).

### SSE cũ (`/messages`)

Gửi tin nhắn: lỗi cấu hình (thiếu API key, agent đã xoá) trả `400` JSON **trước khi lưu gì**. Còn lại là `text/event-stream`:

| Event | Data | |
|-------|------|---|
| `message` | `Message` | Câu hỏi đã lưu |
| `context` | `{provider, model, retrieval, prompt}` | Chunk đã chọn + **đúng prompt** gửi cho LLM |
| `delta` | `{text}` | Một đoạn câu trả lời |
| `tool_start` | `{tool, input}` | Agent bắt đầu truy vấn một data source |
| `tool_result` | `ToolCall` | Kết quả truy vấn (xem [Data source](#data-source)) |
| `error` | `{detail}` | LLM báo lỗi (sai key, rate limit, Ollama chưa chạy, model không có…) |
| `done` | `{message}` | Câu trả lời đã lưu (status `done` / `error`), `meta` có retrieval, prompt, `llm_ms` |

Client ngắt kết nối giữa chừng → phần đã viết được lưu với status `stopped`. Hội thoại chưa có tiêu đề lấy 60 ký tự đầu của câu hỏi đầu tiên. Lịch sử gửi kèm chỉ gồm các cặp hỏi → đáp đã `done`.

`Conversation.source` là `studio` (tạo trong console) hoặc `embed` (khách hỏi qua widget nhúng — xem [Embed widget](#embed-widget)). Với hội thoại `embed`, agent **không** dùng data source và Drive đã gắn.

## Embed widget

Nhúng một agent vào website khác bằng một thẻ script. Chủ agent tạo **khoá công khai** `pk_…`
và khai báo website được nhúng; khách trên website hỏi qua các route [public](#public-không-cần-token).

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/agents/{id}/embeds` | | `Embed[]` (chỉ chủ agent) |
| POST | `/agents/{id}/embeds` | `{name?, allowed_origins[], enabled?, rate_limit_per_min?, title?, greeting?}` | `201 Embed` |
| PATCH | `/embeds/{embed_id}` | field muốn đổi | `Embed` |
| DELETE | `/embeds/{embed_id}` | | `204` — widget ngừng hoạt động; hội thoại cũ của khách vẫn giữ |

`Embed`: `{id, agent_id, key, name, allowed_origins[], enabled, rate_limit_per_min, title, greeting, n_conversations, created_at, updated_at}`.

- `allowed_origins`: tối đa 10 origin dạng `https://example.com` hoặc `http://localhost:3000` (không path; được chuẩn hoá chữ thường, bỏ `/` cuối). Rỗng = chặn mọi website. Origin sai định dạng → `400`.
- `rate_limit_per_min` (1–120, mặc định 10): số câu hỏi mỗi phút của **một IP**. Ngoài ra mỗi khoá có tổng `AGENT_EMBED_KEY_RATE_PER_MIN` câu mỗi phút.
- `title` rỗng = tên agent. Màu, mô tả và câu hỏi gợi ý lấy từ agent.
- Xoá agent thì xoá luôn các khoá embed của nó.

Gắn vào website:

```html
<script src="https://<agent-lab-api>/api/public/widget.js" data-key="pk_…" defer></script>
```

Tuỳ chọn: `data-position="left"` (mặc định `right`), `data-theme="light|dark|class"` (mặc định `auto`
theo hệ điều hành; `class` theo class `dark` trên `<html>`, vd trang dùng next-themes),
`data-api` (địa chỉ API, mặc định lấy theo `src`). Widget là JS thuần trong Shadow DOM; lưu
`visitor_id` và `conversation_id` trong `localStorage` để khách tải lại trang vẫn thấy lịch sử.
Khoá sai, bị tắt hoặc website chưa được cho phép thì widget không hiện (cảnh báo trong console).

## Public (không cần token)

Các route `/public/...` không cần token; mỗi route tự kiểm tra quyền. Giới hạn request nằm
trong RAM nên chỉ đúng khi server chạy **một worker**. Sau reverse proxy đặt `AGENT_TRUST_PROXY=1`.

| Method | Path | Trả về |
|--------|------|--------|
| GET | `/public/playground` | `{samples: [{id, title, description, icon, color, text, questions[]}], max_text_chars, max_question_chars, n_context}` |
| POST | `/public/playground/chunks` | Body `{text, chunk_size?, chunk_overlap?}` → `{chunks: [{index, n_chars, text, …}]}` |
| POST | `/public/playground/ask` | Body như trên + `question` → **SSE** |
| POST | `/public/trial/messages` | Body `{assistant_id, question, history?: [{role, content}]}` → **SSE** |
| GET | `/public/widget.js` | Script widget (cache 5 phút) |
| GET | `/public/embeds/{key}/config` | `{title, greeting, color, icon, description, suggestions[]}` |
| POST | `/public/embeds/{key}/messages` | Body `{visitor_id, conversation_id?, content}` → **SSE** |
| GET | `/public/embeds/{key}/conversations/{id}?visitor_id=` | `{id, messages: [{id, role, content, status, created_at}]}` |
| POST | `/public/kb-sync/{secret}` | `{kb_id, n_documents, n_changed, n_errors, items: [{document_id, filename, changed, error}]}` |

### Trang khách (`/trial`, `/explore/challenge`)

Khách chưa đăng nhập thử RAG trên tài liệu mẫu (`src/static/guest_samples.json`). `/trial` là chat với
trợ lý của từng tài liệu; `/explore/challenge` cho đoán đoạn chứa câu trả lời, nhận cả văn bản tự dán.
Không đọc / ghi MongoDB, không lưu văn bản hay câu hỏi; LLM không có tool. Văn bản và câu hỏi
được gửi tới Gemini (embedding) và LLM đã cấu hình.

- `text` ≤ 4000 ký tự, `question` ≤ 300 ký tự, `chunk_size` 200–800, `chunk_overlap` 0–100 (`422`); quá 30 chunk → `400`.
- Giới hạn → `429` kèm `Retry-After`: hỏi 6 câu mỗi phút mỗi IP, 30 câu mỗi phút tổng, `AGENT_GUEST_DAILY_LIMIT` câu mỗi ngày (tính chung chat và trò đoán); tài liệu mẫu và chia chunk 60 lần mỗi phút mỗi IP.
- `trial/messages`: `assistant_id` là id tài liệu mẫu (sai → `404`). Trợ lý `studio` trả lời cả câu hỏi ngoài tài liệu, các trợ lý khác chỉ theo tài liệu. Server không giữ hội thoại: client gửi kèm `history` ≤ 6 tin, mỗi tin ≤ 3000 ký tự. SSE: `sources` `{title, sources: [{rank, chunk_index, score, text}]}` → `delta`… → `done` | `error`.
- SSE của `playground/ask`: `retrieval` `{elapsed_ms, hits: [{rank, chunk_index, score, used}]}` (mọi chunk, `used` = đưa cho LLM) → `delta` `{text}`… → `done` `{llm_ms}`. LLM lỗi thì kết thúc bằng `error` `{detail}`; embedding lỗi → `502`. Thông báo lỗi luôn chung chung, chi tiết chỉ có trong log.

### Embed và webhook

**Route embed** — mỗi request kiểm tra:
1. khoá tồn tại và đang bật, không thì `404`;
2. header `Origin` nằm trong `allowed_origins`, không thì `403`;
3. giới hạn request → `429` kèm `Retry-After`. Gửi câu hỏi: `rate_limit_per_min` mỗi IP và tổng mỗi khoá. Đọc config / lịch sử: 60 lần mỗi phút mỗi IP;
4. hội thoại phải khớp cả khoá lẫn `visitor_id` (8–64 ký tự `A-Za-z0-9_-`), không thì `404`.

- `content` tối đa 1000 ký tự (`422`). Bỏ trống `conversation_id` = hội thoại mới. Hội thoại quá 60 tin nhắn → `400`, khách bắt đầu hội thoại mới.
- Khách **không** chọn được provider / model, và không nhận prompt, nguồn, metadata. Agent không dùng data source / Drive trong hội thoại của khách (chặn prompt injection vào dữ liệu riêng).
- Hội thoại của khách lưu với `owner_id` là chủ agent và `source: "embed"`, nên hiện ở trang Q&A của chủ.

SSE của `POST /public/embeds/{key}/messages`:

| Event | Data |
|-------|------|
| `conversation` | `{conversation_id}` — lưu lại để gửi câu tiếp theo |
| `delta` | `{text}` |
| `error` | `{detail}` — thông báo chung; chi tiết lỗi LLM chỉ có trong log và ở console của chủ |
| `done` | `{message_id}` — câu trả lời đã lưu |

**Webhook sync** — `POST /public/kb-sync/<secret>` sync lần lượt mọi tài liệu URL của kho
(như bấm Sync từng tài liệu). Lỗi của từng tài liệu (tải lỗi, đang xử lý…) nằm trong `items`,
không làm dừng các tài liệu khác. Secret sai / webhook đã tắt → `404`; tối đa 10 lần mỗi phút mỗi IP.

```bash
# Gọi sau khi website nguồn deploy xong (GitHub Action, Vercel…)
curl -X POST https://<agent-lab-api>/api/public/kb-sync/kbs_…
```

## Data source

Database ngoài (MongoDB, PostgreSQL, MySQL / MariaDB) hoặc dataset công khai trên Hugging Face mà agent được **truy vấn chỉ đọc** qua tool calling. Cần `AGENT_DATA_SOURCES=1`, nếu không mọi endpoint dưới đây trả `403`.

| Method | Path | Body | Trả về |
|--------|------|------|--------|
| GET | `/data-sources` | | `DataSource[]` (kèm `n_agents`) |
| POST | `/data-sources/probe` | `{type, uri?, source_id?, database?}` | `{database, databases[], tables[], elapsed_ms}` — kết nối thử. `uri` rỗng + `source_id` = dùng URI đã lưu |
| POST | `/data-sources` | xem bảng dưới + `uri` | `201 DataSource` — kết nối và đọc schema trước khi lưu |
| GET | `/data-sources/{id}` | | `DataSource` |
| PATCH | `/data-sources/{id}` | field muốn đổi (`uri` bỏ trống = giữ) | `DataSource` — đổi URI / database / bảng thì đọc lại schema |
| POST | `/data-sources/{id}/refresh-schema` | | `DataSource` |
| DELETE | `/data-sources/{id}` | | `204` — gỡ khỏi mọi agent; database ngoài không bị đụng tới |
| POST | `/data-sources/{id}/tools` | `Tool` (xem "Tool tự tạo") | `201 DataSource` |
| PUT | `/data-sources/{id}/tools/{tool_id}` | `Tool` | `DataSource` |
| DELETE | `/data-sources/{id}/tools/{tool_id}` | | `DataSource` |
| POST | `/data-sources/{id}/tools/test` | `{tool: Tool, arguments: {}}` | `ToolCall` — chạy thử tool chưa cần lưu; lỗi truy vấn nằm ở `error` |

| Field | Kiểu | Mặc định | |
|-------|------|:--------:|---|
| `name` | string 1–80 | — | |
| `description` | string ≤ 500 | `""` | Gửi cho LLM: database chứa gì |
| `type` | `mongodb`/`postgres`/`mysql`/`huggingface` | — | URI phải khớp: `mongodb://`, `mongodb+srv://` · `postgres://`, `postgresql://` · `mysql://`, `mariadb://` · link dataset `https://huggingface.co/datasets/<owner>/<name>` hoặc `hf://datasets/<owner>/<name>` |
| `uri` | string | — | Chỉ nhận vào, **không bao giờ trả ra**: API trả `uri_masked` (`user:****@host`) |
| `database` | string | `""` | Rỗng = database trong URI. Hugging Face: config (subset), rỗng = config đầu tiên |
| `all_tables` | bool | `false` | Đọc **mọi** bảng / collection của database (tối đa 100). Bảng mới thêm sau chỉ được đọc khi refresh schema |
| `tables` | `[{name, description?, hidden_fields?[]}]` ≤ 200 | `[]` | Bảng / collection được đọc (bắt buộc ít nhất một khi `all_tables=false`). Với `all_tables`, chỉ cần liệt kê bảng muốn ghi mô tả / field ẩn. Postgres ngoài schema `public` ghi `schema.table`. Hugging Face: split (`train`, `test`…) |
| `row_limit` | 1–500 | `50` | Số dòng tối đa mỗi truy vấn (Hugging Face: tối đa 100) |
| `timeout_s` | 1–60 | `5` | Thời gian chạy tối đa mỗi truy vấn (Hugging Face: ít nhất 30 giây) |

Trả thêm `table_schemas` (field + kiểu đọc từ database; SQL qua `information_schema`, MongoDB lấy mẫu 20 document, Hugging Face qua `/info`), `inspected_at`, `n_agents`.

**Khi trả lời**, agent có data source được thêm vào cuối system prompt phần `## Databases` (mô tả + schema) và 1–3 tool:

| Tool | Input | Dùng cho |
|------|-------|----------|
| `query_sql` | `{source_id, sql}` | PostgreSQL / MySQL: một câu `SELECT` |
| `query_mongo` | `{source_id, collection, pipeline}` | MongoDB: aggregation pipeline; ObjectId viết `{"$oid": "…"}`, ngày viết `{"$date": "…"}` |
| `query_dataset` | `{source_id, split, where?, orderby?, offset?}` | Hugging Face: lọc / sắp xếp / phân trang (cú pháp DuckDB, không có GROUP BY). Kết quả kèm `total` = số dòng khớp, dùng cho câu hỏi "bao nhiêu" |

Data source PostgreSQL có bảng `products` đủ cột của catalog ShoppingBench thì phần ghép vào prompt là `## Shop catalogs`, và `query_sql` được thay bằng bốn tool (chi tiết: `docs/shop-assist/tools.md` ở gốc repo):

| Tool | Input |
|------|-------|
| `find_products` | `{source_id, query, shop_id?, min_price?, max_price?, services?[], sort?, page?}` |
| `view_products` | `{source_id, product_ids[]}` |
| `check_voucher` | `{source_id, product_ids[], budget, voucher_scope, threshold, discount_type, discount_value, discount_cap?}` |
| `recommend_products` | `{source_id, product_ids[]}` |

Lỗi (truy vấn sai, bị chặn) trả lại cho LLM tự sửa; tối đa 6 lượt gọi tool mỗi câu trả lời (16 khi agent có catalog sản phẩm). Mỗi lần gọi thành một `ToolCall` trong `meta.tool_calls`:
`{id, tool, source_id, source_name, source_type, query, ok, error, columns[], rows[], truncated, elapsed_ms}`.

### Tool tự tạo

Chủ data source viết sẵn câu truy vấn có tham số `:ten`; mọi agent dùng data source đó gọi được, bên cạnh tool truy vấn chung. Tối đa 20 tool mỗi data source, 10 tham số mỗi tool.

| Field | |
|-------|---|
| `name` | `a-z`, `0-9`, `_`, tối đa 48 ký tự; không trùng tool có sẵn. Agent có hai data source với tool trùng tên thì tool sau thêm hậu tố `_2` |
| `description` | Khi nào nên dùng, LLM đọc để chọn tool |
| `parameters` | `[{name, type, description, required}]`, `type`: `string`, `integer`, `number`, `boolean`, `date` (YYYY-MM-DD) |
| `query` | PostgreSQL / MySQL: một câu `SELECT`. MongoDB: pipeline JSON. Hugging Face: điều kiện `WHERE`, được để trống |
| `table` | MongoDB: collection. Hugging Face: split |
| `order_by` | Chỉ dùng cho Hugging Face |

- Câu mẫu qua đúng các rào chắn dưới đây, cả lúc lưu lẫn lúc chạy. Tham số khai báo và dùng trong câu phải khớp nhau.
- **SQL và Hugging Face:** `:ten` phải đứng riêng như một giá trị, không nằm trong ngoặc nháy hay ghi chú. Driver tự escape giá trị nên LLM không sửa được câu lệnh. Tham số bỏ trống là `NULL`: viết `(:x IS NULL OR cot = :x)`.
- **MongoDB:** `":ten"` là cả một giá trị JSON. Tham số bỏ trống thì điều kiện chứa nó được bỏ. Tham số `date` thành ngày của MongoDB lúc 0 giờ UTC.

**Rào chắn** (ngoài tài khoản database chỉ đọc — lớp bảo vệ chắc nhất, nên dùng):

- SQL được phân tích bằng `sqlglot`: đúng một câu đọc; chặn INSERT / UPDATE / DELETE / DDL / `SELECT INTO` / `FOR UPDATE` / `SET` / `COPY` và hàm nguy hiểm (`pg_sleep`, `pg_read_file`, `dblink`, `LOAD_FILE`…); chỉ bảng được phép; server tự đặt `LIMIT`. Kết nối ở chế độ read-only (`default_transaction_read_only` / `SET SESSION TRANSACTION READ ONLY`) kèm statement timeout.
- MongoDB: chặn `$out`, `$merge`, `$where`, `$function`, `$accumulator`; `$lookup` / `$graphLookup` / `$unionWith` chỉ tới collection được phép; server tự thêm `$limit` và `maxTimeMS`.
- Field ẩn (`hidden_fields`, cộng mọi tên như `password`, `secret`, `token`, `api_key`, `salt`, `otp`): truy vấn nhắc tới (kể cả để lọc) bị từ chối, và bị xoá khỏi kết quả lẫn schema.
- Hugging Face: `where` / `orderby` được phân tích bằng `sqlglot` (DuckDB): đúng một mệnh đề, không truy vấn con / `LIMIT`, chỉ cột có trong schema và không bị ẩn. API không nhận `IN (...)` nên server tự đổi thành chuỗi `OR`. Chỉ đọc được dataset công khai (không gửi token); điều kiện lọc được gửi tới Hugging Face. Lần lọc đầu trên một dataset có thể lỗi `503` khi bên họ đang lập chỉ mục — hỏi lại sau ít phút.
- Chuỗi dài hơn 500 ký tự bị cắt; kết quả gửi LLM tối đa 15.000 ký tự.

## Drive

Tài khoản OneDrive hoặc Google Drive mà agent **đọc tài liệu trực tiếp** lúc trả lời. Khác Knowledge base (không upload, không index) và Data source (không phải database). Cần `AGENT_ONEDRIVE=1`, nếu không mọi endpoint dưới đây trả `403`. Collection `drives`; agent gắn qua `drive_ids` (tối đa 5).

| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/drives` | | `Drive[]` |
| POST | `/drives` | `{name, description?, provider: onedrive\|google, account: personal\|work, client_id?, tenant_id?, links?: [{url, note?}]}` | `Drive` |
| GET / PATCH / DELETE | `/drives/{id}` | PATCH: field muốn đổi | `Drive` / `204` |
| POST | `/drives/{id}/sign-in` | | `{user_code, verification_uri, expires_in, interval}` — Google: `user_code` rỗng, mở `verification_uri` |
| GET | `/drives/oauth/google/callback` | query `state, code` | trang HTML; Google gọi sau khi đăng nhập |
| POST | `/drives/{id}/sign-in/poll` | | `{pending, drive}` — gọi lại mỗi `interval` giây |
| POST | `/drives/{id}/check` | `{url}` | `{name, is_folder, n_items, n_characters}` |

`Drive` = các field lúc tạo + `{id, connected, owner, n_agents, created_at, updated_at}`. Token không bao giờ được trả về.

**App registration (một lần):** Entra ID → App registrations → New registration (tài khoản cá nhân chọn *Personal accounts only*); API permissions → Microsoft Graph → Delegated `Files.ReadWrite` (API mở link đòi quyền ghi, server chỉ gọi GET; link người khác chia sẻ có thể cần `Files.ReadWrite.All`) và `offline_access`; Authentication → *Allow public client flows* = Yes.

`provider` chỉ đặt lúc tạo. `account`, `client_id`, `tenant_id` chỉ dùng cho OneDrive.

**Google (một lần):** Google Cloud Console → bật *Google Drive API* → OAuth consent screen (External, thêm Gmail của mình vào *Test users*) → OAuth client loại *Web application*, redirect URI `http://localhost:8100/api/drives/oauth/google/callback` → điền `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` vào `.env`. Scope `drive.readonly`. Khi app còn ở trạng thái *Testing*, refresh token hết hạn sau 7 ngày. Trình duyệt đăng nhập phải ở cùng máy với server. Google Docs / Sheets / Slides được export sang docx / xlsx / text (giới hạn export 10 MB).

**Trong hội thoại:** tool `read_drive` `{drive_id, url, path?, offset?}`. `url` chỉ nhận link đã lưu trên drive hoặc link người dùng gõ. Đọc `pdf, docx, xlsx, txt, md`, tối đa 20 MB mỗi file, 200 mục mỗi thư mục, 15.000 ký tự mỗi lượt, tối đa 6 lượt gọi tool mỗi câu trả lời. SSE phát `drive_result` cho mỗi lần đọc; lưu ở `meta.drive_reads` (và `drive_reads` của `/ask`): `{id, drive_id, drive_name, url, path, name, ok, error, detail, items[], truncated, elapsed_ms}`.

⚠️ Mọi tài khoản đăng nhập studio đều đọc được tài liệu bằng quyền của các drive đã đăng nhập.

## Lab (không lưu gì)

| Method | Path | Body | |
|--------|------|------|---|
| POST | `/chunk-preview?chunk_size=&chunk_overlap=` | form `file` | Chia chunk thử một file |
| POST | `/embed` | `{texts[1..8], model?, kind?: query\|passage}` | Token, vector đầy đủ, ma trận cosine giữa mọi cặp |

## MongoDB Atlas Vector Search (tuỳ chọn)

1. `MONGODB_URI` trỏ tới Atlas (gói free M0 có Vector Search).
2. Chạy `.venv\Scripts\python scripts/create_atlas_vector_indexes.py` — tạo `chunks_gemini_embedding_001` (768 chiều), similarity cosine, filter `kb_id`.
3. Đặt `AGENT_VECTOR_SEARCH=atlas`, restart. Atlas trả `vectorSearchScore = (1 + cos) / 2`; server đổi lại về cosine để cùng thang với chế độ `local`.

> Chế độ `atlas` chưa được chạy thử trên Atlas thật trong phiên phát triển này (máy dev không có Atlas). Chế độ `local` đã test end-to-end.

## Cập nhật embedding cloud

Server hiện mặc định **Gemini Embedding + Groq LLM**. Xem
[cấu hình và chuyển đổi dữ liệu](cloud-embedding.md).
`GEMINI_API_KEY` dùng cho embedding, `GROQ_API_KEY` dùng cho câu trả lời; không còn
dependency PyTorch hoặc sentence-transformers trong image triển khai.

- `embedding_model` mặc định của kho và `model` mặc định của `POST /api/embed`:
  `gemini-embedding-001`, 768 chiều. `GET /api/config` chỉ quảng bá model này.
- BGE/MiniLM chỉ còn được đọc để tương thích dữ liệu cũ. Không tạo/search bằng model
  cũ; PATCH kho sang Gemini để xếp hàng xử lý lại từ file gốc.
- `POST /api/embed`: `tokens=[]`, `n_tokens=null`; không chạy tokenizer local.
- Thiếu Gemini key: 503. Gemini lỗi/quota/network hoặc trả vector sai: 502.
  Với upload nền, lỗi nằm trong trạng thái/error của tài liệu.
- `embeddings[].loaded=false` có nghĩa không có model trong RAM với Gemini API.
