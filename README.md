# Agent Lab — Nimbus RAG Studio

Knowledge base (upload → chunk → embedding), agent đọc tài liệu và truy vấn database
(chỉ đọc), hỏi đáp có trích nguồn, Lab thử chunking / embedding.

| Thư mục | Stack | Chạy dev | Địa chỉ |
|---------|-------|----------|---------|
| `agent-lab-server/` | FastAPI, Python 3.13, MongoDB | `.venv\Scripts\python run.py` | http://localhost:8100/docs |
| `agent-lab-client/` | Next.js 16, React 19, Tailwind v4 | `pnpm dev` | http://localhost:8180 |

## Bắt đầu

```powershell
cd agent-lab-server
py -3.13 -m venv .venv
.venv\Scripts\python -m pip install -r requirements.txt
copy .env.example .env   # điền MONGODB_URI + GEMINI_API_KEY + GROQ_API_KEY
.venv\Scripts\python run.py
```

```powershell
cd agent-lab-client
pnpm install
copy .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8100
pnpm dev
```

Khách không cần đăng nhập xem được `/explore` (giới thiệu studio), `/trial` (chat thử, không lưu hội
thoại) và `/explore/challenge` (đoán đoạn văn chứa câu trả lời). Các trang này không đọc dữ liệu
trong studio; tắt phần AI cho khách bằng `AGENT_GUEST=0`.

API ở `agent-lab-server/docs/api.md`, kiến trúc RAG ở `agent-lab-server/docs/rag-guide.md`.

Server dùng **Gemini Embedding API** (`gemini-embedding-001`, 768 chiều) và mặc định
**Groq LLM**. Không cần PyTorch, sentence-transformers, model cache hoặc GPU.
`.env.example` có sẵn placeholder; giữ API key trong `.env` hoặc secrets của hosting.
Free tier phụ thuộc quota của từng nhà cung cấp, chưa bảo đảm server vừa RAM 512 MB.
Xem [hướng dẫn chuyển đổi](agent-lab-server/docs/cloud-embedding.md) để xử lý lại
các kho BGE/MiniLM cũ và deploy trên hosting ít RAM.

Trang hỏi đáp dùng **AG-UI 1.0** qua SSE, SDK Python `ag-ui-protocol` và client
`@ag-ui/client`. Giao diện, RAG và lịch sử hội thoại dùng cùng lõi với API SSE cũ.
Hợp đồng endpoint và custom event: [API AG-UI](agent-lab-server/docs/api.md#ag-ui).

Kiểm tra tích hợp không cần LLM hoặc MongoDB thật (Node.js 22.18+ để chạy TypeScript):

```powershell
cd agent-lab-server
.venv\Scripts\python scripts/test_ag_ui.py
cd ../agent-lab-client
pnpm test:ag-ui
```

Test client chạy test backend để lấy SSE thật, rồi đọc bằng `HttpAgent` và adapter UI;
bao gồm Unicode, tool/Drive, lỗi, ngắt kết nối và tương thích API cũ.
