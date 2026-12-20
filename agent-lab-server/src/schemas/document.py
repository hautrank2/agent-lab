"""Tài liệu đã upload vào kho và các chunk của nó."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from schemas.enums import AgentDocumentStatusEnum, AgentEmbeddingModelEnum

AgentProcessingArtifactKindType = Literal["sections", "chunks", "vectors"]
# Nguồn của tài liệu: file upload, hoặc URL được tải lại khi bấm Sync.
AgentDocumentSourceType = Literal["upload", "url"]


class AgentProcessingArtifactModel(BaseModel):
    index: int
    page: int | None
    n_chars: int
    text: str
    overlap_chars: int = 0
    vector: list[float] | None = None


class AgentProcessingDataModel(BaseModel):
    document_id: str
    run_id: str | None
    kind: AgentProcessingArtifactKindType
    offset: int
    limit: int
    total: int
    items: list[AgentProcessingArtifactModel]


class AgentIngestionStepModel(BaseModel):
    """Tiến độ thật và đầu ra giới hạn kích thước của một bước ingestion."""
    id: Literal["read", "extract", "chunk", "embed", "store"]
    title: str
    status: Literal["pending", "running", "complete", "error"] = "pending"
    detail: str
    output: str | None = None
    preview: str | None = None
    started_at: datetime | None = None
    completed_at: datetime | None = None
    elapsed_ms: float | None = None
    completed_units: int | None = None
    total_units: int | None = None


class AgentDocumentModel(BaseModel):
    id: str
    kb_id: str
    filename: str
    ext: str
    size: int
    content_hash: str       # sha256 — upload trùng trong cùng kho bị bỏ qua
    status: AgentDocumentStatusEnum
    error: str | None
    n_pages: int | None
    n_chars: int
    n_chunks: int
    # Tham số đã dùng để xử lý — lệch với kho nghĩa là cần xử lý lại
    embedding_model: AgentEmbeddingModelEnum | None
    chunk_size: int | None
    chunk_overlap: int | None
    processing_ms: float | None
    processing_steps: list[AgentIngestionStepModel] = Field(default_factory=list)
    processing_run_id: str | None = None
    source: AgentDocumentSourceType = "upload"
    source_url: str | None = None
    last_synced_at: datetime | None = None
    last_sync_error: str | None = None
    created_at: datetime
    updated_at: datetime


class AgentUrlDocumentCreateModel(BaseModel):
    """Thêm tài liệu lấy từ một URL công khai (https)."""
    url: str = Field(..., min_length=8, max_length=2000)
    filename: str = Field(
        "", max_length=200, description="Rỗng = lấy từ URL; đuôi file quyết định cách tách chữ"
    )


class AgentUrlDiscoverRequestModel(BaseModel):
    """Yêu cầu quét danh sách subpath thuộc một URL website."""
    url: str = Field(..., min_length=8, max_length=2000)
    max_pages: int = Field(20, ge=1, le=50)
    max_depth: int = Field(2, ge=0, le=3)


class AgentUrlDiscoverItemModel(BaseModel):
    """Một URL subpath tìm thấy khi quét website."""
    url: str
    title: str | None = None
    already_in_kb: bool = False


class AgentUrlDiscoverResultModel(BaseModel):
    """Danh sách subpath tìm được từ URL gốc để người dùng chọn trước khi nạp."""
    base_url: str
    items: list[AgentUrlDiscoverItemModel]
    truncated: bool = False


class AgentUrlBatchCreateModel(BaseModel):
    """Nạp hàng loạt nhiều URL đã chọn vào knowledge base."""
    urls: list[str] = Field(..., min_length=1, max_length=50)


class AgentUrlSyncResultModel(BaseModel):
    document: AgentDocumentModel
    changed: bool = Field(description="False = nội dung không đổi, không xử lý lại")


class AgentUploadSkipModel(BaseModel):
    filename: str
    reason: str


class AgentUploadResultModel(BaseModel):
    documents: list[AgentDocumentModel]   # đã nhận, đang chờ xử lý nền
    skipped: list[AgentUploadSkipModel]


class AgentChunkVectorModel(BaseModel):
    """Tóm tắt vector đã lưu của một chunk (không gửi cả vector để nhẹ response)."""
    dim: int
    norm: float             # độ dài L2 — ≈ 1 vì vector đã được normalize
    preview: list[float]    # vài chiều đầu tiên, làm tròn


class AgentChunkInfoModel(BaseModel):
    id: str | None = None
    index: int
    page: int | None
    n_chars: int
    text: str
    # Số ký tự đầu chunk lặp lại từ đuôi chunk trước (overlap thực tế)
    overlap_chars: int = 0
    vector: AgentChunkVectorModel | None = None


class AgentSectionInfoModel(BaseModel):
    """Một section sau bước tách chữ: một trang PDF / một sheet XLSX / cả file."""
    page: int | None
    n_chars: int
    preview: str


class AgentDocumentPipelineModel(BaseModel):
    """Tài liệu đã đi qua pipeline thế nào: file gốc → section → chunk → vector."""
    storage_backend: str          # local | r2
    storage_key: str | None       # "knowledge_base/<kb_id>/<doc_id><ext>"
    storage_location: str | None  # đường dẫn trên đĩa hoặc r2://bucket/key
    storage_exists: bool
    sections: list[AgentSectionInfoModel]
    extract_error: str | None
    embedding_repo: str | None
    embedding_dim: int | None
    max_seq_length: int | None
    passage_prefix: str
    collection: str         # collection MongoDB chứa chunk
    vector_field: str | None  # field chứa vector trong mỗi chunk


class AgentDocumentChunksModel(BaseModel):
    document: AgentDocumentModel
    chunks: list[AgentChunkInfoModel]
    pipeline: AgentDocumentPipelineModel | None = None


class AgentChunkVectorFullModel(BaseModel):
    """Vector đầy đủ của một chunk."""
    index: int
    page: int | None
    vector: list[float]


class AgentDocumentVectorsModel(BaseModel):
    """Toàn bộ vector đã lưu của một tài liệu — ma trận (số chunk × dim)."""
    document_id: str
    embedding_model: AgentEmbeddingModelEnum | None
    dim: int
    vector_field: str | None
    chunks: list[AgentChunkVectorFullModel]


class AgentPreviewBlockModel(BaseModel):
    """Một khối của DOCX theo đúng thứ tự trong file: tiêu đề, đoạn văn hoặc bảng."""
    type: Literal["heading", "paragraph", "list_item", "table"]
    level: int | None = None              # cấp tiêu đề 1–6
    text: str = ""
    rows: list[list[str]] = []            # chỉ với bảng


class AgentPreviewSheetModel(BaseModel):
    """Một sheet XLSX: các hàng có dữ liệu, cắt bớt nếu quá dài."""
    name: str
    rows: list[list[str]]
    n_rows: int                           # tổng số hàng có dữ liệu
    truncated: bool


class AgentDocumentPreviewModel(BaseModel):
    """Bản xem trước file gốc. PDF xem thẳng bằng file gốc nên không có nội dung ở đây."""
    kind: Literal["pdf", "docx", "xlsx", "text"]
    blocks: list[AgentPreviewBlockModel] = []
    sheets: list[AgentPreviewSheetModel] = []
    text: str | None = None
    truncated: bool = False


class AgentReaderSpanModel(BaseModel):
    """Vị trí một chunk trong text của section: text[start:end]."""
    index: int
    start: int
    end: int


class AgentReaderSectionModel(BaseModel):
    """Một trang PDF / một sheet XLSX / cả file, với vị trí các chunk nằm trong đó."""
    page: int | None
    text: str
    spans: list[AgentReaderSpanModel]


class AgentDocumentReaderModel(BaseModel):
    """Toàn bộ chữ đã tách của tài liệu, đánh dấu vùng của từng chunk."""
    document_id: str
    sections: list[AgentReaderSectionModel]
    unmatched: list[int]    # chunk không định vị được (vd tài liệu xử lý bằng bản tách chữ cũ)
