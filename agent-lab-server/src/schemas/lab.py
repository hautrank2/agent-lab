"""Lab: thử chia chunk và embedding mà không lưu."""
from typing import Literal

from pydantic import BaseModel, Field

from schemas.document import AgentChunkInfoModel
from schemas.enums import AgentEmbeddingModelEnum


class AgentChunkPreviewModel(BaseModel):
    """Thử chia chunk một file mà không lưu."""
    filename: str
    n_pages: int | None
    n_chars: int
    chunk_size: int
    chunk_overlap: int
    chunks: list[AgentChunkInfoModel]


class AgentEmbedRequestModel(BaseModel):
    texts: list[str] = Field(..., min_length=1, max_length=8)
    model: AgentEmbeddingModelEnum = AgentEmbeddingModelEnum.gemini
    kind: Literal["query", "passage"] = "query"


class AgentEmbedVectorModel(BaseModel):
    text: str
    input: str           # chuỗi thật sự đưa vào model (đã thêm prefix nếu có)
    tokens: list[str]    # Gemini không cung cấp tokenizer local: trả []
    n_tokens: int | None  # None khi provider không trả token count
    norm: float
    vector: list[float]


class AgentEmbedResultModel(BaseModel):
    model: AgentEmbeddingModelEnum
    dim: int
    elapsed_ms: float
    vectors: list[AgentEmbedVectorModel]
    similarity: list[list[float]]
