"""Gemini embedding qua REST: không tải model hoặc PyTorch vào server.

Model và số chiều cố định để vector đã lưu luôn cùng không gian với query.
Các model local cũ chỉ giữ metadata để đọc dữ liệu và chuyển kho sang Gemini.
"""

import json
import os
import time
from collections.abc import Callable
from urllib import error as urllib_error
from urllib import request as urllib_request

import numpy as np

from schemas import AgentEmbeddingModelEnum, AgentEmbeddingSpecDto

API_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:batchEmbedContents"
BATCH_SIZE = 8
REQUEST_TIMEOUT = 60
MAX_ATTEMPTS = 8
MAX_RETRY_DELAY = 65  # giây; quota free tier tính theo phút
EMBEDDING_SPECS: dict[AgentEmbeddingModelEnum, AgentEmbeddingSpecDto] = {
    AgentEmbeddingModelEnum.gemini: AgentEmbeddingSpecDto(
        repo="gemini-embedding-001", dim=768, max_seq_length=2048,
        query_prefix="", passage_prefix="",
        note="Gemini API: multilingual, 768 dimensions. Requires GEMINI_API_KEY; no local model. "
        "Free-tier quotas apply; document and query text are sent to Google.",
    ),
    AgentEmbeddingModelEnum.bge_base_en: AgentEmbeddingSpecDto(
        repo="BAAI/bge-base-en-v1.5", dim=768, max_seq_length=512,
        query_prefix="", passage_prefix="", note="Legacy model; switch this knowledge base to Gemini to reprocess documents.",
    ),
    AgentEmbeddingModelEnum.minilm: AgentEmbeddingSpecDto(
        repo="sentence-transformers/all-MiniLM-L6-v2", dim=384, max_seq_length=256,
        query_prefix="", passage_prefix="", note="Legacy model; switch this knowledge base to Gemini to reprocess documents.",
    ),
}


class EmbeddingNotConfiguredError(RuntimeError):
    """Chưa cấu hình API key cho embedding."""


class EmbeddingCallError(RuntimeError):
    """Gemini không trả được vector hợp lệ; thông báo không chứa key hoặc nội dung."""


def get_spec(model: AgentEmbeddingModelEnum) -> AgentEmbeddingSpecDto:
    """Chỉ cho tạo vector Gemini; không trộn vector local cũ với vector mới."""
    if model != AgentEmbeddingModelEnum.gemini:
        raise ValueError(
            "Local embeddings are no longer supported. Change the knowledge base "
            "embedding model to gemini-embedding-001 to reprocess its original documents."
        )
    return EMBEDDING_SPECS[model]


def is_loaded(model: AgentEmbeddingModelEnum) -> bool:
    """Không có model nào được tải vào RAM trên server."""
    return False


