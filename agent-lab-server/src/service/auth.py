"""Xác thực studio: tài khoản, phiên đăng nhập (token Bearer) và đổi mật khẩu.

- Mật khẩu băm PBKDF2-SHA256 (stdlib, không thêm dependency), mỗi tài khoản một salt.
- Token là chuỗi ngẫu nhiên trả cho client một lần; MongoDB chỉ lưu SHA-256 của token
  nên lộ database cũng không dùng lại được phiên. Đăng xuất = xoá phiên.
- Lần đầu dùng mà collection `users` rỗng thì tạo tài khoản mặc định
  (AUTH_DEFAULT_USERNAME / AUTH_DEFAULT_PASSWORD, mặc định `hautrank2` / `Admin@123`).

Biến môi trường: AUTH_SESSION_DAYS (mặc định 7) — thời hạn một phiên.

Dữ liệu theo người dùng: knowledge base, agent, data source, drive và hội thoại có
`owner_id`. Dependency `api.auth.require_session` gắn user của request vào contextvar
(`bind_user`); service đọc lại bằng `current_user_id()` / `owner_query()` / `require_owner()`.
Dữ liệu tạo trước khi có đăng nhập được gán cho tài khoản mặc định ở lần dùng đầu.
"""

import base64
import hashlib
import hmac
import os
import re
import secrets
import threading
from contextvars import ContextVar
from datetime import datetime, timedelta, timezone

from bson import ObjectId
from pymongo import ASCENDING
from pymongo.collection import Collection

from schemas import (
    AgentLoginResultModel,
    AgentOwnerScopeEnum,
    AgentPasswordChangeModel,
    AgentSessionDto,
    AgentUserModel,
)
from service import db as agent_db

PBKDF2_ITERATIONS = 600_000
DEFAULT_USERNAME = "hautrank2"
DEFAULT_PASSWORD = "Admin@123"
DEFAULT_SESSION_DAYS = 7
INVALID_LOGIN = "Incorrect username or password"
# Collection có chủ sở hữu (`owner_id`).
OWNED_COLLECTIONS = ("knowledge_bases", "agents", "data_sources", "drives", "conversations")

_seed_lock = threading.Lock()
_seeded = False
_current_user: ContextVar[ObjectId | None] = ContextVar("agent_current_user", default=None)


class AuthError(PermissionError):
    """Chưa đăng nhập / token sai / hết hạn / sai mật khẩu — API trả 401."""


# ======================= Mật khẩu =======================


