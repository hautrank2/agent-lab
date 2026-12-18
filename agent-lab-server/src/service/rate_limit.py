"""Giới hạn số request trong một cửa sổ trượt 60 giây, lưu trong RAM.

Dùng cho route public (embed widget, webhook sync). Bộ đếm nằm trong tiến trình nên chỉ
đúng khi server chạy **một worker** (cấu hình deploy hiện tại); chạy nhiều worker thì
mỗi worker đếm riêng, giới hạn thực tế nhân theo số worker.

Biến môi trường: AGENT_TRUST_PROXY=1 khi API đứng sau reverse proxy (Nginx…) — lấy IP khách
từ phần tử cuối của `X-Forwarded-For` (do proxy tin cậy thêm vào) thay vì IP của proxy.
"""

import os
import threading
import time
from collections import deque

WINDOW_S = 60.0
# Dọn các khoá không còn request trong cửa sổ khi bảng quá lớn, tránh phình RAM.
MAX_KEYS = 50_000

_lock = threading.Lock()
_hits: dict[str, deque[float]] = {}


class RateLimitError(RuntimeError):
    """Vượt giới hạn request — API trả 429 kèm Retry-After."""

    def __init__(self, retry_after: int) -> None:
        super().__init__("Too many requests — please wait a moment")
        self.retry_after = retry_after


def client_ip(peer: str, forwarded_for: str) -> str:
    """IP khách: IP kết nối, hoặc `X-Forwarded-For` khi bật AGENT_TRUST_PROXY."""
    if os.getenv("AGENT_TRUST_PROXY", "").strip() == "1" and forwarded_for.strip():
        return forwarded_for.split(",")[-1].strip() or peer
    return peer


def hit(key: str, limit: int) -> None:
    """
    Ghi một request cho `key`; quá `limit` request trong 60 giây thì từ chối (không ghi).

    Raises:
        RateLimitError: đã đủ `limit` request trong cửa sổ hiện tại
    """
    now = time.monotonic()
    with _lock:
        if len(_hits) > MAX_KEYS:
            for stale in [k for k, q in _hits.items() if not q or now - q[-1] > WINDOW_S]:
                del _hits[stale]
        queue = _hits.setdefault(key, deque())
        while queue and now - queue[0] > WINDOW_S:
            queue.popleft()
        if len(queue) >= limit:
            raise RateLimitError(max(1, int(WINDOW_S - (now - queue[0])) + 1))
        queue.append(now)
