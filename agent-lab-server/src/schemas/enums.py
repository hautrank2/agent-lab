"""Enum của domain agent."""
from enum import Enum


class AgentEmbeddingModelEnum(str, Enum):
    """Gemini API; giữ tên local cũ để đọc và chuyển đổi các kho đã lưu."""
    gemini = "gemini-embedding-001"
    bge_base_en = "bge-base-en"  # BAAI/bge-base-en-v1.5: tiếng Anh, 768 chiều, ~440MB
    minilm = "minilm"            # all-MiniLM-L6-v2: tiếng Anh, 384 chiều, ~90MB


class AgentLlmProviderEnum(str, Enum):
    """Nhà cung cấp LLM. Claude (anthropic) dùng SDK riêng; các provider khác có API chuẩn OpenAI."""
    anthropic = "anthropic"  # Claude — ANTHROPIC_API_KEY
    groq = "groq"
    gemini = "gemini"
    openrouter = "openrouter"
    ollama = "ollama"
    custom = "custom"  # server bên ngoài tương thích OpenAI, URL lưu theo từng agent


class AgentLlmEffortEnum(str, Enum):
    """Model suy nghĩ kỹ tới đâu trước khi trả lời."""
    default = "default"  # để provider tự quyết (Claude: medium)
    low = "low"
    medium = "medium"
    high = "high"


class AgentDocumentStatusEnum(str, Enum):
    """Vòng đời xử lý một tài liệu."""
    queued = "queued"          # đã lưu file, chờ tới lượt
    processing = "processing"  # đang tách chữ / chia chunk / embedding
    ready = "ready"            # đã có chunk + vector, tìm được
    error = "error"            # lỗi — xem field `error`


class AgentVectorSearchModeEnum(str, Enum):
    """Cách tìm vector."""
    local = "local"  # tải vector về RAM (cache theo revision của kho) rồi numpy — mọi MongoDB
    atlas = "atlas"  # $vectorSearch của MongoDB Atlas — cần tạo Vector Search index


class AgentDriveProviderEnum(str, Enum):
    """Dịch vụ lưu file của một drive."""
    onedrive = "onedrive"
    google = "google"


class AgentDriveAccountEnum(str, Enum):
    """Loại tài khoản Microsoft của một drive."""
    personal = "personal"
    work = "work"  # tài khoản công ty / trường, cần tenant_id


class AgentDataSourceTypeEnum(str, Enum):
    """Loại database ngoài mà agent được đọc (data source)."""
    mongodb = "mongodb"
    postgres = "postgres"
    mysql = "mysql"  # cả MariaDB
    huggingface = "huggingface"  # dataset công khai trên Hugging Face


class AgentDataSourceToolParamTypeEnum(str, Enum):
    """Kiểu tham số của tool tự tạo trên data source."""
    string = "string"
    integer = "integer"
    number = "number"
    boolean = "boolean"
    date = "date"


class AgentOwnerScopeEnum(str, Enum):
    """Phạm vi danh sách: của tôi hoặc của mọi người."""
    mine = "mine"
    all = "all"
