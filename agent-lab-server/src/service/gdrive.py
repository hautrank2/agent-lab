"""Client Google Drive API tối thiểu cho Drive: đổi token OAuth2 và đọc file / thư mục (chỉ GET).

Không biết gì về database; `service/drives.py` giữ cấu hình và token.
Không log và không đưa token vào thông báo lỗi.
"""

import hashlib
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from schemas import AgentDriveItemDto
from service.ingestion import extract as agent_extract

API_URL = "https://www.googleapis.com/drive/v3"
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
SCOPE = "https://www.googleapis.com/auth/drive.readonly"
MAX_FILE_MB = 20
MAX_CHILDREN = 200
TIMEOUT_S = 30
_FOLDER = "application/vnd.google-apps.folder"
_SHORTCUT = "application/vnd.google-apps.shortcut"
_FIELDS = "id,name,mimeType,size,shortcutDetails,md5Checksum"
# File gốc của Google không tải thẳng được, phải export sang định dạng bộ đọc file hiểu.
_EXPORTS = {
    "application/vnd.google-apps.document": (
        ".docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ),
    "application/vnd.google-apps.spreadsheet": (
        ".xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ),
    "application/vnd.google-apps.presentation": (".txt", "text/plain"),
}
_LINK_PATTERN = re.compile(
    r"https://(?:docs|drive)\.google\.com/[^\s<>\"'`\]\)]+", re.IGNORECASE
)
_ID_PATTERN = re.compile(r"/(?:d|folders)/([A-Za-z0-9_-]+)|[?&]id=([A-Za-z0-9_-]+)")


def find_links(text: str) -> list[str]:
    """Các link file / thư mục Google Drive trong một đoạn chữ, giữ thứ tự, bỏ trùng."""
    links = (m.group(0).rstrip(".,;:!") for m in _LINK_PATTERN.finditer(text))
    return list(dict.fromkeys(link for link in links if _ID_PATTERN.search(link)))


def post_token(form: dict) -> dict:
    """
    Gọi endpoint token của Google. Lỗi OAuth được trả về trong dict
    (`error`, `error_description`) để nơi gọi xử lý.

    Raises:
        ValueError: không kết nối được
    """
    request = urllib.request.Request(TOKEN_URL, data=urllib.parse.urlencode(form).encode())
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        try:
            return json.load(e)
        except ValueError:
            raise ValueError(f"Google sign-in failed (HTTP {e.code})")
    except urllib.error.URLError as e:
        raise ValueError(f"Cannot connect to Google sign-in: {e.reason}")


def _open(token: str, path: str, params: dict, resource_keys: str = "") -> bytes:
    """GET một đường dẫn Drive API; trả bytes, tối đa MAX_FILE_MB + 1 byte."""
    # File có thể vừa được sửa; metadata và nội dung phải được xác thực lại,
    # kể cả khi cùng URL và access token được dùng ở nhiều lượt hỏi.
    headers = {"Authorization": f"Bearer {token}", "Cache-Control": "no-cache", "Pragma": "no-cache"}
    if resource_keys:
        headers["X-Goog-Drive-Resource-Keys"] = resource_keys
    request = urllib.request.Request(
        f"{API_URL}{path}?{urllib.parse.urlencode(params)}", headers=headers
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return response.read(MAX_FILE_MB * 1024 * 1024 + 1)
    except urllib.error.HTTPError as e:
        try:
            code = json.load(e)["error"]["errors"][0]["reason"]
        except (ValueError, KeyError, IndexError, TypeError):
            code = ""
        reason = f"HTTP {e.code} {code}".strip()
        if code == "accessNotConfigured":
            raise ValueError(f"Enable the Google Drive API in your Google Cloud project ({reason})")
        if code == "exportSizeLimitExceeded":
            raise ValueError(f"This Google file is too large to export (limit 10 MB) ({reason})")
        if e.code in (401, 403):
            raise ValueError(f"The signed-in account has no permission to open this ({reason})")
        if e.code == 404:
            raise ValueError(
                f"Not found, or the signed-in account has no access — check the link ({reason})"
            )
        raise ValueError(f"Google Drive request failed ({reason})")
    except urllib.error.URLError as e:
        raise ValueError(f"Cannot connect to Google Drive: {e.reason}")


def get(token: str, path: str, params: dict, resource_keys: str = "") -> dict:
    """
    GET trả JSON.

    Raises:
        ValueError: không có quyền, không tìm thấy, không kết nối được
    """
    return json.loads(_open(token, path, params, resource_keys))


def _children(token: str, folder_id: str, resource_keys: str, name: str = "") -> tuple[list[dict], bool]:
    """(mục con, còn nữa hay không); có `name` thì chỉ tìm mục đúng tên đó."""
    query = f"'{folder_id}' in parents and trashed = false"
    if name:
        escaped = name.replace("\\", "\\\\").replace("'", "\\'")
        query += f" and name = '{escaped}'"
    page = get(
        token,
        "/files",
        {
            "q": query,
            "fields": f"nextPageToken,files({_FIELDS})",
            "pageSize": MAX_CHILDREN,
            "orderBy": "folder,name",
            "supportsAllDrives": "true",
            "includeItemsFromAllDrives": "true",
        },
        resource_keys,
    )
    return page["files"], bool(page.get("nextPageToken"))


def _resolve(token: str, item: dict, resource_keys: str) -> dict:
    """Lối tắt → file / thư mục thật."""
    if item["mimeType"] != _SHORTCUT:
        return item
    target = urllib.parse.quote(item["shortcutDetails"]["targetId"], safe="")
    return get(
        token, f"/files/{target}", {"fields": _FIELDS, "supportsAllDrives": "true"}, resource_keys
    )


def read(token: str, link: str, path: str = "") -> AgentDriveItemDto:
    """
    Mở link (file hoặc thư mục); `path` đi tiếp vào trong thư mục được chia sẻ.
    Thư mục trả về danh sách con; file trả về toàn bộ chữ tách được.

    Raises:
        ValueError: không có quyền, file quá lớn hoặc không đọc được
    """
    match = _ID_PATTERN.search(link)
    if not match:
        raise ValueError("Not a Google Drive file or folder link")
    file_id = match.group(1) or match.group(2)
    # Link chia sẻ cũ có resourcekey, thiếu nó thì API báo 404.
    key = urllib.parse.parse_qs(urllib.parse.urlsplit(link).query).get("resourcekey", [""])[0]
    resource_keys = f"{file_id}/{key}" if re.fullmatch(r"[A-Za-z0-9_-]+", key) else ""
    item = _resolve(
        token,
        get(token, f"/files/{file_id}", {"fields": _FIELDS, "supportsAllDrives": "true"}, resource_keys),
        resource_keys,
    )
    for part in (p for p in path.replace("\\", "/").split("/") if p):
        if item["mimeType"] != _FOLDER:
            raise ValueError("This link is a file — leave path empty")
        found, _ = _children(token, item["id"], resource_keys, part)
        if not found:
            raise ValueError(f"No item named {part} in {item['name']}")
        item = _resolve(token, found[0], resource_keys)

    name = item["name"]
    if item["mimeType"] == _FOLDER:
        children, more = _children(token, item["id"], resource_keys)
        return AgentDriveItemDto(
            name=name,
            text=None,
            children=[
                {
                    "name": c["name"],
                    "type": "folder" if c["mimeType"] == _FOLDER else "file",
                    "size": int(c.get("size", 0)),
                }
                for c in children
            ],
            truncated=more,
        )

    if int(item.get("size", 0)) > MAX_FILE_MB * 1024 * 1024:
        raise ValueError(f"{name} is larger than {MAX_FILE_MB} MB")
    item_path = f"/files/{urllib.parse.quote(item['id'], safe='')}"
    if item["mimeType"] in _EXPORTS:
        ext, mime_type = _EXPORTS[item["mimeType"]]
        filename = name + ext
        raw = _open(token, f"{item_path}/export", {"mimeType": mime_type}, resource_keys)
    else:
        filename = name
        if Path(name).suffix.lower() not in agent_extract.SUPPORTED_EXTS:
            raise ValueError(
                f"Cannot read {name} — supported: Google Docs / Sheets / Slides, pdf, docx, xlsx, txt, md"
            )
        raw = _open(token, item_path, {"alt": "media", "supportsAllDrives": "true"}, resource_keys)
        # Google cung cấp checksum cho file upload (DOCX/PDF…), không có cho
        # Google Docs export. Không đưa bản tải lệch metadata cho model.
        checksum = item.get("md5Checksum")
        if checksum and hashlib.md5(raw).hexdigest() != checksum:
            raise ValueError(
                "Google Drive returned file content that does not match its metadata. "
                "The file may be updating; try reading it again."
            )
    if len(raw) > MAX_FILE_MB * 1024 * 1024:
        raise ValueError(f"{name} is larger than {MAX_FILE_MB} MB")
    return AgentDriveItemDto(
        name=name, text=agent_extract.extract_text(filename, raw), children=[], truncated=False
    )
