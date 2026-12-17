"""Drive: tài khoản OneDrive / Google Drive mà agent được đọc (collection `drives`).

Đăng nhập từ studio, không giữ mật khẩu: OneDrive bằng device code, Google bằng authorization
code + PKCE quay về server (device code của Google không cho scope đọc toàn Drive). Refresh
token chỉ nằm ở server, API không bao giờ trả về.

Tính năng tắt mặc định (AGENT_ONEDRIVE=1 để bật): API của RAG Studio không có đăng nhập,
nên một server deploy công khai không được giữ quyền vào OneDrive của ai.
"""

import base64
import hashlib
import os
import secrets
import threading
import time
import urllib.parse
from datetime import timedelta
from types import ModuleType

from schemas import (
    AgentOwnerScopeEnum,
    AgentDriveAccountEnum,
    AgentDriveCheckModel,
    AgentDriveCheckRequestModel,
    AgentDriveCreateModel,
    AgentDriveModel,
    AgentDriveProviderEnum,
    AgentDriveSignInModel,
    AgentDriveSignInStatusModel,
    AgentDriveUpdateModel,
    AgentDriveItemDto,
)
from service import auth as agent_auth
from service import db as agent_db
from service import gdrive as agent_gdrive
from service import onedrive as agent_onedrive

FIELDS = ("name", "description", "provider", "account", "client_id", "tenant_id", "links")
_LOGIN_FIELDS = ("account", "client_id", "tenant_id")
_PROVIDERS: dict[str, tuple[str, ModuleType]] = {
    "onedrive": ("OneDrive", agent_onedrive),
    "google": ("Google Drive", agent_gdrive),
}
GOOGLE_REDIRECT_URI = "http://localhost:8100/api/drives/oauth/google/callback"
GOOGLE_SIGN_IN_S = 600

_lock = threading.Lock()
_access_tokens: dict[str, tuple[str, float]] = {}  # drive id → (access token, hết hạn)


def enabled() -> bool:
    """Server đã bật Drive hay chưa."""
    return os.getenv("AGENT_ONEDRIVE", "").strip().lower() in ("1", "true", "yes", "on")


def require_enabled() -> None:
    """
    Raises:
        PermissionError: tính năng đang tắt trên server này
    """
    if not enabled():
        raise PermissionError(
            "Drives are disabled on this server — set AGENT_ONEDRIVE=1 in "
            "agent-lab-server/.env and restart (only on a server that is not public)"
        )


def _get_record(drive_id: str) -> dict:
    require_enabled()
    db = agent_db.get_db()
    return agent_db.find_or_404(db.drives, agent_db.oid(drive_id, "Drive"), "Drive")


def _provider(record: dict) -> tuple[str, ModuleType]:
    """(tên hiển thị, client) của drive; record cũ không có field `provider` là OneDrive."""
    return _PROVIDERS[record.get("provider", AgentDriveProviderEnum.onedrive.value)]


def find_links(text: str) -> list[str]:
    """Link của mọi dịch vụ drive trong một đoạn chữ."""
    return [link for _, client in _PROVIDERS.values() for link in client.find_links(text)]


def _google_client() -> dict:
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_CLIENT_SECRET", "").strip()
    if not client_id or not client_secret:
        raise ValueError(
            "Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in agent-lab-server/.env and restart"
        )
    return {"client_id": client_id, "client_secret": client_secret}


def _google_redirect_uri() -> str:
    return os.getenv("GOOGLE_REDIRECT_URI", "").strip() or GOOGLE_REDIRECT_URI


def _login_target(record: dict) -> tuple[str, str]:
    """(client_id, tenant) để gọi Microsoft."""
    client_id = record.get("client_id") or os.getenv("ONEDRIVE_CLIENT_ID", "").strip()
    if not client_id:
        raise ValueError("Enter the Application (client) ID, or set ONEDRIVE_CLIENT_ID in .env")
    if record["account"] == AgentDriveAccountEnum.personal.value:
        return client_id, "consumers"
    if not record.get("tenant_id"):
        raise ValueError("A work account needs the Directory (tenant) ID")
    return client_id, record["tenant_id"]


