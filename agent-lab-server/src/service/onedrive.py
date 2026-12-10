"""Client Microsoft Graph tối thiểu cho Drive: đăng nhập OAuth2 và đọc file / thư mục (chỉ GET).

Không biết gì về database; `service/drives.py` giữ cấu hình và token.
Không log và không đưa token vào thông báo lỗi.
"""

import base64
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from schemas import AgentDriveItemDto
from service.ingestion import extract as agent_extract

GRAPH_URL = "https://graph.microsoft.com/v1.0"
# API /shares đòi tối thiểu Files.ReadWrite, kể cả khi chỉ đọc. Code ở đây chỉ gọi GET.
SCOPE = "https://graph.microsoft.com/Files.ReadWrite offline_access"
MAX_FILE_MB = 20
MAX_CHILDREN = 200
TIMEOUT_S = 30
_LINK_PATTERN = re.compile(
    r"https://(?:[a-z0-9-]+\.sharepoint\.com|1drv\.ms|onedrive\.live\.com)/[^\s<>\"'`\]\)]+",
    re.IGNORECASE,
)


def find_links(text: str) -> list[str]:
    """Các link OneDrive / SharePoint trong một đoạn chữ, giữ thứ tự, bỏ trùng."""
    links = (m.group(0).rstrip(".,;:!") for m in _LINK_PATTERN.finditer(text))
    return list(dict.fromkeys(links))


def post_login(client_id: str, tenant: str, endpoint: str, form: dict) -> dict:
    """
    Gọi endpoint OAuth2 của tenant (`token` / `devicecode`). Lỗi OAuth được trả về
    trong dict (`error`, `error_description`) để nơi gọi xử lý `authorization_pending`.

    Raises:
        ValueError: không kết nối được
    """
    request = urllib.request.Request(
        f"https://login.microsoftonline.com/{urllib.parse.quote(tenant)}/oauth2/v2.0/{endpoint}",
        data=urllib.parse.urlencode({"client_id": client_id, **form}).encode(),
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        try:
            return json.load(e)
        except ValueError:
            raise ValueError(f"Microsoft sign-in failed (HTTP {e.code})")
    except urllib.error.URLError as e:
        raise ValueError(f"Cannot connect to Microsoft sign-in: {e.reason}")


def get(token: str, path: str) -> dict:
    """
    GET một đường dẫn Graph (hoặc URL `@odata.nextLink` đầy đủ).

    Raises:
        ValueError: không có quyền, không tìm thấy, không kết nối được
    """
    request = urllib.request.Request(
        path if path.startswith("https://") else GRAPH_URL + path,
        headers={
            "Authorization": f"Bearer {token}",
            # Link chia sẻ chưa mở lần nào: cấp quyền cho tài khoản như khi bấm vào link.
            "Prefer": "redeemSharingLinkIfNecessary",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=TIMEOUT_S) as response:
            return json.load(response)
    except urllib.error.HTTPError as e:
        try:
            code = json.load(e)["error"]["code"]
        except (ValueError, KeyError, TypeError):
            code = ""
        reason = f"HTTP {e.code} {code}".strip()
        if e.code in (401, 403):
            raise ValueError(f"The signed-in account has no permission to open this ({reason})")
        if e.code == 404:
            raise ValueError(f"Not found — check the link and the path ({reason})")
        raise ValueError(f"OneDrive request failed ({reason})")
    except urllib.error.URLError as e:
        raise ValueError(f"Cannot connect to Microsoft Graph: {e.reason}")


def read(token: str, link: str, path: str = "") -> AgentDriveItemDto:
    """
    Mở link (file hoặc thư mục); `path` đi tiếp vào trong thư mục được chia sẻ.
    Thư mục trả về danh sách con; file trả về toàn bộ chữ tách được.

    Raises:
        ValueError: không có quyền, file quá lớn hoặc không đọc được
    """
    share = "u!" + base64.urlsafe_b64encode(link.encode()).decode().rstrip("=")
    item = get(token, f"/shares/{share}/driveItem")
    parts = [p for p in path.replace("\\", "/").split("/") if p]
    if parts:
        if any(p in (".", "..") for p in parts):
            raise ValueError("path must stay inside the shared folder")
        if "folder" not in item:
            raise ValueError("This link is a file — leave path empty")
        drive = urllib.parse.quote(item["parentReference"]["driveId"], safe="!")
        folder_id = urllib.parse.quote(item["id"], safe="!")
        item = get(token, f"/drives/{drive}/items/{folder_id}:/{urllib.parse.quote('/'.join(parts))}")

    name = item["name"]
    if "folder" in item:
        drive = urllib.parse.quote(item["parentReference"]["driveId"], safe="!")
        url = f"/drives/{drive}/items/{urllib.parse.quote(item['id'], safe='!')}/children"
        children: list[dict] = []
        while url and len(children) < MAX_CHILDREN:
            page = get(token, url)
            children += page["value"]
            url = page.get("@odata.nextLink")
        return AgentDriveItemDto(
            name=name,
            text=None,
            children=[
                {
                    "name": c["name"],
                    "type": "folder" if "folder" in c else "file",
                    "size": c.get("size", 0),
                }
                for c in children[:MAX_CHILDREN]
            ],
            truncated=bool(url) or len(children) > MAX_CHILDREN,
        )

    if item.get("size", 0) > MAX_FILE_MB * 1024 * 1024:
        raise ValueError(f"{name} is larger than {MAX_FILE_MB} MB")
    if Path(name).suffix.lower() not in agent_extract.SUPPORTED_EXTS:
        raise ValueError(f"Cannot read {name} — supported: pdf, docx, xlsx, txt, md")
    download_url = item.get("@microsoft.graph.downloadUrl")
    if not download_url:
        raise ValueError(f"{name} cannot be downloaded (download may be blocked by the owner)")
    # URL tải đã được ký sẵn — không gửi kèm token.
    try:
        with urllib.request.urlopen(download_url, timeout=TIMEOUT_S) as response:
            raw = response.read(MAX_FILE_MB * 1024 * 1024 + 1)
    except urllib.error.URLError as e:
        raise ValueError(f"Download failed: {e.reason}")
    return AgentDriveItemDto(
        name=name, text=agent_extract.extract_text(name, raw), children=[], truncated=False
    )
