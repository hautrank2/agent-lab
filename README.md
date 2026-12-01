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
copy .env.example .env   # điền MONGODB_URI + 1 key LLM (hoặc Ollama)
.venv\Scripts\python run.py
```

```powershell
cd agent-lab-client
pnpm install
copy .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8100
pnpm dev
```

API ở `agent-lab-server/docs/api.md`, kiến trúc RAG ở `agent-lab-server/docs/rag-guide.md`.