def hash_password(password: str) -> str:
    """Băm mật khẩu: `pbkdf2_sha256$<vòng lặp>$<salt>$<hash>` (base64)."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return "$".join([
        "pbkdf2_sha256",
        str(PBKDF2_ITERATIONS),
        base64.b64encode(salt).decode(),
        base64.b64encode(digest).decode(),
    ])


def verify_password(password: str, encoded: str) -> bool:
    """So mật khẩu với chuỗi đã băm, thời gian so sánh không phụ thuộc nội dung."""
    try:
        algorithm, iterations, salt, expected = encoded.split("$")
    except ValueError:
        return False
    if algorithm != "pbkdf2_sha256":
        return False
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode(), base64.b64decode(salt), int(iterations)
    )
    return hmac.compare_digest(digest, base64.b64decode(expected))


def validate_new_password(password: str) -> None:
    """Mật khẩu mới: ≥ 8 ký tự, có chữ hoa, chữ thường và chữ số."""
    if (
        len(password) < 8
        or not re.search(r"[A-Z]", password)
        or not re.search(r"[a-z]", password)
        or not re.search(r"\d", password)
    ):
        raise ValueError(
            "New password must be at least 8 characters and include "
            "an uppercase letter, a lowercase letter and a digit"
        )


# ======================= Collection =======================


def _users() -> Collection:
    """Collection `users`; lần đầu thì tạo index và tài khoản mặc định nếu chưa có ai."""
    global _seeded
    db = agent_db.get_db()
    if _seeded:
        return db.users
    with _seed_lock:
        if not _seeded:
            db.users.create_index([("username", ASCENDING)], unique=True)
            db.sessions.create_index([("token_hash", ASCENDING)], unique=True)
            db.sessions.create_index([("user_id", ASCENDING)])
            # MongoDB tự xoá phiên hết hạn (mongomock bỏ qua, nên vẫn kiểm tra khi đọc).
            db.sessions.create_index([("expires_at", ASCENDING)], expireAfterSeconds=0)
            for name in OWNED_COLLECTIONS:
                db[name].create_index([("owner_id", ASCENDING)])
            if db.users.count_documents({}, limit=1) == 0:
                now = agent_db.now()
                db.users.insert_one({
                    "username": os.getenv("AUTH_DEFAULT_USERNAME", "").strip()
                    or DEFAULT_USERNAME,
                    "password_hash": hash_password(
                        os.getenv("AUTH_DEFAULT_PASSWORD", "") or DEFAULT_PASSWORD
                    ),
                    "created_at": now,
                    "updated_at": now,
                    "password_changed_at": None,
                })
            # Dữ liệu có từ trước khi có đăng nhập thuộc về tài khoản mặc định
            # (hoặc tài khoản tạo sớm nhất nếu đã đổi tên).
            owner = db.users.find_one(
                {"username": os.getenv("AUTH_DEFAULT_USERNAME", "").strip() or DEFAULT_USERNAME}
            ) or db.users.find_one(sort=[("created_at", ASCENDING)])
            for name in OWNED_COLLECTIONS:
                db[name].update_many(
                    {"owner_id": {"$exists": False}}, {"$set": {"owner_id": owner["_id"]}}
                )
            _seeded = True
    return db.users


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _to_user(doc: dict) -> AgentUserModel:
    return AgentUserModel(
        id=str(doc["_id"]),
        username=doc["username"],
        created_at=doc["created_at"],
        password_changed_at=doc.get("password_changed_at"),
    )


def _as_utc(value: datetime) -> datetime:
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


# ======================= Chủ sở hữu dữ liệu =======================


def bind_user(user_id: str) -> None:
    """Gắn user cho request hiện tại (gọi trong dependency async của tầng API)."""
    _current_user.set(ObjectId(user_id))


def current_user_id() -> ObjectId:
    """User của request hiện tại; chưa gắn thì AuthError (401)."""
    user_id = _current_user.get()
    if user_id is None:
        raise AuthError("Not authenticated")
    return user_id


def owner_query(scope: AgentOwnerScopeEnum) -> dict:
    """Bộ lọc MongoDB theo phạm vi: `mine` = của user hiện tại, `all` = tất cả."""
    return {"owner_id": current_user_id()} if scope == AgentOwnerScopeEnum.mine else {}


def owner_fields(record: dict) -> dict:
    """Field `owner_id` / `is_mine` cho model trả về client."""
    owner_id = record.get("owner_id")
    return {
        "owner_id": str(owner_id) if owner_id else None,
        "is_mine": owner_id is not None and owner_id == _current_user.get(),
    }


def require_owner(record: dict, what: str) -> None:
    """Chỉ chủ sở hữu được sửa / xoá; người khác nhận 403."""
    if record.get("owner_id") != current_user_id():
        raise PermissionError(f"Only the owner can change this {what}")


# ======================= Phiên =======================


def login(username: str, password: str) -> AgentLoginResultModel:
    """Kiểm tra tài khoản, tạo phiên mới và trả token (chỉ trả một lần)."""
    users = _users()
    doc = users.find_one({"username": username.strip()})
    # Vẫn băm khi không có tài khoản để thời gian phản hồi không lộ username tồn tại.
    if doc is None:
        verify_password(password, hash_password("dummy-password"))
        raise AuthError(INVALID_LOGIN)
    if not verify_password(password, doc["password_hash"]):
        raise AuthError(INVALID_LOGIN)

    token = secrets.token_urlsafe(32)
    now = agent_db.now()
    days = int(os.getenv("AUTH_SESSION_DAYS", "") or DEFAULT_SESSION_DAYS)
    expires_at = now + timedelta(days=days)
    users.database.sessions.insert_one({
        "token_hash": _token_hash(token),
        "user_id": doc["_id"],
        "created_at": now,
        "expires_at": expires_at,
    })
    return AgentLoginResultModel(token=token, expires_at=expires_at, user=_to_user(doc))


def authenticate(token: str) -> AgentSessionDto:
    """Token → phiên hợp lệ; sai hoặc hết hạn thì AuthError."""
    if not token:
        raise AuthError("Not authenticated")
    users = _users()
    token_hash = _token_hash(token)
    session = users.database.sessions.find_one({"token_hash": token_hash})
    if session is None or _as_utc(session["expires_at"]) <= agent_db.now():
        raise AuthError("Session expired or invalid — please sign in again")
    doc = users.find_one({"_id": session["user_id"]})
    if doc is None:
        raise AuthError("Session expired or invalid — please sign in again")
    return AgentSessionDto(user=_to_user(doc), token_hash=token_hash)


def logout(session: AgentSessionDto) -> None:
    """Xoá phiên hiện tại; token cũ không dùng được nữa."""
    _users().database.sessions.delete_one({"token_hash": session.token_hash})


def change_password(session: AgentSessionDto, body: AgentPasswordChangeModel) -> AgentUserModel:
    """Đổi mật khẩu; đăng xuất mọi phiên khác, giữ phiên đang dùng."""
    users = _users()
    user_id = agent_db.oid(session.user.id, "User")
    doc = agent_db.find_or_404(users, user_id, "User")
    if not verify_password(body.current_password, doc["password_hash"]):
        # 400 chứ không 401: phiên vẫn hợp lệ, client không nên đăng xuất.
        raise ValueError("Current password is incorrect")
    if body.new_password == body.current_password:
        raise ValueError("New password must differ from the current password")
    validate_new_password(body.new_password)

    now = agent_db.now()
    users.update_one(
        {"_id": user_id},
        {"$set": {
            "password_hash": hash_password(body.new_password),
            "password_changed_at": now,
            "updated_at": now,
        }},
    )
    users.database.sessions.delete_many(
        {"user_id": user_id, "token_hash": {"$ne": session.token_hash}}
    )
    return _to_user(users.find_one({"_id": user_id}))
