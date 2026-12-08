"""Số liệu hiệu suất từ các lượt trả lời Q&A đã lưu."""

from datetime import datetime

from pydantic import BaseModel


class AgentPerformanceStatsModel(BaseModel):
    requests: int = 0
    completed: int = 0
    errors: int = 0
    stopped: int = 0
    samples: int = 0
    avg_total_ms: float | None = None
    avg_llm_ms: float | None = None
    retrieval_samples: int = 0
    avg_retrieval_ms: float | None = None
    source_samples: int = 0
    source_errors: int = 0
    avg_source_ms: float | None = None


class AgentPerformanceRowModel(BaseModel):
    provider: str
    model: str
    category: str
    stats: AgentPerformanceStatsModel


class AgentDashboardModel(BaseModel):
    generated_at: datetime
    days: int
    knowledge_bases: int
    data_sources: int
    agents: int
    models: list[str]
    summary: AgentPerformanceStatsModel
    by_model: list[AgentPerformanceRowModel]
    by_knowledge_type: list[AgentPerformanceRowModel]
    by_source_type: list[AgentPerformanceRowModel]
