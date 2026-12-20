"""Khám phá (discover) các subpath của một website và nạp hàng loạt vào knowledge base.

Luồng 2 bước giúp tránh nạp rác vào KB:
1. `discover_urls`: đọc `sitemap.xml` (nếu có) kết hợp BFS thẻ `<a href>` cùng origin và
   khớp prefix subpath, giới hạn theo `max_pages` / `max_depth`, đánh dấu URL đã có trong KB.
2. `add_url_batch`: nạp danh sách URL người dùng đã chọn — mỗi URL thành một tài liệu độc lập
   (`source="url"`) để theo dõi trạng thái, trích dẫn nguồn và Sync từng trang.
"""

from collections import deque
from html.parser import HTMLParser
from pathlib import Path
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET

from schemas import (
    AgentDocumentModel,
    AgentUploadResultModel,
    AgentUploadSkipModel,
    AgentUrlBatchCreateModel,
    AgentUrlDiscoverItemModel,
    AgentUrlDiscoverRequestModel,
    AgentUrlDiscoverResultModel,
    AgentUrlDocumentCreateModel,
)
from service import auth as agent_auth
from service import db as agent_db
from service import kb as agent_kb
from service import url_documents as agent_url_documents

DISCOVER_TIMEOUT_S = 10
SITEMAP_TIMEOUT_S = 5
DISCOVER_MAX_BYTES = 2 * 1024 * 1024
DISCOVER_DELAY_S = 0.15

TRACKING_QUERY_PREFIXES = ("utm_",)
TRACKING_QUERY_KEYS = {"fbclid", "gclid", "mc_cid", "mc_eid", "ref"}
IGNORED_ASSET_EXTS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg", ".ico", ".bmp",
    ".css", ".js", ".mjs", ".map", ".woff", ".woff2", ".ttf", ".eot", ".otf",
    ".mp4", ".mp3", ".wav", ".webm", ".avi", ".mov",
    ".zip", ".tar", ".gz", ".rar", ".7z",
    ".xml", ".json", ".rss", ".atom",
}


class _HtmlLinkParser(HTMLParser):
    """Thu thập tiêu đề `<title>` và mọi liên kết `<a href>` từ một trang HTML."""

    def __init__(self) -> None:
        super().__init__()
        self.links: list[str] = []
        self._in_title = False
        self._title_parts: list[str] = []

    @property
    def title(self) -> str | None:
        text = " ".join("".join(self._title_parts).split()).strip()
        return text or None

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        lower = tag.lower()
        if lower == "title":
            self._in_title = True
        elif lower == "a":
            for key, value in attrs:
                if key.lower() == "href" and value:
                    self.links.append(value.strip())

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title":
            self._in_title = False

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self._title_parts.append(data)


def normalize_url(url: str) -> str:
    """Chuẩn hóa URL: bỏ fragment, bỏ tham số tracking, gom dấu `/` cuối."""
    parsed = urllib.parse.urlsplit(url.strip())
    scheme = parsed.scheme.lower()
    netloc = parsed.netloc.lower()
    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path.rstrip("/")
    query_pairs = [
        (k, v)
        for k, v in urllib.parse.parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in TRACKING_QUERY_KEYS
        and not any(k.lower().startswith(p) for p in TRACKING_QUERY_PREFIXES)
    ]
    query = urllib.parse.urlencode(query_pairs, doseq=True)
    return urllib.parse.urlunsplit((scheme, netloc, path, query, ""))


def is_same_prefix(candidate: str, base_url: str) -> bool:
    """Kiểm tra `candidate` cùng origin, nằm dưới subpath của `base_url` và không phải asset tĩnh."""
    cand = urllib.parse.urlsplit(candidate)
    base = urllib.parse.urlsplit(base_url)
    if cand.scheme != base.scheme or cand.netloc != base.netloc:
        return False
    ext = Path(urllib.parse.unquote(cand.path)).suffix.lower()
    if ext in IGNORED_ASSET_EXTS:
        return False
    base_path = base.path or "/"
    cand_path = cand.path or "/"
    if base_path == "/":
        return True
    return cand_path == base_path or cand_path.startswith(f"{base_path}/")


