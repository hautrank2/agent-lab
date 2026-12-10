"""Lưu file gốc trên Cloudflare R2 qua API tương thích S3 (boto3).

Cấu hình (.env):
    R2_ENDPOINT=https://<account_id>.r2.cloudflarestorage.com
        (hoặc chỉ R2_ACCOUNT_ID — endpoint được ghép từ nó)
    R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY — API token quyền Object Read & Write
    R2_BUCKET_NAME

Bucket để private: chỉ server đọc / ghi bằng key, không cần Public Development URL.
"""

import os
import threading
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from botocore.client import BaseClient

DELETE_BATCH = 1000  # giới hạn số object của một lệnh DeleteObjects

_client = None
_lock = threading.Lock()  # tránh 2 request đầu cùng tạo client


def _endpoint() -> str:
    endpoint = os.getenv("R2_ENDPOINT", "").strip().rstrip("/")
    if endpoint:
        return endpoint
    account = os.getenv("R2_ACCOUNT_ID", "").strip()
    return f"https://{account}.r2.cloudflarestorage.com" if account else ""


def bucket() -> str:
    """Tên bucket."""
    return os.getenv("R2_BUCKET_NAME", "").strip()


def missing_config() -> list[str]:
    """Các biến môi trường còn thiếu."""
    missing = []
    if not _endpoint():
        missing.append("R2_ENDPOINT (or R2_ACCOUNT_ID)")
    for name in ("R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET_NAME"):
        if not os.getenv(name, "").strip():
            missing.append(name)
    return missing


def _get_client() -> "BaseClient":
    global _client
    with _lock:
        if _client is None:
            import boto3
            from botocore.config import Config

            _client = boto3.client(
                "s3",
                endpoint_url=_endpoint(),
                aws_access_key_id=os.getenv("R2_ACCESS_KEY_ID", "").strip(),
                aws_secret_access_key=os.getenv("R2_SECRET_ACCESS_KEY", "").strip(),
                region_name="auto",
                config=Config(
                    retries={"max_attempts": 3, "mode": "standard"},
                    connect_timeout=10,
                    read_timeout=60,
                ),
            )
    return _client


def save(key: str, raw: bytes) -> None:
    """Upload file (ghi đè nếu đã có)."""
    _get_client().put_object(Bucket=bucket(), Key=key, Body=raw)


def read(key: str) -> bytes:
    """Tải file về (FileNotFoundError nếu không có)."""
    client = _get_client()
    try:
        return client.get_object(Bucket=bucket(), Key=key)["Body"].read()
    except client.exceptions.NoSuchKey as e:
        raise FileNotFoundError(f"r2://{bucket()}/{key}") from e


def exists(key: str) -> bool:
    """File có tồn tại không (HEAD, không tải nội dung)."""
    from botocore.exceptions import ClientError

    try:
        _get_client().head_object(Bucket=bucket(), Key=key)
        return True
    except ClientError as e:
        if e.response.get("Error", {}).get("Code") in ("404", "NoSuchKey", "NotFound"):
            return False
        raise


def delete(key: str) -> None:
    """Xoá file; R2 không báo lỗi nếu key không có."""
    _get_client().delete_object(Bucket=bucket(), Key=key)


def delete_prefix(prefix: str) -> None:
    """Xoá mọi object có key bắt đầu bằng prefix, theo lô 1000."""
    client = _get_client()
    keys: list[str] = []
    for page in client.get_paginator("list_objects_v2").paginate(
        Bucket=bucket(), Prefix=prefix
    ):
        keys.extend(obj["Key"] for obj in page.get("Contents", []))
    for start in range(0, len(keys), DELETE_BATCH):
        client.delete_objects(
            Bucket=bucket(),
            Delete={
                "Objects": [{"Key": k} for k in keys[start : start + DELETE_BATCH]],
                "Quiet": True,
            },
        )


def location(key: str) -> str:
    """Vị trí dạng r2://bucket/key."""
    return f"r2://{bucket()}/{key}"