def embed_texts(
    texts: list[str], model: AgentEmbeddingModelEnum, task_type: str,
    on_progress: Callable[[int, int], None] | None = None,
    on_batch: Callable[[int, np.ndarray], None] | None = None,
) -> np.ndarray:
    """Gọi Gemini theo batch nhỏ, kiểm tra và L2-normalize từng vector."""
    spec = get_spec(model)
    if task_type not in ("RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"):
        raise ValueError("Unsupported embedding task type")
    if not texts:
        return np.empty((0, spec.dim), dtype=np.float32)
    if any(not text.strip() for text in texts):
        raise ValueError("Embedding texts must not be empty")
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key.startswith("your-"):
        raise EmbeddingNotConfiguredError("Set GEMINI_API_KEY in agent-lab-server/.env and restart the server")

    # Một ma trận, không giữ các batch rồi concatenate thêm một bản.
    matrix = np.empty((len(texts), spec.dim), dtype=np.float32)
    if on_progress is not None:
        on_progress(0, len(texts))
    for start in range(0, len(texts), BATCH_SIZE):
        batch_texts = texts[start:start + BATCH_SIZE]
        payload = {
            "requests": [
                {
                    "model": f"models/{spec.repo}",
                    "content": {"parts": [{"text": text}]},
                    "taskType": task_type,
                    "outputDimensionality": spec.dim,
                }
                for text in batch_texts
            ]
        }
        req = urllib_request.Request(
            API_URL, data=json.dumps(payload).encode("utf-8"), method="POST",
            headers={"Content-Type": "application/json", "x-goog-api-key": api_key},
        )
        for attempt in range(MAX_ATTEMPTS):
            try:
                with urllib_request.urlopen(req, timeout=REQUEST_TIMEOUT) as response:
                    result = json.load(response)
                break
            except urllib_error.HTTPError as exc:
                status = exc.code
                retry_after = (exc.headers.get("Retry-After", "") if exc.headers else "") or ""
                # Lấy message lỗi + RetryInfo của Google (không chứa nội dung văn bản); bỏ key nếu có.
                google_message, google_delay = "", None
                try:
                    error_body = json.loads(exc.read() or b"{}").get("error", {})
                    google_message = str(error_body.get("message", ""))
                    for item in error_body.get("details", []):
                        if str(item.get("@type", "")).endswith("RetryInfo"):
                            google_delay = float(str(item.get("retryDelay", "")).rstrip("s"))
                except (ValueError, UnicodeError, AttributeError, OSError, TypeError):
                    pass
                exc.close()
                if status in (429, 500, 502, 503, 504) and attempt + 1 < MAX_ATTEMPTS:
                    # Free tier giới hạn số văn bản mỗi phút: chờ đúng thời gian Google yêu cầu.
                    if google_delay is not None:
                        delay = google_delay + 1
                    elif retry_after.isdigit():
                        delay = float(retry_after)
                    else:
                        delay = min(2 ** attempt, MAX_RETRY_DELAY)
                    # Delay quá dài (vd hết quota theo ngày) → báo lỗi ngay, không treo worker.
                    if delay <= MAX_RETRY_DELAY:
                        time.sleep(delay)
                        continue
                hint = {
                    400: " Check GEMINI_API_KEY is valid.",
                    401: " Check Gemini API key access.",
                    402: " Google AI Studio prepaid credits are depleted; add funds or use a key "
                         "from a project on the free tier.",
                    403: " Check Gemini API key access.",
                    429: " Gemini quota exceeded; wait and retry, or check your API quota.",
                }.get(status, "")
                detail = google_message.replace(api_key, "<key>").strip()[:600]
                raise EmbeddingCallError(
                    f"Gemini embedding request failed (HTTP {status}).{hint}"
                    + (f" Google: {detail}" if detail else "")
                ) from None
            except (urllib_error.URLError, TimeoutError, OSError):
                if attempt + 1 < MAX_ATTEMPTS:
                    time.sleep(min(2 ** attempt, MAX_RETRY_DELAY))
                    continue
                raise EmbeddingCallError("Cannot reach Gemini embedding API; retry later.") from None
            except (ValueError, UnicodeError):
                raise EmbeddingCallError("Gemini embedding API returned invalid JSON.") from None
        try:
            batch = np.asarray([item["values"] for item in result["embeddings"]], dtype=np.float32)
            if batch.shape != (len(batch_texts), spec.dim) or not np.isfinite(batch).all():
                raise ValueError("Invalid vector dimensions or values")
            norms = np.linalg.norm(batch, axis=1, keepdims=True)
            if not np.isfinite(norms).all() or np.any(norms == 0):
                raise ValueError("Invalid vector norms")
            batch /= norms
        except (KeyError, TypeError, ValueError, OverflowError):
            raise EmbeddingCallError("Gemini embedding API returned invalid vectors.") from None
        matrix[start:start + len(batch)] = batch
        if on_batch is not None:
            on_batch(start, batch)
        if on_progress is not None:
            on_progress(start + len(batch), len(texts))
    return matrix


def embed_passages(
    texts: list[str], model: AgentEmbeddingModelEnum,
    on_progress: Callable[[int, int], None] | None = None,
    on_batch: Callable[[int, np.ndarray], None] | None = None,
) -> np.ndarray:
    """Tạo vector tài liệu với task RETRIEVAL_DOCUMENT."""
    return embed_texts(texts, model, "RETRIEVAL_DOCUMENT", on_progress, on_batch)


def embed_query(text: str, model: AgentEmbeddingModelEnum) -> np.ndarray:
    """Tạo vector câu hỏi cùng model/số chiều với tài liệu."""
    return embed_texts([text], model, "RETRIEVAL_QUERY")[0]
