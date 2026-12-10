"""Bước 1 của ingestion: tách chữ từ file (pdf / docx / xlsx / txt / md) thành section.

PDF một section mỗi trang, XLSX một section mỗi sheet (để trích nguồn theo trang / sheet),
các định dạng khác một section cho cả file. Chỉ cần pypdf / python-docx / openpyxl, không cần torch.
"""

import re
import unicodedata
from io import BytesIO
from pathlib import Path

from schemas import AgentSectionDto

SUPPORTED_EXTS = {".pdf", ".docx", ".xlsx", ".txt", ".md"}


def format_cell(value: object) -> str:
    """Giá trị ô Excel → chuỗi; số thực nguyên (3.0) in thành "3"."""
    if value is None:
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    return str(value).strip()


def decode_text(raw: bytes) -> str:
    """Giải mã file txt / md: UTF-16 (có BOM) → UTF-8 → cp1258 (Windows tiếng Việt)."""
    if raw[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return raw.decode("utf-16")
    try:
        return raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        return raw.decode("cp1258", errors="replace")


def extract_sections(filename: str, raw: bytes) -> list[AgentSectionDto]:
    """
    Tách chữ từ file. PDF trả về một section mỗi trang, XLSX một section mỗi sheet
    (để trích nguồn theo trang / sheet).

    Raises:
        ValueError: định dạng không hỗ trợ, file hỏng, hoặc không có chữ
    """
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTS:
        raise ValueError(
            f"Unsupported file type {ext or '(no extension)'} — use pdf, docx, xlsx, txt or md"
        )

    if ext == ".pdf":
        from pypdf import PdfReader

        try:
            reader = PdfReader(BytesIO(raw))
            if reader.is_encrypted:
                reader.decrypt("")
            sections = [
                AgentSectionDto(i + 1, page.extract_text() or "")
                for i, page in enumerate(reader.pages)
            ]
        except Exception as e:  # pypdf ném nhiều loại lỗi khác nhau với file hỏng
            raise ValueError(f"Cannot read PDF: {e}")
    elif ext == ".docx":
        import docx

        try:
            document = docx.Document(BytesIO(raw))
        except Exception as e:
            raise ValueError(f"Cannot read DOCX: {e}")
        parts = [p.text for p in document.paragraphs]
        # Bảng nằm ngoài danh sách paragraph — nối vào cuối, mỗi hàng một dòng.
        for table in document.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text.strip() for cell in row.cells))
        sections = [AgentSectionDto(None, "\n\n".join(parts))]
    elif ext == ".xlsx":
        import openpyxl

        try:
            # data_only: lấy giá trị đã tính của công thức, không lấy chuỗi "=SUM(...)"
            workbook = openpyxl.load_workbook(
                BytesIO(raw), read_only=True, data_only=True
            )
        except Exception as e:
            raise ValueError(f"Cannot read XLSX: {e}")

        sections = []
        for index, sheet in enumerate(workbook.worksheets, start=1):
            headers: list[str] | None = None
            lines = [f"Sheet: {sheet.title}"]
            for row in sheet.iter_rows(values_only=True):
                cells = [format_cell(value) for value in row]
                if not any(cells):
                    continue
                if headers is None:
                    headers = [c or f"Column {i + 1}" for i, c in enumerate(cells)]
                    continue
                pairs = [
                    f"{headers[i] if i < len(headers) else f'Column {i + 1}'}: {c}"
                    for i, c in enumerate(cells)
                    if c
                ]
                lines.append("; ".join(pairs) + ".")
            if headers is not None:
                sections.append(AgentSectionDto(index, "\n\n".join(lines)))
        workbook.close()
    else:
        sections = [AgentSectionDto(None, decode_text(raw))]

    normalized: list[AgentSectionDto] = []
    for section in sections:
        text = section.text
        # Tiếng Việt có 2 cách mã hoá dấu (dựng sẵn NFC / tổ hợp NFD) — PDF hay ra NFD.
        # Không chuẩn hoá thì "Việt" trong tài liệu và trong câu hỏi bị tách token khác nhau.
        text = unicodedata.normalize("NFC", text)
        text = text.replace("\r\n", "\n").replace("\r", "\n").replace("\x00", "")
        text = re.sub(r"[ \t\f\v ]+", " ", text)
        text = re.sub(r" *\n *", "\n", text)
        text = re.sub(r"\n{3,}", "\n\n", text)
        if text.strip():
            normalized.append(AgentSectionDto(section.page, text.strip()))
    if not normalized:
        raise ValueError("No text found — scanned PDFs need OCR first")
    return normalized


def extract_text(filename: str, raw: bytes) -> str:
    """
    Toàn bộ chữ của file thành một chuỗi, PDF / XLSX có đánh số trang / sheet.

    Raises:
        ValueError: như `extract_sections`
    """
    return "\n\n".join(
        f"[page {s.page}]\n{s.text}" if s.page else s.text
        for s in extract_sections(filename, raw)
    )
