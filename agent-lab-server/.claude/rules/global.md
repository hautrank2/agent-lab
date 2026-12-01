# Quy tắc code — Global

Quy ước cho toàn bộ server (Python / FastAPI).

## 1. Style & đặt tên (PEP 8)

- `snake_case` cho hàm, biến, module/file: `upload_documents`, `chat.py`.
- `PascalCase` cho class: `AgentProfileModel`.
- `UPPER_CASE` cho hằng số, đặt ở đầu file: `MAX_TOOL_ROUNDS`, `DEFAULT_DB_NAME`.
- Có **type hints** cho tham số và giá trị trả về.
- Có **docstring** cho module và hàm public.

## 1a. Không tách hàm chỉ gọi một lần

- Hàm private (`_ten_ham`) chỉ được gọi **đúng một chỗ** thì viết thẳng vào nơi gọi, không tách thành hàm riêng. Đọc code không phải nhảy qua lại giữa các hàm để theo một luồng xử lý.
- Dùng comment ngắn để chia các bước trong hàm dài, thay vì tách hàm chỉ để đặt tên.
- Chỉ tách hàm riêng khi:
  - được gọi từ **2 chỗ trở lên**;
  - là API public của module (gọi từ file khác, endpoint);
  - được truyền đi như giá trị (callback, `key=`, hàm chạy trong thread/executor);
  - đệ quy.

## 2. Import

- **Import module, không import hàm lẻ** — để đọc code biết ngay hàm đến từ đâu:
  ```python
  from service import kb as agent_kb
  agent_kb.upload_documents(...)    # rõ nguồn gốc
  ```
- Nhóm import thành 3 khối, cách nhau dòng trống: **stdlib → third-party → local**.
- **Không dùng** `from x import *`.

## 3. Kiến trúc thư mục

- **Toàn bộ code nằm trong `src/`**. Chạy với `--app-dir src`.
- Chia theo **tầng (layer)**: `api/` (router) → `service/` (nghiệp vụ) → `schemas/` (kiểu dữ liệu). Giao diện ở client Next.js `../agent-lab-client`.
- Chi tiết cách tách file/thư mục: xem `.claude/rules/structure.md`.

## 4. Quy ước API

- **Mọi endpoint đều dưới prefix `/api`** (đặt một lần ở `api/__init__.py`) → `/api/agents`, `/api/knowledge-bases/...`.
- Endpoint viết `def` (không phải `async def`): embedding nặng CPU và pymongo là driver đồng bộ — FastAPI chạy `def` trong threadpool nên không chặn event loop.
- **Response lỗi** luôn là JSON `{ "detail": "<message>" }` với status phù hợp (`400` dữ liệu sai, `403` tính năng tắt, `404` không có, `422` validation, `502` LLM lỗi, `503` chưa cấu hình MongoDB). Lỗi `500` chỉ trả message chung, chi tiết ghi bằng `logger.exception(...)`.
- Validate đầu vào bằng **type/schema** (Enum, `ge/le`…) để FastAPI tự trả `422` và hiện đúng trong Swagger.

## 5. Types / Schemas

- Kiểu dữ liệu đặt trong `src/schemas/` (Enum, Pydantic model); kiểu chung (`ErrorResponseModel`) ở `src/schemas/common.py`.
- ⚠️ **KHÔNG đặt tên thư mục là `types`** — sẽ che module chuẩn `types` của Python (vì `src` nằm đầu `sys.path`). Dùng `schemas`.
- **Mỗi type có prefix `Agent` + suffix theo loại:** `Enum`, `Model` (Pydantic), `Dto` (truyền nội bộ), `Type` (kiểu khác). Ví dụ `AgentKnowledgeBaseModel`, `AgentDocumentStatusEnum`, `AgentToolOutcomeDto`.
- Hàm service trả về kiểu có tên rõ ràng thay cho tuple trần.

## 6. Môi trường & chạy

- **Chạy dev:** `python run.py` (bọc sẵn `uvicorn main:app --app-dir src --port 8100 --reload`).
- **Venv dùng Python 3.13.** Tránh 3.14 (nhiều thư viện chưa có wheel).
- **`requirements.txt` tối giản và pin version** (`==`) — chỉ dependency trực tiếp.
- **Deploy bằng Docker** (`docker compose up -d --build`); `.env` nạp qua `env_file`.
- CORS: cho phép tất cả origin, không bật credentials.
- Không in / commit `.env` (API key LLM, MONGODB_URI).

## 7. Tài liệu & Git

- Tài liệu API ở `docs/api.md`; **cập nhật docs mỗi khi đổi API** (path, param, response, lỗi).
- Khi di chuyển/đổi tên file, dùng **`git mv`** để giữ lịch sử.
