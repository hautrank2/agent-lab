"""Tiện ích router: chuẩn hoá lỗi service và đọc file upload có giới hạn."""

import logging
from collections.abc import AsyncIterator, Callable, Generator

import anyio
from fastapi import HTTPException, UploadFile
from pymongo.errors import PyMongoError
from starlette.concurrency import iterate_in_threadpool, run_in_threadpool

from schemas.common import ErrorResponseModel
from service import auth as agent_auth
from service import db as agent_db
from service import kb as agent_kb
from service import rate_limit as agent_rate_limit
from service import storage as agent_storage
from service.ingestion import embedding as agent_embedding
from service.rag import chat as agent_chat

logger = logging.getLogger(__name__)

ERROR_RESPONSES = {
    code: {"model": ErrorResponseModel} for code in (400, 401, 403, 404, 429, 500, 502, 503)
}


def run[T](fn: Callable[..., T], *args: object) -> T:
    """Gọi service đồng bộ và chuyển lỗi nghiệp vụ thành HTTP status phù hợp."""
    try:
        return fn(*args)
    except agent_db.NotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except agent_db.DatabaseNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except agent_storage.StorageNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except agent_embedding.EmbeddingNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except agent_embedding.EmbeddingCallError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except PyMongoError as exc:
        raise HTTPException(status_code=503, detail=f"MongoDB error: {exc}") from exc
    except agent_rate_limit.RateLimitError as exc:
        raise HTTPException(
            status_code=429, detail=str(exc), headers={"Retry-After": str(exc.retry_after)}
        ) from exc
    except agent_chat.LlmCallError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    except agent_auth.AuthError as exc:
        raise HTTPException(
            status_code=401, detail=str(exc), headers={"WWW-Authenticate": "Bearer"}
        ) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("Service call failed")
        raise HTTPException(status_code=500, detail="Internal server error") from exc


async def managed_stream(source: Generator[str, None, None]) -> AsyncIterator[str]:
    """Đóng generator RAG khi HTTP disconnect để lưu câu trả lời đang viết."""
    try:
        async for chunk in iterate_in_threadpool(source):
            yield chunk
    finally:
        with anyio.CancelScope(shield=True):
            await run_in_threadpool(source.close)


def read_uploads(files: list[UploadFile]) -> list[tuple[str, bytes]]:
    """Đọc tối đa giới hạn + 1 byte mỗi file để service kiểm tra kích thước."""
    return [
        (file.filename or "untitled", file.file.read(agent_kb.MAX_FILE_BYTES + 1))
        for file in files
    ]
