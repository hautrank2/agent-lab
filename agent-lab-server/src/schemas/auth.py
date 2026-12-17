"""Xác thực: tài khoản đăng nhập studio, phiên (token) và đổi mật khẩu."""
from datetime import datetime

from pydantic import BaseModel, Field


class AgentUserModel(BaseModel):
    """Tài khoản đang đăng nhập (không bao giờ kèm mật khẩu)."""
    id: str
    username: str
    created_at: datetime
    password_changed_at: datetime | None = None


class AgentLoginRequestModel(BaseModel):
    username: str = Field(..., min_length=1, max_length=64)
    password: str = Field(..., min_length=1, max_length=256)


class AgentLoginResultModel(BaseModel):
    """Token gửi kèm mọi request sau đó: header `Authorization: Bearer <token>`."""
    token: str
    expires_at: datetime
    user: AgentUserModel


class AgentPasswordChangeModel(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=256)
    new_password: str = Field(
        ...,
        min_length=8,
        max_length=256,
        description="Tối thiểu 8 ký tự, có chữ hoa, chữ thường và chữ số",
    )


class AgentSessionDto(BaseModel):
    """Phiên đã xác thực của một request: tài khoản + hash token (để đăng xuất)."""
    user: AgentUserModel
    token_hash: str
