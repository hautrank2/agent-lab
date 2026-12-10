"""Lưu file gốc trên ổ đĩa server, dưới AGENT_STORAGE_DIR.

Mặc định `agent-lab-server/storage/agent/` (đã nằm trong .gitignore);
Docker đặt AGENT_STORAGE_DIR=/data/storage/agent trên volume.
"""

import os
import shutil
from pathlib import Path


def root() -> Path:
    """Thư mục gốc chứa file."""
    custom = os.getenv("AGENT_STORAGE_DIR", "").strip()
    return (
        Path(custom)
        if custom
        else Path(__file__).resolve().parents[3] / "storage" / "agent"
    )


def missing_config() -> list[str]:
    """Backend local không cần cấu hình bắt buộc."""
    return []


def save(key: str, raw: bytes) -> None:
    """Ghi file theo key, tạo thư mục khi cần."""
    path = root() / key
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(raw)


def read(key: str) -> bytes:
    """Đọc file theo key (FileNotFoundError nếu không có)."""
    return (root() / key).read_bytes()


def exists(key: str) -> bool:
    """File có tồn tại không."""
    return (root() / key).is_file()


def delete(key: str) -> None:
    """Xoá file nếu có."""
    (root() / key).unlink(missing_ok=True)


def delete_prefix(prefix: str) -> None:
    """Xoá thư mục ứng với prefix (vd "knowledge_base/<kb_id>/")."""
    shutil.rmtree(root() / prefix.strip("/"), ignore_errors=True)


def location(key: str) -> str:
    """Đường dẫn tuyệt đối trên đĩa."""
    return str(root() / key)
