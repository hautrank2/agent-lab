# Agent Lab server — project context

@.claude/rules/global.md
@.claude/rules/structure.md

## What it is

FastAPI server của RAG Studio (Agent Lab): knowledge base (upload → chunk → embedding),
agent (LLM + system prompt + kho + data source), hội thoại stream SSE, Ask API, Lab thử
chunking / embedding. Dữ liệu trong MongoDB. Client Next.js ở `../agent-lab-client`.
Trả lời bằng tiếng Việt. Giữ nguyên các thay đổi chưa commit không liên quan.

## Stack

Python 3.13 (venv `.venv`), FastAPI, Pydantic v2, pymongo, sentence-transformers,
openai + anthropic (gọi LLM), psycopg / PyMySQL / sqlglot (data source). Không có test runner.

## Docs

- API: `docs/api.md` — cập nhật khi đổi API.
- Kiến trúc RAG: `docs/rag-guide.md`; ghi chú chunking / embedding: `docs/chunking-va-embedding.md`.

## Verification

```
.venv/Scripts/python.exe -m compileall -q src scripts
cd src && ../.venv/Scripts/python.exe -c "import main"
```

Chạy dev: `python run.py` → http://localhost:8100/docs