def _model(record: dict, n_agents: int) -> AgentDriveModel:
    return AgentDriveModel(
        id=str(record["_id"]),
        connected=bool(record.get("refresh_token")),
        owner=record.get("owner", ""),
        n_agents=n_agents,
        created_at=record["created_at"],
        updated_at=record["updated_at"],
        **agent_auth.owner_fields(record),
        **{field: record[field] for field in FIELDS if field in record},
    )


def _clean(data: dict, provider: tuple[str, ModuleType]) -> dict:
    """Cắt khoảng trắng và kiểm tra link đúng là link của dịch vụ drive."""
    for field in ("name", "description", "client_id", "tenant_id"):
        if field in data:
            data[field] = data[field].strip()
    for link in data.get("links", []):
        link["url"] = link["url"].strip()
        label, client = provider
        if client.find_links(link["url"]) != [link["url"]]:
            raise ValueError(f"Not a {label} link: {link['url'][:80]}")
    return data


def list_drives(scope: AgentOwnerScopeEnum) -> list[AgentDriveModel]:
    """Liệt kê drive (của tôi / tất cả), không kèm token."""
    require_enabled()
    db = agent_db.get_db()
    return [
        _model(r, db.agents.count_documents({"drive_ids": r["_id"]}))
        for r in db.drives.find(agent_auth.owner_query(scope)).sort("updated_at", -1)
    ]


def get_drive(drive_id: str) -> AgentDriveModel:
    record = _get_record(drive_id)
    return _model(record, agent_db.get_db().agents.count_documents({"drive_ids": record["_id"]}))


def create_drive(body: AgentDriveCreateModel) -> AgentDriveModel:
    """
    Raises:
        ValueError: link không phải của dịch vụ đã chọn
    """
    require_enabled()
    data = body.model_dump(mode="json")
    data = _clean(data, _provider(data))
    now = agent_db.now()
    record = {
        **data,
        "owner_id": agent_auth.current_user_id(),
        "created_at": now,
        "updated_at": now,
    }
    result = agent_db.get_db().drives.insert_one(record)
    return get_drive(str(result.inserted_id))


def update_drive(drive_id: str, body: AgentDriveUpdateModel) -> AgentDriveModel:
    """Đổi loại tài khoản / app thì xoá token cũ, phải đăng nhập lại."""
    record = _get_record(drive_id)
    agent_auth.require_owner(record, "drive")
    changes = _clean(body.model_dump(mode="json", exclude_none=True), _provider(record))
    update: dict = {"$set": {**changes, "updated_at": agent_db.now()}}
    if any(f in changes and changes[f] != record.get(f) for f in _LOGIN_FIELDS):
        update["$unset"] = {"refresh_token": "", "owner": "", "sign_in": ""}
        _access_tokens.pop(drive_id, None)
    agent_db.get_db().drives.update_one({"_id": record["_id"]}, update)
    return get_drive(drive_id)


def delete_drive(drive_id: str) -> None:
    """Xoá drive (kèm token) và gỡ nó khỏi mọi agent. File trên drive không bị đụng tới."""
    record = _get_record(drive_id)
    agent_auth.require_owner(record, "drive")
    db = agent_db.get_db()
    db.agents.update_many(
        {"drive_ids": record["_id"]}, {"$pull": {"drive_ids": record["_id"]}}
    )
    db.drives.delete_one({"_id": record["_id"]})
    _access_tokens.pop(drive_id, None)


