"""Drive: một tài khoản OneDrive / Google Drive mà agent được đọc tài liệu trực tiếp (không index, chỉ đọc)."""
from datetime import datetime

from pydantic import BaseModel, Field

from schemas.enums import AgentDriveAccountEnum, AgentDriveProviderEnum


class AgentDriveLinkModel(BaseModel):
    """Một link file / thư mục luôn mở được từ drive này."""
    url: str = Field(..., min_length=1, max_length=2000)
    note: str = Field("", max_length=300, description="Giải thích cho LLM link chứa gì")


class AgentDriveBaseModel(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field("", max_length=500)
    provider: AgentDriveProviderEnum = AgentDriveProviderEnum.onedrive
    # account / client_id / tenant_id chỉ dùng cho OneDrive; Google lấy client trong .env.
    account: AgentDriveAccountEnum = AgentDriveAccountEnum.personal
    client_id: str = Field("", max_length=100, description="Rỗng = ONEDRIVE_CLIENT_ID trong .env")
    tenant_id: str = Field("", max_length=100, description="Chỉ dùng khi account = work")
    links: list[AgentDriveLinkModel] = Field(default_factory=list, max_length=20)


class AgentDriveCreateModel(AgentDriveBaseModel):
    pass


class AgentDriveUpdateModel(BaseModel):
    """Chỉ gửi field muốn đổi; provider không đổi được. Đổi account / client_id / tenant_id thì phải đăng nhập lại."""
    name: str | None = Field(None, min_length=1, max_length=80)
    description: str | None = Field(None, max_length=500)
    account: AgentDriveAccountEnum | None = None
    client_id: str | None = Field(None, max_length=100)
    tenant_id: str | None = Field(None, max_length=100)
    links: list[AgentDriveLinkModel] | None = Field(None, max_length=20)


class AgentDriveModel(AgentDriveBaseModel):
    id: str
    connected: bool  # đã đăng nhập; token chỉ nằm ở server
    owner: str  # tên chủ tài khoản đã đăng nhập
    n_agents: int
    owner_id: str | None = Field(None, description="Id tài khoản sở hữu")
    is_mine: bool = Field(False, description="Thuộc tài khoản đang đăng nhập (được sửa / xoá)")
    created_at: datetime
    updated_at: datetime


class AgentDriveSignInModel(BaseModel):
    """Trang đăng nhập cần mở. OneDrive kèm mã để nhập; Google chuyển thẳng về server."""
    user_code: str = ""
    verification_uri: str
    expires_in: int
    interval: int  # số giây giữa hai lần hỏi sign-in/poll


class AgentDriveSignInStatusModel(BaseModel):
    pending: bool
    drive: AgentDriveModel


class AgentDriveCheckRequestModel(BaseModel):
    url: str = Field(..., min_length=1, max_length=2000)


class AgentDriveCheckModel(BaseModel):
    name: str
    is_folder: bool
    n_items: int | None = None  # thư mục: số mục con
    n_characters: int | None = None  # file: số ký tự đọc được


class AgentDriveReadModel(BaseModel):
    """Một lần agent đọc drive trong lúc trả lời. Không lưu nội dung file."""
    id: str
    drive_id: str
    drive_name: str
    url: str
    path: str = ""
    name: str = ""  # tên file / thư mục đã mở
    ok: bool
    error: str | None = None
    detail: str = ""  # "characters 0-15000 of 20000" hoặc "3 items"
    items: list[str] = Field(default_factory=list)  # thư mục: tên các mục
    truncated: bool = False
    elapsed_ms: float = 0.0
