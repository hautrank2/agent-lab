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
- Kiến trúc Q&A (sơ đồ): `docs/qa-architecture.md`.

## Rules

- Bám theo convention Python của `D:/web/ai4us/py-server`; các rule áp dụng cho
  repo này nằm trong `.claude/rules/`, được import ở đầu file.
- Giữ cấu trúc dành cho một domain Agent: router `api/agent.py`, helper HTTP
  dùng chung ở `api/common.py`, nghiệp vụ ở `service/`, kiểu dữ liệu ở `schemas/`.
- Không sao chép các phần media / face / HLS của server tham chiếu.

## Verification

```
.venv/Scripts/python.exe -m compileall -q src scripts
cd src && ../.venv/Scripts/python.exe -c "import main"
```

Chạy dev: `python run.py` → http://localhost:8100/docs