def start_sign_in(drive_id: str) -> AgentDriveSignInModel:
    """Bắt đầu đăng nhập; bí mật của lượt này (device code / PKCE) giữ lại ở server."""
    record = _get_record(drive_id)
    agent_auth.require_owner(record, "drive")
    if _provider(record)[1] is agent_gdrive:
        state = secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(64)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        query = urllib.parse.urlencode(
            {
                "client_id": _google_client()["client_id"],
                "redirect_uri": _google_redirect_uri(),
                "response_type": "code",
                "scope": agent_gdrive.SCOPE,
                "access_type": "offline",  # cần refresh token
                "prompt": "consent select_account",
                "state": state,
                "code_challenge": challenge.decode().rstrip("="),
                "code_challenge_method": "S256",
            }
        )
        agent_db.get_db().drives.update_one(
            {"_id": record["_id"]},
            {
                "$set": {
                    "sign_in": {
                        "state": state,
                        "code_verifier": verifier,
                        "expires_at": time.time() + GOOGLE_SIGN_IN_S,
                    }
                }
            },
        )
        return AgentDriveSignInModel(
            verification_uri=f"{agent_gdrive.AUTH_URL}?{query}",
            expires_in=GOOGLE_SIGN_IN_S,
            interval=2,
        )
    client_id, tenant = _login_target(record)
    code = agent_onedrive.post_login(
        client_id, tenant, "devicecode", {"scope": agent_onedrive.SCOPE}
    )
    if "device_code" not in code:
        reason = str(code.get("error_description") or code.get("error", "")).split("\r\n")[0]
        raise ValueError(f"Sign-in failed: {reason}")
    expires_in = int(code.get("expires_in", 900))
    agent_db.get_db().drives.update_one(
        {"_id": record["_id"]},
        {
            "$set": {
                "sign_in": {
                    "device_code": code["device_code"],
                    "expires_at": agent_db.now() + timedelta(seconds=expires_in),
                }
            }
        },
    )
    return AgentDriveSignInModel(
        user_code=code["user_code"],
        verification_uri=code["verification_uri"],
        expires_in=expires_in,
        interval=int(code.get("interval", 5)),
    )


def poll_sign_in(drive_id: str) -> AgentDriveSignInStatusModel:
    """
    Hỏi Microsoft xem người dùng đã nhập mã chưa; xong thì lưu token.

    Raises:
        ValueError: chưa bắt đầu đăng nhập, bị từ chối hoặc mã hết hạn
    """
    record = _get_record(drive_id)
    agent_auth.require_owner(record, "drive")
    if _provider(record)[1] is agent_gdrive:
        # Google tự gọi lại server (`finish_google_sign_in`), ở đây chỉ xem đã xong chưa.
        sign_in = record.get("sign_in")
        if not sign_in and record.get("refresh_token"):
            return AgentDriveSignInStatusModel(pending=False, drive=get_drive(drive_id))
        if not sign_in:
            raise ValueError("Start the sign-in first")
        if sign_in.get("error"):
            raise ValueError(sign_in["error"])
        if time.time() > sign_in["expires_at"]:
            raise ValueError("Sign-in timed out, start again")
        return AgentDriveSignInStatusModel(pending=True, drive=get_drive(drive_id))
    if not record.get("sign_in"):
        raise ValueError("Start the sign-in first")
    client_id, tenant = _login_target(record)
    result = agent_onedrive.post_login(
        client_id,
        tenant,
        "token",
        {
            "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
            "device_code": record["sign_in"]["device_code"],
        },
    )
    if result.get("error") in ("authorization_pending", "slow_down"):
        return AgentDriveSignInStatusModel(pending=True, drive=get_drive(drive_id))
    if "refresh_token" not in result:
        reason = str(result.get("error_description") or result.get("error", "")).split("\r\n")[0]
        raise ValueError(f"Sign-in failed: {reason}")
    # Tên chủ tài khoản để người dùng biết drive đang trỏ vào đâu.
    me = agent_onedrive.get(result["access_token"], "/me/drive")
    owner = (me.get("owner", {}).get("user", {}) or {}).get("displayName", "")
    agent_db.get_db().drives.update_one(
        {"_id": record["_id"]},
        {
            "$set": {
                "refresh_token": result["refresh_token"],
                "owner": owner,
                "updated_at": agent_db.now(),
            },
            "$unset": {"sign_in": ""},
        },
    )
    _access_tokens.pop(drive_id, None)
    return AgentDriveSignInStatusModel(pending=False, drive=get_drive(drive_id))


