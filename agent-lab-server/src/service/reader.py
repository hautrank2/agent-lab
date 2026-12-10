"""Trình đọc tài liệu: chữ đã tách của từng section + vị trí từng chunk trong đó.

Chunk không luôn là chuỗi con y hệt của section: khi gom mảnh (đoạn / câu / từ),
chunking nối bằng "\\n\\n" hoặc " " nên khoảng trắng gốc bị đổi. Vì vậy so khớp
trên bản đã bỏ mọi khoảng trắng, rồi quy vị trí về text gốc. Chunk sau bắt đầu
trong đuôi chunk trước (overlap), nên tìm tiếp từ sau điểm bắt đầu của chunk trước.
"""

from bson import ObjectId

from schemas import (
    AgentDocumentReaderModel,
    AgentReaderSectionModel,
    AgentReaderSpanModel,
)
from service import db as agent_db
from service import kb as agent_kb
from service.ingestion import extract as agent_extract


def document_reader(doc_id: str) -> AgentDocumentReaderModel:
    """
    Chữ của từng section (trang / sheet / cả file) kèm vùng `[start, end)` của mỗi chunk.

    Raises:
        NotFoundError: không có tài liệu hoặc file gốc
        ValueError: file gốc không tách được chữ
    """
    file = agent_kb.document_file(doc_id)
    sections = agent_extract.extract_sections(file.filename, file.raw)
    chunks = list(
        agent_db.get_db()
        .chunks.find(
            {"document_id": ObjectId(doc_id)}, {"index": 1, "page": 1, "text": 1}
        )
        .sort("index", 1)
    )

    matched: set[int] = set()
    result: list[AgentReaderSectionModel] = []
    for section in sections:
        text = section.text
        # Bản không khoảng trắng + vị trí từng ký tự của nó trong text gốc.
        positions = [i for i, ch in enumerate(text) if not ch.isspace()]
        squashed = "".join(text[i] for i in positions)

        spans: list[AgentReaderSpanModel] = []
        cursor = 0
        for chunk in chunks:
            if chunk.get("page") != section.page or chunk["index"] in matched:
                continue
            needle = "".join(ch for ch in chunk["text"] if not ch.isspace())
            if not needle:
                continue
            at = squashed.find(needle, cursor)
            if at < 0:
                at = squashed.find(needle)
            if at < 0:
                continue
            spans.append(
                AgentReaderSpanModel(
                    index=chunk["index"],
                    start=positions[at],
                    end=positions[at + len(needle) - 1] + 1,
                )
            )
            matched.add(chunk["index"])
            cursor = at + 1
        result.append(AgentReaderSectionModel(page=section.page, text=text, spans=spans))

    return AgentDocumentReaderModel(
        document_id=doc_id,
        sections=result,
        unmatched=[c["index"] for c in chunks if c["index"] not in matched],
    )
