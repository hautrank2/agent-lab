"""Agent Lab server: RAG Studio — knowledge base, agent, hội thoại, data source, Lab.

Chạy: python run.py  (uvicorn main:app --app-dir src --reload) → http://localhost:8100/docs
"""

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from starlette.middleware.base import RequestResponseEndpoint

# API key LLM, MongoDB… đọc từ agent-lab-server/.env — xem .env.example.
# Nạp TRƯỚC khi import api: vài module đọc biến môi trường lúc import.
load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from api import api_router  # noqa: E402

# Chặn sớm request quá lớn (theo Content-Length) trước khi parse multipart; env MAX_REQUEST_MB
MAX_REQUEST_MB = int(os.getenv("MAX_REQUEST_MB", "100"))

app = FastAPI(title="Agent Lab")


# Khai báo TRƯỚC CORS: middleware thêm sau nằm ngoài, nên CORS vẫn gắn header cho response 413.
@app.middleware("http")
async def limit_request_size(
    request: Request, call_next: RequestResponseEndpoint
) -> Response:
    """Chặn request vượt giới hạn trước khi parse body."""
    length = request.headers.get("content-length", "")
    if length.isdigit() and int(length) > MAX_REQUEST_MB * 1024 * 1024:
        return JSONResponse(
            status_code=413,
            content={"detail": f"Request too large (max {MAX_REQUEST_MB} MB)"},
        )
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    # Không dùng cookie/auth -> không cần credentials (bật lên thì Starlette phản chiếu Origin)
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)


@app.get("/health")
def health() -> dict[str, str]:
    """Trả trạng thái sống của tiến trình API."""
    return {"status": "ok"}