def finish_google_sign_in(state: str, code: str, error: str) -> str:
    """
    Google chuyển trình duyệt về server: đổi `code` lấy token. Trả về tên drive.
    `state` ngẫu nhiên của lượt đăng nhập quyết định drive nào nhận token.

    Raises:
        ValueError: lượt đăng nhập không còn hiệu lực, bị từ chối hoặc đổi token thất bại
    """
    require_enabled()
    drives = agent_db.get_db().drives
    record = drives.find_one({"sign_in.state": state}) if state else None
    if not record or time.time() > record["sign_in"]["expires_at"]:
        raise ValueError("This sign-in is no longer valid, start again from the Drives page")
    try:
        if error or not code:
            raise ValueError(f"Google sign-in was not completed ({error[:100] or 'no code'})")
        result = agent_gdrive.post_token(
            {
                **_google_client(),
                "grant_type": "authorization_code",
                "code": code,
                "code_verifier": record["sign_in"]["code_verifier"],
                "redirect_uri": _google_redirect_uri(),
            }
        )
        if "refresh_token" not in result:
            reason = str(result.get("error_description") or result.get("error", "no refresh token"))
            raise ValueError(f"Sign-in failed: {reason}")
        # Màn hình đồng ý của Google cho phép bỏ tick từng quyền.
        if agent_gdrive.SCOPE not in str(result.get("scope", "")).split():
            raise ValueError("Drive access was not granted — sign in again and tick it")
        about = agent_gdrive.get(
            result["access_token"], "/about", {"fields": "user(displayName)"}
        )
    except ValueError as e:
        drives.update_one({"_id": record["_id"]}, {"$set": {"sign_in.error": str(e)}})
        raise
    drives.update_one(
        {"_id": record["_id"]},
        {
            "$set": {
                "refresh_token": result["refresh_token"],
                "owner": about.get("user", {}).get("displayName", ""),
                "updated_at": agent_db.now(),
            },
            "$unset": {"sign_in": ""},
        },
    )
    _access_tokens.pop(str(record["_id"]), None)
    return record["name"]


def read(drive_id: str, url: str, path: str = "") -> AgentDriveItemDto:
    """
    Đọc một link bằng tài khoản của drive.

    Raises:
        ValueError: link của dịch vụ khác, chưa đăng nhập, không có quyền, file không đọc được
    """
    record = _get_record(drive_id)
    label, client = _provider(record)
    if client.find_links(url) != [url]:
        raise ValueError(f"Not a {label} link — drive “{record['name']}” only opens {label} links")
    with _lock:
        token, expires_at = _access_tokens.get(drive_id, ("", 0.0))
        if time.time() >= expires_at:
            if not record.get("refresh_token"):
                raise ValueError(f"Drive “{record['name']}” is not signed in — sign in on the Drives page")
            form = {"grant_type": "refresh_token", "refresh_token": record["refresh_token"]}
            if client is agent_gdrive:
                result = agent_gdrive.post_token({**_google_client(), **form})
            else:
                client_id, tenant = _login_target(record)
                result = agent_onedrive.post_login(
                    client_id, tenant, "token", {**form, "scope": agent_onedrive.SCOPE}
                )
            if "access_token" not in result:
                reason = str(result.get("error_description") or result.get("error", "")).split("\r\n")[0]
                raise ValueError(f"{label} sign-in expired, sign in again: {reason}")
            # Refresh token có thể được xoay vòng — lưu bản mới để không phải đăng nhập lại.
            if result.get("refresh_token"):
                agent_db.get_db().drives.update_one(
                    {"_id": record["_id"]},
                    {"$set": {"refresh_token": result["refresh_token"]}},
                )
            token = result["access_token"]
            _access_tokens[drive_id] = (
                token,
                time.time() + int(result.get("expires_in", 3600)) - 60,
            )
    return client.read(token, url, path)


def check_link(drive_id: str, body: AgentDriveCheckRequestModel) -> AgentDriveCheckModel:
    """Mở thử một link để biết tài khoản đọc được không, không cần gọi LLM."""
    agent_auth.require_owner(_get_record(drive_id), "drive")
    item = read(drive_id, body.url.strip())
    return AgentDriveCheckModel(
        name=item.name,
        is_folder=item.text is None,
        n_items=len(item.children) if item.text is None else None,
        n_characters=None if item.text is None else len(item.text),
    )
