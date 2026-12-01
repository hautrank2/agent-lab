"""Bước 2 của ingestion: chia section thành chunk.

Chunking giữ ranh giới tự nhiên của văn bản — đoạn văn → câu → từ — rồi gom
các mảnh liền nhau thành chunk dài khoảng `size` ký tự. Mỗi chunk mới mở đầu
bằng khoảng `overlap` ký tự cuối của chunk trước, để một ý nằm vắt qua ranh
giới 2 chunk vẫn còn nguyên trong ít nhất một chunk.
"""

import re

from schemas import (
    AgentChunkDto,
    AgentSectionDto,
)

_PARAGRAPH_BREAK = re.compile(r"\n\s*\n")
_SENTENCE_END = re.compile(r"(?<=[.!?…;:])\s+")


def chunk_sections(
    sections: list[AgentSectionDto], size: int, overlap: int
) -> list[AgentChunkDto]:
    """Chia từng section thành chunk; chunk không vắt qua 2 trang PDF."""
    return [
        AgentChunkDto(section.page, text)
        for section in sections
        for text in chunk_text(section.text, size, overlap)
    ]


def chunk_text(text: str, size: int, overlap: int) -> list[str]:
    """
    Gom các mảnh (đoạn / câu / cụm từ) thành chunk dài khoảng `size` ký tự.

    Args:
        text (str): văn bản đã chuẩn hoá
        size (int): độ dài mục tiêu của chunk (ký tự)
        overlap (int): số ký tự cuối chunk trước lặp lại ở đầu chunk sau

    Returns:
        list[str]: các chunk theo thứ tự trong văn bản
    """
    chunks: list[str] = []
    current = ""
    for paragraph in _PARAGRAPH_BREAK.split(text):
        paragraph = paragraph.strip()
        if not paragraph:
            continue

        # Cắt đoạn thành mảnh ≤ size: đoạn quá dài → theo câu; câu vẫn quá dài → theo từ.
        if len(paragraph) <= size:
            parts = [paragraph]
        else:
            parts = []
            for sentence in _SENTENCE_END.split(paragraph):
                if len(sentence) <= size:
                    parts.append(sentence)
                else:
                    # Câu quá dài: gom theo từ, cắt cứng URL / mã liền khi cần.
                    words = ""
                    for word in sentence.split():
                        while len(word) > size:
                            if words:
                                parts.append(words)
                                words = ""
                            parts.append(word[:size])
                            word = word[size:]
                        if words and len(words) + 1 + len(word) > size:
                            parts.append(words)
                            words = word
                        else:
                            words = f"{words} {word}" if words else word
                    if words:
                        parts.append(words)

        # Gom mảnh vào chunk hiện tại; mảnh đầu của đoạn nối bằng "\n\n", các mảnh sau bằng " ".
        joiner = "\n\n"
        for part in parts:
            if current and len(current) + len(joiner) + len(part) > size:
                chunks.append(current)
                # Giữ đuôi chunk trước, bắt đầu từ ranh giới từ.
                if overlap <= 0:
                    current = ""
                else:
                    tail = current[-overlap:]
                    if len(current) > overlap:
                        cut = tail.find(" ")
                        if 0 <= cut < len(tail) - 1:
                            tail = tail[cut + 1 :]
                    current = tail.strip()
            current = f"{current}{joiner}{part}" if current else part
            joiner = " "

    if current:
        chunks.append(current)
    return chunks
