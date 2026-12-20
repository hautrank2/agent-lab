"""Tài liệu lấy từ URL: thêm vào kho, rồi bấm Sync để tải lại khi nguồn đổi.

Tài liệu URL đi qua đúng pipeline của file upload (tách chữ → chunk → embedding);
khác biệt chỉ ở chỗ nội dung được server tải về thay vì người dùng gửi lên.
Sync giữ nguyên document id: nội dung đổi thì ghi đè file gốc và xử lý lại,
nội dung không đổi (cùng sha256) thì bỏ qua, không tốn lượt gọi embedding.

An toàn khi server tự đi tải URL (SSRF): mặc định chỉ nhận `https` tới địa chỉ công khai,
kiểm tra lại sau mỗi lần chuyển hướng. Máy dev cần tải từ `http://localhost` thì đặt
`AGENT_URL_DOCS_ALLOW_PRIVATE=1`.

Webhook sync: chủ kho tạo một secret cho kho (`create_sync_hook`); website nguồn gọi
`POST /api/public/kb-sync/<secret>` sau mỗi lần deploy để sync mọi tài liệu URL của kho
(`run_sync_hook`). Server chỉ lưu SHA-256 của secret.
"""

import hashlib
import ipaddress
import os
import secrets
import socket
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from pymongo.errors import DuplicateKeyError

from schemas import (
    AgentDocumentFileDto,
    AgentDocumentModel,
    AgentDocumentStatusEnum,
    AgentSyncHookItemModel,
    AgentSyncHookModel,
    AgentSyncHookResultModel,
    AgentUrlDocumentCreateModel,
    AgentUrlSyncResultModel,
)
from service import auth as agent_auth
from service import db as agent_db
from service import kb as agent_kb
from service import rate_limit as agent_rate_limit
from service import storage as agent_storage
from service.ingestion import extract as agent_extract
from service.ingestion import html as agent_html

FETCH_TIMEOUT_S = 20
SYNC_HOOK_PREFIX = "kbs_"
# Webhook gọi sau deploy — vài lần mỗi phút là quá đủ; chặn dò secret và gọi dồn dập.
SYNC_HOOK_RATE_PER_MIN = 10
USER_AGENT = "agent-lab-url-sync/1.0"

HTML_CONTENT_TYPES = {"text/html", "application/xhtml+xml"}

# Server trả Content-Type mà URL không có đuôi file → đoán đuôi để chọn cách tách chữ.
EXT_BY_CONTENT_TYPE = {
    "text/markdown": ".md",
    "text/x-markdown": ".md",
    "text/plain": ".txt",
    "application/pdf": ".pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
}


def allow_private() -> bool:
    """Cho phép http và địa chỉ nội bộ (localhost, LAN) — chỉ bật trên máy dev."""
    return os.getenv("AGENT_URL_DOCS_ALLOW_PRIVATE", "").strip() == "1"


def check_url(url: str) -> None:
    """
    Chặn URL server không được tải: sai scheme, hoặc host trỏ vào địa chỉ nội bộ.

    Raises:
        ValueError: URL không hợp lệ / không được phép
    """
    parsed = urllib.parse.urlsplit(url)
    private_ok = allow_private()
    allowed_schemes = ("https", "http") if private_ok else ("https",)
    if parsed.scheme not in allowed_schemes or not parsed.hostname:
        raise ValueError("Only https:// URLs are allowed")
    if private_ok:
        return
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or 443)
    except socket.gaierror as e:
        raise ValueError(f"Cannot resolve host {parsed.hostname}") from e
    for info in infos:
        if not ipaddress.ip_address(info[4][0]).is_global:
            raise ValueError("URL points to a private network address")


