# Cấu trúc `src/`

```
src/
├── main.py           # FastAPI app, CORS, /health
├── api/
│   ├── __init__.py   # api_router prefix /api
│   ├── common.py     # chuẩn hoá lỗi service, đọc upload có giới hạn
│   ├── auth.py       # /auth: đăng nhập, đăng xuất, đổi mật khẩu + dependency require_session
│   ├── agent.py      # mọi endpoint RAG Studio (cần token)
│   └── public.py     # /public: guest playground, embed widget, webhook sync kho (không token, tự kiểm tra quyền)
├── service/
│   ├── auth.py  db.py  kb.py  reader.py  profiles.py  labels.py  data_sources.py  drives.py  onedrive.py  gdrive.py  lab.py  config.py
│   ├── url_documents.py  embeds.py  guest.py  rate_limit.py
│   ├── ingestion/    # file → chunk + vector: extract.py  chunking.py  embedding.py  pipeline.py  preview.py
│   ├── rag/          # trả lời: retrieval.py  clock.py  tools.py  drive_tools.py  shopping_tools.py  custom_tools.py (tool tự tạo)  chat.py
│   ├── scoring/      # chấm điểm: datasets.py  evaluations.py (testcase trên nguồn của Studio)  bird.py  executor.py  metrics.py  grader.py  judge.py  shopping.py  worker.py  runs.py  report.py
│   ├── storage/      # file gốc: __init__.py (chọn backend)  local.py  r2.py
│   ├── llm/          # gọi LLM: __init__.py (chọn provider)  openai_compat.py  ollama.py  claude.py
│   └── connectors/   # database ngoài (data source): __init__.py (chọn loại)  mongo.py  sql.py  huggingface.py  templates.py
├── schemas/          # enums, dto, config, knowledge_base, document, retrieval,
│                     # profile, label, conversation, data_source, drive, lab, auth, embed, guest, scoring, common
└── static/           # file phục vụ nguyên trạng: widget.js (embed widget), guest_samples.json (tài liệu mẫu /trial, /explore/challenge)
```

## Tách file

- Một module một trách nhiệm. File dài quá (~400 dòng) hoặc gánh nhiều việc thì tách.
- Một domain một router: `api/agent.py` cho RAG Studio, `api/auth.py` cho xác thực,
  `api/public.py` cho route không cần token (include **không** kèm `require_session`).
  Helper HTTP dùng chung đặt trong `api/common.py`, không đặt nghiệp vụ ở router.
- Nhóm module theo **giai đoạn xử lý** thành package con khi một giai đoạn có từ 3 module
  trở lên (`ingestion`, `rag`) hoặc có nhiều cách làm cùng một việc (`llm`: mỗi nhà cung cấp
  một file, `__init__.py` chỉ chọn provider; `storage`: ổ đĩa / Cloudflare R2; `connectors`: mỗi họ database một file — SQL dùng
  chung `sql.py` cho PostgreSQL và MySQL). Module dùng chung (`db.py`, `config.py`) giữ ở gốc `service/`.
- Thêm nhà cung cấp LLM: dùng SDK chính thức của họ trong file riêng ở `service/llm/`,
  không ép qua lớp tương thích của SDK khác.

## Import trong `service`

- Import module con kèm **alias có prefix `agent_`** để call site rõ nguồn gốc và không đụng tên biến:

  ```python
  from service import db as agent_db
  from service.rag import retrieval as agent_retrieval
  from service.llm import claude as llm_claude  # trong package llm: prefix tên package con

  agent_db.collection(...)
  ```

- Mỗi module con một dòng import, không gộp `from service import db, kb`.

## Schemas

- Mỗi file một nhóm (enums / dto / theo thực thể). File con import từ file anh em
  (`from schemas.enums import ...`), tránh import vòng.
- `schemas/__init__.py` **re-export toàn bộ** type; `api` / `service` import từ package:
  `from schemas import AgentKnowledgeBaseModel`.
- Kết quả connector dùng DTO có tên: `AgentDataSourceProbeDto` và
  `AgentDataSourceQueryDto`; không trả tuple trần cho tầng gọi.
- Đổi tên type làm đổi tên component trong OpenAPI (không đổi JSON). Kiểm tra `../agent-lab-client/src/types/agent.ts`.

## Sau khi refactor

- Dùng `git mv` để giữ lịch sử; cập nhật đường dẫn trong docstring, `docs/` và `scripts/`.
- Kiểm tra: `.venv/Scripts/python.exe -m compileall -q src scripts`, import app
  (`cd src && python -c "import main"`), gọi thử vài endpoint bằng `fastapi.testclient`
  với `MONGODB_URI=mongomock://`.
