"""Dto dùng nội bộ service agent (NamedTuple, không trả thẳng ra API)."""

from typing import NamedTuple

import numpy as np

from schemas.enums import AgentLlmEffortEnum, AgentLlmProviderEnum
from schemas.retrieval import AgentRetrievalModel


class AgentEmbeddingSpecDto(NamedTuple):
    """Cấu hình một model embedding."""

    repo: str  # model ID của provider hoặc repo legacy
    dim: int  # số chiều vector
    max_seq_length: int  # số token tối đa model đọc; phần dài hơn bị cắt
    query_prefix: str  # bge-en thêm instruction trước câu hỏi; MiniLM không cần
    passage_prefix: str
    note: str


class AgentLlmProviderSpecDto(NamedTuple):
    """Cấu hình mặc định một nhà cung cấp LLM."""

    base_url: str
    env_key: str | None  # tên biến môi trường chứa API key; None = không cần key
    default_model: str
    suggested_models: tuple[str, ...]
    note: str


class AgentLlmTargetDto(NamedTuple):
    """Nhà cung cấp + model cụ thể sẽ gọi cho một lượt trả lời."""

    provider: AgentLlmProviderEnum
    base_url: str
    api_key: str
    model: str
    max_retries: int = 1  # chấm điểm chạy nền tăng số này để chờ qua giới hạn theo phút
    effort: AgentLlmEffortEnum = AgentLlmEffortEnum.default


class AgentSectionDto(NamedTuple):
    """Một khối chữ tách từ file: PDF tách theo trang, file khác là một khối."""

    page: int | None
    text: str


class AgentChunkDto(NamedTuple):
    """Một chunk vừa chia, chưa có vector."""

    page: int | None
    text: str


class AgentKbIndexDto(NamedTuple):
    """Ma trận vector của một kho trong RAM (chế độ local)."""

    revision: int
    matrix: np.ndarray  # (n_chunks, dim), hàng i ↔ chunk_ids[i]
    chunk_ids: list  # ObjectId của chunk theo đúng thứ tự hàng


class AgentPreparedTurnDto(NamedTuple):
    """Mọi thứ đã sẵn sàng cho một lượt trả lời, trước khi gọi LLM."""

    target: AgentLlmTargetDto
    retrieval: "AgentRetrievalModel | None"  # None nếu agent không gắn kho nào
    messages: list[dict]  # prompt đầy đủ gửi cho LLM
    temperature: float
    data_sources: list[
        dict
    ]  # record data source agent được truy vấn; rỗng = không có tool
    drives: list[dict]  # record drive agent được đọc
    drive_links: list[str]  # link drive người dùng gõ trong hội thoại


class AgentDriveItemDto(NamedTuple):
    """Một file hoặc thư mục đọc từ link drive."""

    name: str
    text: str | None  # chữ của file; None = đây là thư mục
    children: list[dict]  # thư mục: name / type / size
    truncated: bool  # thư mục còn mục chưa liệt kê


class AgentLlmToolDto(NamedTuple):
    """Một tool khai báo cho LLM (trung lập: claude.py / openai_compat.py tự đổi sang định dạng riêng)."""

    name: str
    description: str
    input_schema: dict  # JSON Schema của input


class AgentToolOutcomeDto(NamedTuple):
    """Kết quả chạy một tool: chữ gửi lại cho LLM + bản ghi để hiện trên UI."""

    content: str
    is_error: bool
    call: dict  # AgentToolCallModel dạng JSON
    unavailable: bool = False  # lỗi vì database không trả lời, không phải do LLM gọi sai


class AgentDataSourceProbeDto(NamedTuple):
    """Database hiện tại và danh sách database / bảng connector tìm được."""

    database: str
    databases: list[str]
    tables: list[str]


class AgentDataSourceQueryDto(NamedTuple):
    """Kết quả truy vấn chỉ đọc, sau khi lọc field ẩn và giới hạn dòng."""

    query: str
    columns: list[str]
    rows: list[dict]
    truncated: bool
    total: int | None = None  # tổng số dòng khớp, khi nguồn cho biết (Hugging Face)


class AgentSqlRowsDto(NamedTuple):
    """Tên cột và các dòng thô trả về từ driver SQL."""

    columns: list[str]
    rows: list[tuple]


class AgentDocumentFileDto(NamedTuple):
    """File gốc đọc từ storage, kèm tên và kiểu để trả về trình duyệt."""

    filename: str
    content_type: str
    raw: bytes


class AgentHtmlExtractDto(NamedTuple):
    """Tiêu đề và nội dung Markdown sạch tách từ một trang HTML."""

    title: str
    markdown: str
