"""Embed widget: khoá công khai để nhúng một agent vào website khác, và webhook sync kho."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

# Origin dạng `https://example.com` hoặc `http://localhost:3000` — không path, không dấu / cuối.
ORIGIN_PATTERN = r"^https?://[A-Za-z0-9.-]+(:\d{1,5})?$"
# visitor_id do widget tự sinh (uuid) và lưu trong localStorage của trình duyệt khách.
VISITOR_PATTERN = r"^[A-Za-z0-9_-]{8,64}$"


class AgentEmbedCreateModel(BaseModel):
    name: str = Field("Website", min_length=1, max_length=80, description="Tên để chủ agent phân biệt các key")
    allowed_origins: list[str] = Field(
        default_factory=list,
        max_length=10,
        description="Website được nhúng, vd https://example.com; rỗng = chặn mọi nơi",
    )
    enabled: bool = True
    rate_limit_per_min: int = Field(10, ge=1, le=120, description="Số câu hỏi tối đa mỗi phút cho một IP")
    title: str = Field("", max_length=80, description="Tiêu đề khung chat; rỗng = tên agent")
    greeting: str = Field("", max_length=500, description="Lời chào hiện đầu khung chat")


class AgentEmbedUpdateModel(BaseModel):
    """Chỉ gửi field muốn đổi."""
    name: str | None = Field(None, min_length=1, max_length=80)
    allowed_origins: list[str] | None = Field(None, max_length=10)
    enabled: bool | None = None
    rate_limit_per_min: int | None = Field(None, ge=1, le=120)
    title: str | None = Field(None, max_length=80)
    greeting: str | None = Field(None, max_length=500)


class AgentEmbedModel(BaseModel):
    id: str
    agent_id: str
    key: str = Field(..., description="Khoá công khai `pk_…`, đặt trong data-key của thẻ script")
    name: str
    allowed_origins: list[str]
    enabled: bool
    rate_limit_per_min: int
    title: str
    greeting: str
    n_conversations: int
    created_at: datetime
    updated_at: datetime


class AgentEmbedConfigModel(BaseModel):
    """Cấu hình công khai widget đọc khi khởi động — không chứa prompt hay id nội bộ."""
    title: str
    greeting: str
    color: str
    icon: str
    description: str
    suggestions: list[str]


class AgentEmbedMessageCreateModel(BaseModel):
    visitor_id: str = Field(..., pattern=VISITOR_PATTERN)
    conversation_id: str | None = Field(None, max_length=40, description="Bỏ trống = hội thoại mới")
    content: str = Field(..., min_length=1, max_length=1000)


class AgentEmbedMessageModel(BaseModel):
    """Tin nhắn trả cho khách: chỉ nội dung, không kèm prompt / nguồn / metadata."""
    id: str
    role: Literal["user", "assistant"]
    content: str
    status: Literal["done", "error", "stopped"]
    created_at: datetime


class AgentEmbedConversationModel(BaseModel):
    id: str
    messages: list[AgentEmbedMessageModel]


class AgentSyncHookModel(BaseModel):
    """Secret webhook chỉ trả một lần lúc tạo; server chỉ lưu SHA-256."""
    kb_id: str
    path: str = Field(..., description="Đường dẫn webhook kèm secret: POST /api/public/kb-sync/<secret>")
    secret: str


class AgentSyncHookItemModel(BaseModel):
    document_id: str
    filename: str
    changed: bool = False
    error: str | None = None


class AgentSyncHookResultModel(BaseModel):
    kb_id: str
    n_documents: int
    n_changed: int
    n_errors: int
    items: list[AgentSyncHookItemModel]
