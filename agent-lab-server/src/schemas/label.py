"""Label: nhãn người dùng đặt để lọc agent."""
from datetime import datetime

from pydantic import BaseModel, Field


class AgentLabelInputModel(BaseModel):
    title: str = Field(..., min_length=1, max_length=40)


class AgentLabelRefModel(BaseModel):
    """Label gắn trên một agent."""

    id: str = Field(description="Đọc được, sinh từ title lúc tạo rồi giữ nguyên: used_to_score")
    title: str


class AgentLabelModel(AgentLabelRefModel):
    n_agents: int
    created_at: datetime
