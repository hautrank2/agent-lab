"""Tách nội dung chính từ trang web HTML sang Markdown sạch cho pipeline ingestion."""

import re
import urllib.parse

import trafilatura

from schemas import AgentHtmlExtractDto

MIN_HTML_CHARS = 80
MAX_SLUG_LEN = 80

TITLE_RE = re.compile(r"<title[^>]*>(.*?)</title>", re.IGNORECASE | re.DOTALL)
SLUG_NON_ALNUM_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def extract_html_to_markdown(raw: bytes, url: str) -> AgentHtmlExtractDto:
    """
    Trích xuất nội dung chính từ HTML (bỏ nav/header/footer/script) sang Markdown.

    Raises:
        ValueError: HTML rỗng hoặc quá ít chữ (trang SPA cần JS hoặc bị chặn bot)
    """
    html_text = raw.decode("utf-8", errors="replace")
    meta = trafilatura.extract_metadata(html_text, default_url=url)
    title = (meta.title or "").strip() if meta is not None else ""
    if not title:
        match = TITLE_RE.search(html_text)
        if match:
            title = re.sub(r"\s+", " ", match.group(1)).strip()

    body = trafilatura.extract(
        html_text,
        url=url,
        output_format="markdown",
        include_tables=True,
        include_formatting=True,
        include_links=False,
        deduplicate=True,
    )
    cleaned = (body or "").strip()
    if len(cleaned) < MIN_HTML_CHARS:
        raise ValueError(
            "Page has too little readable text (it may require JavaScript or block bots)"
        )

    parts: list[str] = []
    if title and not cleaned.startswith("# "):
        parts.append(f"# {title}")
    parts.append(f"Source: {url}")
    parts.append(cleaned)
    markdown = "\n\n".join(parts) + "\n"
    return AgentHtmlExtractDto(title=title, markdown=markdown)


def slug_filename(url: str, title: str) -> str:
    """Tạo tên file `.md` gọn và ổn định từ đường dẫn URL hoặc tiêu đề trang."""
    parsed = urllib.parse.urlsplit(url)
    path_segments = [
        seg for seg in urllib.parse.unquote(parsed.path).split("/") if seg
    ]
    if path_segments:
        base = "-".join(path_segments[-2:])
        if base.lower().endswith((".html", ".htm", ".php", ".aspx")):
            base = base.rsplit(".", 1)[0]
    elif title:
        base = title
    else:
        base = parsed.hostname or "webpage"

    slug = SLUG_NON_ALNUM_RE.sub("-", base).strip("-._")
    if not slug:
        slug = parsed.hostname or "webpage"
    return f"{slug[:MAX_SLUG_LEN]}.md"