class _CheckedRedirectHandler(urllib.request.HTTPRedirectHandler):
    """Kiểm tra lại đích của mỗi lần chuyển hướng (tránh redirect vào mạng nội bộ)."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch(url: str, filename: str = "") -> AgentDocumentFileDto:
    """
    Tải nội dung URL (tối đa giới hạn upload) và chọn tên file / đuôi để tách chữ.

    Raises:
        ValueError: URL bị chặn, tải lỗi, rỗng, quá lớn hoặc định dạng không hỗ trợ
    """
    check_url(url)
    opener = urllib.request.build_opener(_CheckedRedirectHandler)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(request, timeout=FETCH_TIMEOUT_S) as response:
            raw = response.read(agent_kb.MAX_FILE_BYTES + 1)
            content_type = response.headers.get_content_type()
    except urllib.error.HTTPError as e:
        raise ValueError(f"URL returned HTTP {e.code}") from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        reason = getattr(e, "reason", e)
        raise ValueError(f"Cannot fetch URL: {reason}") from e
    if not raw:
        raise ValueError("URL returned an empty body")
    if len(raw) > agent_kb.MAX_FILE_BYTES:
        raise ValueError(f"URL content is larger than {agent_kb.MAX_FILE_MB}MB")

    if content_type in HTML_CONTENT_TYPES:
        extracted = agent_html.extract_html_to_markdown(raw, url)
        custom = filename.strip()
        if custom:
            name = custom if custom.lower().endswith(".md") else f"{Path(custom).stem or 'webpage'}.md"
        else:
            name = agent_html.slug_filename(url, extracted.title)
        return AgentDocumentFileDto(
            filename=name,
            content_type="text/markdown",
            raw=extracted.markdown.encode("utf-8"),
        )

    # Tên file: người dùng đặt → đoạn cuối của path → host; thêm đuôi theo Content-Type nếu thiếu.
    path_name = Path(urllib.parse.unquote(urllib.parse.urlsplit(url).path)).name
    name = filename.strip() or path_name or urllib.parse.urlsplit(url).hostname or "document"
    if Path(name).suffix.lower() not in agent_extract.SUPPORTED_EXTS:
        guessed = EXT_BY_CONTENT_TYPE.get(content_type)
        if guessed is None:
            raise ValueError(
                f"Unsupported content type {content_type} — link a web page or a pdf, docx, xlsx, txt, md file"
            )
        name = f"{Path(name).stem or 'document'}{guessed}"
    return AgentDocumentFileDto(filename=name, content_type=content_type, raw=raw)


def add_url_document(kb_id: str, body: AgentUrlDocumentCreateModel) -> AgentDocumentModel:
    """
    Tải URL và thêm thành tài liệu của kho (xử lý nền như upload).

    Raises:
        ValueError: không tải được / định dạng lạ / kho đã có nội dung này
        PermissionError: không phải chủ kho
    """
    kb = agent_kb.get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    url = body.url.strip()
    file = fetch(url, body.filename)
    try:
        record = agent_kb.insert_document(
            kb,
            file.filename,
            file.raw,
            source="url",
            source_url=url,
            last_synced_at=agent_db.now(),
            last_sync_error=None,
        )
    except DuplicateKeyError as e:
        raise ValueError("This content is already in the knowledge base") from e
    return agent_kb.document_model(record)


def sync_document(doc_id: str) -> AgentUrlSyncResultModel:
    """
    Tải lại URL của tài liệu. Nội dung đổi → ghi đè file gốc và xử lý lại (giữ id);
    không đổi → chỉ cập nhật thời điểm sync. Tải lỗi → ghi `last_sync_error`, giữ chunk cũ.

    Raises:
        ValueError: không phải tài liệu URL, đang xử lý, tải lỗi, trùng tài liệu khác
        PermissionError: không phải chủ kho
    """
    db = agent_db.get_db()
    doc = agent_kb.get_document_record(doc_id)
    agent_auth.require_owner(agent_kb.get_kb_record(str(doc["kb_id"])), "knowledge base")
    if doc.get("source") != "url" or not doc.get("source_url"):
        raise ValueError("Only documents added from a URL can be synced")
    if doc["status"] in (
        AgentDocumentStatusEnum.queued.value,
        AgentDocumentStatusEnum.processing.value,
    ):
        raise ValueError("Document is already being processed")

    try:
        file = fetch(doc["source_url"], doc["filename"])
    except ValueError as e:
        # Ghi lỗi để console hiển thị; chunk cũ vẫn dùng được cho tới lần sync thành công.
        db.documents.update_one(
            {"_id": doc["_id"]},
            {"$set": {"last_synced_at": agent_db.now(), "last_sync_error": str(e)}},
        )
        raise

    content_hash = hashlib.sha256(file.raw).hexdigest()
    if content_hash == doc["content_hash"]:
        db.documents.update_one(
            {"_id": doc["_id"]},
            {"$set": {"last_synced_at": agent_db.now(), "last_sync_error": None}},
        )
        return AgentUrlSyncResultModel(
            document=agent_kb.get_document(doc_id), changed=False
        )

    # Nội dung mới: ghi đè file gốc cùng khoá, cập nhật hash rồi xử lý lại như reindex.
    if db.documents.find_one(
        {"kb_id": doc["kb_id"], "content_hash": content_hash, "_id": {"$ne": doc["_id"]}},
        {"_id": 1},
    ):
        raise ValueError("Another document in this knowledge base already has this content")
    key = doc.get("storage_key") or agent_storage.make_key(doc["kb_id"], doc["_id"], doc["ext"])
    agent_storage.save(key, file.raw)
    db.documents.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "storage_key": key,
                "content_hash": content_hash,
                "size": len(file.raw),
                "last_synced_at": agent_db.now(),
                "last_sync_error": None,
            }
        },
    )
    return AgentUrlSyncResultModel(document=agent_kb.reindex_document(doc_id), changed=True)


# ======================= Webhook sync =======================


def create_sync_hook(kb_id: str) -> AgentSyncHookModel:
    """
    Tạo (hoặc thay) secret webhook của kho; secret chỉ trả một lần, secret cũ hết hiệu lực.

    Raises:
        PermissionError: không phải chủ kho
    """
    kb = agent_kb.get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    secret = SYNC_HOOK_PREFIX + secrets.token_urlsafe(32)
    agent_db.get_db().knowledge_bases.update_one(
        {"_id": kb["_id"]},
        {"$set": {"sync_hook_hash": hashlib.sha256(secret.encode()).hexdigest()}},
    )
    return AgentSyncHookModel(
        kb_id=kb_id, path=f"/api/public/kb-sync/{secret}", secret=secret
    )


def delete_sync_hook(kb_id: str) -> None:
    """Tắt webhook của kho (secret đang dùng hết hiệu lực)."""
    kb = agent_kb.get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    agent_db.get_db().knowledge_bases.update_one(
        {"_id": kb["_id"]}, {"$unset": {"sync_hook_hash": ""}}
    )


def run_sync_hook(secret: str, ip: str) -> AgentSyncHookResultModel:
    """
    Route public: sync mọi tài liệu URL của kho có secret này. Lỗi từng tài liệu
    (tải lỗi, đang xử lý…) ghi vào kết quả, không dừng các tài liệu còn lại.

    Raises:
        RateLimitError: gọi quá nhiều lần trong một phút
        NotFoundError: secret sai / webhook đã tắt
    """
    agent_rate_limit.hit(f"kb-sync:{ip}", SYNC_HOOK_RATE_PER_MIN)
    db = agent_db.get_db()
    kb = db.knowledge_bases.find_one(
        {"sync_hook_hash": hashlib.sha256(secret.encode()).hexdigest()}
    )
    if kb is None or not kb.get("owner_id"):
        raise agent_db.NotFoundError("Sync hook not found")
    # `sync_document` kiểm tra chủ kho theo user hiện tại → gắn chủ kho cho request này.
    agent_auth.bind_user(str(kb["owner_id"]))
    items: list[AgentSyncHookItemModel] = []
    docs = db.documents.find(
        {"kb_id": kb["_id"], "source": "url"}, {"filename": 1}
    ).sort("created_at", 1)
    for doc in docs:
        item = AgentSyncHookItemModel(document_id=str(doc["_id"]), filename=doc["filename"])
        try:
            item.changed = sync_document(str(doc["_id"])).changed
        except ValueError as e:
            item.error = str(e)
        items.append(item)
    return AgentSyncHookResultModel(
        kb_id=str(kb["_id"]),
        n_documents=len(items),
        n_changed=sum(i.changed for i in items),
        n_errors=sum(i.error is not None for i in items),
        items=items,
    )
