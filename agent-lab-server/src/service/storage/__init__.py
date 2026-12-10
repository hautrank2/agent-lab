"""Lưu file gốc của tài liệu: ổ đĩa server (`local`) hoặc Cloudflare R2 (`r2`).

Chọn bằng AGENT_STORAGE_BACKEND=local|r2 (mặc định local). Tài liệu chỉ ghi
`storage_key` tương đối — "knowledge_base/<kb_id>/<doc_id><ext>" — nên đổi máy, đổi thư mục
hay đổi backend không làm hỏng liên kết. Giữ file gốc để xử lý lại khi đổi
model embedding / cách chia chunk.
"""

import os
from types import ModuleType

from service.storage import local as storage_local
from service.storage import r2 as storage_r2

BACKENDS: dict[str, ModuleType] = {"local": storage_local, "r2": storage_r2}

# Thư mục con cho file gốc của knowledge base — chừa chỗ cho loại file khác trong cùng bucket.
KB_FOLDER = "knowledge_base"


class StorageNotConfiguredError(RuntimeError):
    """Chọn backend nhưng thiếu cấu hình (vd thiếu key R2)."""


def backend_name() -> str:
    """Tên backend đang dùng: `local` hoặc `r2`."""
    name = os.getenv("AGENT_STORAGE_BACKEND", "").strip().lower() or "local"
    if name not in BACKENDS:
        raise StorageNotConfiguredError(
            f"AGENT_STORAGE_BACKEND={name!r} is not supported — use local or r2"
        )
    return name


def _backend() -> ModuleType:
    backend = BACKENDS[backend_name()]
    missing = backend.missing_config()
    if missing:
        raise StorageNotConfiguredError(
            f"Storage backend {backend_name()!r} is missing {', '.join(missing)}"
        )
    return backend


def kb_prefix(kb_id: object) -> str:
    """Prefix chứa mọi file gốc của một kho: "knowledge_base/<kb_id>/"."""
    return f"{KB_FOLDER}/{kb_id}/"


def make_key(kb_id: object, doc_id: object, ext: str) -> str:
    """Key của file gốc: "knowledge_base/<kb_id>/<doc_id><ext>"."""
    return f"{kb_prefix(kb_id)}{doc_id}{ext}"


def save(key: str, raw: bytes) -> None:
    """Ghi file gốc (ghi đè nếu đã có)."""
    _backend().save(key, raw)


def read(key: str) -> bytes:
    """
    Đọc file gốc.

    Raises:
        FileNotFoundError: không có file với key này
    """
    return _backend().read(key)


def exists(key: str) -> bool:
    """File gốc còn tồn tại không."""
    return _backend().exists(key)


def delete(key: str | None) -> None:
    """Xoá file gốc nếu có; không có thì bỏ qua."""
    if key:
        _backend().delete(key)


def delete_prefix(prefix: str) -> None:
    """Xoá mọi file có key bắt đầu bằng `prefix` (vd mọi file của một kho)."""
    _backend().delete_prefix(prefix)


def location(key: str) -> str:
    """Vị trí đọc được cho người xem: đường dẫn trên đĩa hoặc r2://bucket/key."""
    return _backend().location(key)
