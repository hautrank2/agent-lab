"""Bản xem trước file gốc cho giao diện (không dùng cho RAG).

Khác với `extract.py` (lấy chữ thuần để chia chunk), ở đây giữ cấu trúc để người
xem nhận ra tài liệu: tiêu đề / đoạn / danh sách / bảng của DOCX theo đúng thứ tự,
các hàng của từng sheet XLSX, chữ của TXT / MD. PDF trình duyệt tự hiển thị từ
file gốc nên không cần dựng gì. Chỉ dùng thư viện đã có (python-docx, openpyxl).
"""

import re
from io import BytesIO
from pathlib import Path

from schemas import (
    AgentDocumentPreviewModel,
    AgentPreviewBlockModel,
    AgentPreviewSheetModel,
)
from service.ingestion import extract as agent_extract

MAX_BLOCKS = 2000          # số khối DOCX tối đa gửi về
MAX_SHEET_ROWS = 500       # số hàng tối đa mỗi sheet XLSX
MAX_TEXT_CHARS = 200_000   # số ký tự tối đa của TXT / MD

_HEADING_STYLE = re.compile(r"^Heading (\d)$")


def build_preview(filename: str, raw: bytes) -> AgentDocumentPreviewModel:
    """
    Dựng bản xem trước theo đuôi file.

    Raises:
        ValueError: định dạng không hỗ trợ hoặc file hỏng
    """
    ext = Path(filename).suffix.lower()

    if ext == ".pdf":
        return AgentDocumentPreviewModel(kind="pdf")

    if ext == ".docx":
        import docx
        from docx.oxml.ns import qn
        from docx.table import Table
        from docx.text.paragraph import Paragraph

        try:
            document = docx.Document(BytesIO(raw))
        except Exception as e:
            raise ValueError(f"Cannot read DOCX: {e}")

        blocks: list[AgentPreviewBlockModel] = []
        truncated = False
        # Duyệt thân tài liệu theo thứ tự để bảng nằm đúng chỗ giữa các đoạn.
        for child in document.element.body.iterchildren():
            if len(blocks) >= MAX_BLOCKS:
                truncated = True
                break
            if child.tag == qn("w:tbl"):
                rows = [
                    [cell.text.strip() for cell in row.cells]
                    for row in Table(child, document).rows
                ]
                if rows:
                    blocks.append(AgentPreviewBlockModel(type="table", rows=rows))
                continue
            if child.tag != qn("w:p"):
                continue

            paragraph = Paragraph(child, document)
            text = paragraph.text.strip()
            if not text:
                continue
            style = paragraph.style.name if paragraph.style is not None else ""
            heading = _HEADING_STYLE.match(style or "")
            if style == "Title" or heading:
                level = int(heading.group(1)) if heading else 1
                blocks.append(
                    AgentPreviewBlockModel(
                        type="heading", level=min(level, 6), text=text
                    )
                )
            elif (style or "").startswith("List") or child.find(
                f"{qn('w:pPr')}/{qn('w:numPr')}"
            ) is not None:
                blocks.append(AgentPreviewBlockModel(type="list_item", text=text))
            else:
                blocks.append(AgentPreviewBlockModel(type="paragraph", text=text))
        return AgentDocumentPreviewModel(
            kind="docx", blocks=blocks, truncated=truncated
        )

    if ext == ".xlsx":
        import openpyxl

        try:
            workbook = openpyxl.load_workbook(
                BytesIO(raw), read_only=True, data_only=True
            )
        except Exception as e:
            raise ValueError(f"Cannot read XLSX: {e}")

        sheets: list[AgentPreviewSheetModel] = []
        for sheet in workbook.worksheets:
            rows: list[list[str]] = []
            n_rows = 0
            for row in sheet.iter_rows(values_only=True):
                cells = [agent_extract.format_cell(value) for value in row]
                while cells and not cells[-1]:
                    cells.pop()
                if not cells:
                    continue
                n_rows += 1
                if len(rows) < MAX_SHEET_ROWS:
                    rows.append(cells)
            sheets.append(
                AgentPreviewSheetModel(
                    name=sheet.title,
                    rows=rows,
                    n_rows=n_rows,
                    truncated=n_rows > len(rows),
                )
            )
        workbook.close()
        return AgentDocumentPreviewModel(kind="xlsx", sheets=sheets)

    if ext in (".txt", ".md"):
        text = agent_extract.decode_text(raw)
        return AgentDocumentPreviewModel(
            kind="text",
            text=text[:MAX_TEXT_CHARS],
            truncated=len(text) > MAX_TEXT_CHARS,
        )

    raise ValueError(f"No preview for {ext or '(no extension)'} files")
