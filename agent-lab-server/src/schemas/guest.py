"""Guest playground: khách chưa đăng nhập thử RAG trên một đoạn văn bản, không lưu gì."""
from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

from schemas.document import AgentChunkInfoModel

MAX_TEXT_CHARS = 4000
MAX_QUESTION_CHARS = 300
MAX_HISTORY_MESSAGES = 6
MAX_HISTORY_CHARS = 3000


class AgentGuestSampleModel(BaseModel):
    """Tài liệu mẫu (hư cấu) có sẵn trên server."""
    id: str
    title: str
    description: str
    icon: str
    color: str
    text: str
    questions: list[str]


class AgentGuestPlaygroundModel(BaseModel):
    """Dữ liệu mở đầu trang khách: tài liệu mẫu và các giới hạn."""
    samples: list[AgentGuestSampleModel]
    max_text_chars: int
    max_question_chars: int
    n_context: int = Field(..., description="Số chunk điểm cao nhất được đưa cho LLM")


class AgentGuestChunkRequestModel(BaseModel):
    text: str = Field(..., min_length=1, max_length=MAX_TEXT_CHARS)
    chunk_size: int = Field(300, ge=200, le=800)
    chunk_overlap: int = Field(0, ge=0, le=100)

    @model_validator(mode="after")
    def _has_text(self) -> Self:
        if not self.text.strip():
            raise ValueError("Text must not be empty")
        return self


class AgentGuestChunksModel(BaseModel):
    chunks: list[AgentChunkInfoModel]


class AgentGuestAskRequestModel(AgentGuestChunkRequestModel):
    question: str = Field(..., min_length=1, max_length=MAX_QUESTION_CHARS)

    @model_validator(mode="after")
    def _has_question(self) -> Self:
        if not self.question.strip():
            raise ValueError("Question must not be empty")
        return self


class AgentGuestHitModel(BaseModel):
    """Điểm của một chunk; nội dung chunk khách đã có từ bước chia chunk."""
    rank: int
    chunk_index: int
    score: float
    used: bool = Field(..., description="Chunk được đưa vào prompt cho LLM")


class AgentGuestRetrievalModel(BaseModel):
    """Mọi chunk của văn bản, xếp theo cosine giảm dần."""
    elapsed_ms: float
    hits: list[AgentGuestHitModel]


class AgentTrialTurnModel(BaseModel):
    """Một tin nhắn trước đó, do trình duyệt giữ và gửi lại (server không lưu)."""
    role: Literal["user", "assistant"]
    content: str = Field(..., min_length=1, max_length=MAX_HISTORY_CHARS)


class AgentTrialMessageModel(BaseModel):
    """Câu hỏi ở trang chat thử `/trial`; khách chỉ chọn được trợ lý có sẵn."""
    assistant_id: str = Field(..., max_length=40)
    question: str = Field(..., min_length=1, max_length=MAX_QUESTION_CHARS)
    history: list[AgentTrialTurnModel] = Field(
        default_factory=list, max_length=MAX_HISTORY_MESSAGES
    )

    @model_validator(mode="after")
    def _has_question(self) -> Self:
        if not self.question.strip():
            raise ValueError("Question must not be empty")
        return self


class AgentTrialSourceModel(BaseModel):
    """Đoạn tài liệu đã đưa cho LLM; `rank` khớp với trích nguồn [n]."""
    rank: int
    chunk_index: int
    score: float
    text: str


class AgentTrialSourcesModel(BaseModel):
    title: str
    sources: list[AgentTrialSourceModel]