def discover_urls(
    kb_id: str, body: AgentUrlDiscoverRequestModel
) -> AgentUrlDiscoverResultModel:
    """
    Quét các subpath dưới URL gốc (ưu tiên sitemap.xml + BFS link HTML) để người dùng chọn.

    Raises:
        ValueError: URL không hợp lệ hoặc bị chặn SSRF
        PermissionError: không phải chủ kho
    """
    kb = agent_kb.get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")

    base_url = normalize_url(body.url)
    agent_url_documents.check_url(base_url)

    db = agent_db.get_db()
    existing_urls = {
        normalize_url(doc["source_url"])
        for doc in db.documents.find(
            {"kb_id": kb["_id"], "source": "url", "source_url": {"$ne": None}},
            {"source_url": 1},
        )
        if doc.get("source_url")
    }

    opener = urllib.request.build_opener(agent_url_documents._CheckedRedirectHandler)
    found: dict[str, str | None] = {base_url: None}
    truncated = False

    # Bước 1: thử đọc /sitemap.xml cùng origin (nhanh, chính xác cho docs / blog).
    parsed_base = urllib.parse.urlsplit(base_url)
    sitemap_url = f"{parsed_base.scheme}://{parsed_base.netloc}/sitemap.xml"
    try:
        agent_url_documents.check_url(sitemap_url)
        req = urllib.request.Request(
            sitemap_url, headers={"User-Agent": agent_url_documents.USER_AGENT}
        )
        with opener.open(req, timeout=SITEMAP_TIMEOUT_S) as resp:
            xml_bytes = resp.read(DISCOVER_MAX_BYTES)
        root = ET.fromstring(xml_bytes)
        for loc in root.iter():
            if not loc.tag.endswith("loc") or not loc.text:
                continue
            cand = normalize_url(loc.text)
            if not is_same_prefix(cand, base_url):
                continue
            if cand in found:
                continue
            if len(found) >= body.max_pages:
                truncated = True
                break
            found[cand] = None
    except (urllib.error.URLError, TimeoutError, OSError, ValueError, ET.ParseError):
        pass

    # Bước 2: BFS theo thẻ <a href> từ trang gốc nếu chưa đủ `max_pages` (và lấy title trang gốc).
    queue: deque[tuple[str, int]] = deque([(base_url, 0)])
    visited: set[str] = set()
    first_request = True

    while queue:
        current_url, depth = queue.popleft()
        if current_url in visited:
            continue
        visited.add(current_url)

        if not first_request:
            time.sleep(DISCOVER_DELAY_S)
        first_request = False

        try:
            agent_url_documents.check_url(current_url)
            req = urllib.request.Request(
                current_url, headers={"User-Agent": agent_url_documents.USER_AGENT}
            )
            with opener.open(req, timeout=DISCOVER_TIMEOUT_S) as resp:
                ctype = resp.headers.get_content_type()
                if ctype not in agent_url_documents.HTML_CONTENT_TYPES:
                    continue
                final_url = resp.geturl()
                raw = resp.read(DISCOVER_MAX_BYTES)
        except (urllib.error.URLError, TimeoutError, OSError, ValueError):
            continue

        parser = _HtmlLinkParser()
        try:
            parser.feed(raw.decode("utf-8", errors="replace"))
        except Exception:
            continue

        if current_url in found and parser.title:
            found[current_url] = parser.title

        if depth >= body.max_depth or len(found) >= body.max_pages:
            continue

        for href in parser.links:
            if href.startswith(("#", "mailto:", "tel:", "javascript:")):
                continue
            resolved = normalize_url(urllib.parse.urljoin(final_url, href))
            if not is_same_prefix(resolved, base_url):
                continue
            if resolved not in found:
                if len(found) >= body.max_pages:
                    truncated = True
                    break
                found[resolved] = None
            if resolved not in visited and depth + 1 <= body.max_depth:
                queue.append((resolved, depth + 1))

    items = [
        AgentUrlDiscoverItemModel(
            url=url,
            title=title,
            already_in_kb=url in existing_urls,
        )
        for url, title in found.items()
    ]
    return AgentUrlDiscoverResultModel(
        base_url=base_url, items=items, truncated=truncated
    )


def add_url_batch(
    kb_id: str, body: AgentUrlBatchCreateModel
) -> AgentUploadResultModel:
    """
    Nạp hàng loạt nhiều URL vào kho. URL lỗi hoặc trùng nội dung ghi vào `skipped`,
    không dừng các URL còn lại.
    """
    kb = agent_kb.get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")

    documents: list[AgentDocumentModel] = []
    skipped: list[AgentUploadSkipModel] = []
    seen: set[str] = set()

    for raw_url in body.urls:
        url = raw_url.strip()
        if not url:
            continue
        norm = normalize_url(url)
        if norm in seen:
            continue
        seen.add(norm)
        try:
            doc = agent_url_documents.add_url_document(
                kb_id, AgentUrlDocumentCreateModel(url=url)
            )
            documents.append(doc)
        except ValueError as e:
            skipped.append(AgentUploadSkipModel(filename=url, reason=str(e)))

    return AgentUploadResultModel(documents=documents, skipped=skipped)
