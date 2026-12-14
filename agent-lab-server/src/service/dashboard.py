"""Tổng hợp thời gian thực tế; không lấy trung bình của các trung bình."""

from datetime import timedelta
import math

from schemas import (
    AgentDashboardModel,
    AgentPerformanceRowModel,
    AgentPerformanceStatsModel,
)
from service import db as agent_db


def _duration(value: object) -> float | None:
    if isinstance(value, (int, float)) and not isinstance(value, bool):
        return float(value) if math.isfinite(value) and value >= 0 else None
    return None


class _Stats:
    def __init__(self) -> None:
        self.counts = AgentPerformanceStatsModel()
        self.total_ms = 0.0
        self.llm_ms = 0.0
        self.retrieval_ms = 0.0
        self.source_ms = 0.0

    def add(self, message: dict) -> None:
        stats = self.counts
        stats.requests += 1
        status = message.get("status", "done")
        if status == "error":
            stats.errors += 1
        elif status == "stopped":
            stats.stopped += 1
        else:
            stats.completed += 1
        meta = message.get("meta") or {}
        retrieval = meta.get("retrieval")
        retrieval_ms = _duration(retrieval.get("elapsed_ms")) if retrieval else 0.0
        llm_ms = _duration(meta.get("llm_ms"))
        # llm_ms đã bao gồm vòng gọi tool: không cộng source_ms lần nữa.
        if status == "done" and llm_ms is not None and retrieval_ms is not None:
            stats.samples += 1
            self.llm_ms += llm_ms
            self.total_ms += llm_ms + retrieval_ms
        if status == "done" and retrieval and retrieval_ms is not None:
            stats.retrieval_samples += 1
            self.retrieval_ms += retrieval_ms

    def add_source(self, call: dict) -> None:
        elapsed = _duration(call.get("elapsed_ms"))
        if not call.get("ok", False):
            self.counts.source_errors += 1
        elif elapsed is not None:
            self.counts.source_samples += 1
            self.source_ms += elapsed

    def result(self) -> AgentPerformanceStatsModel:
        stats = self.counts.model_copy()
        if stats.samples:
            stats.avg_total_ms = round(self.total_ms / stats.samples, 1)
            stats.avg_llm_ms = round(self.llm_ms / stats.samples, 1)
        if stats.retrieval_samples:
            stats.avg_retrieval_ms = round(
                self.retrieval_ms / stats.retrieval_samples, 1
            )
        if stats.source_samples:
            stats.avg_source_ms = round(self.source_ms / stats.source_samples, 1)
        return stats


def dashboard(days: int, model: str) -> AgentDashboardModel:
    """Tổng Q&A theo model, loại embedding và loại database; không trả prompt/URI."""
    db = agent_db.get_db()
    now = agent_db.now()
    query: dict = {"role": "assistant"}
    if days:
        query["created_at"] = {"$gte": now - timedelta(days=days)}
    projection = {
        "status": 1,
        "meta.provider": 1,
        "meta.model": 1,
        "meta.llm_ms": 1,
        "meta.retrieval.models": 1,
        "meta.retrieval.elapsed_ms": 1,
        "meta.tool_calls.ok": 1,
        "meta.tool_calls.source_type": 1,
        "meta.tool_calls.elapsed_ms": 1,
    }
    total = _Stats()
    groups: dict[str, dict[tuple[str, str, str], _Stats]] = {
        "model": {},
        "knowledge": {},
        "source": {},
    }
    models: set[str] = set()
    for message in db.messages.find(query, projection):
        meta = message.get("meta") or {}
        provider = meta.get("provider") or "unknown"
        name = meta.get("model") or "unknown"
        identity = f"{provider}/{name}"
        models.add(identity)
        if model and identity != model:
            continue
        total.add(message)
        model_stats = groups["model"].setdefault(
            (provider, name, "all"), _Stats()
        )
        model_stats.add(message)
        retrieval = meta.get("retrieval")
        if retrieval:
            # Retrieval đo chung cho cả tập kho; giữ tổ hợp model để tránh
            # gán toàn bộ thời gian cho từng model khi chạy nhiều loại kho.
            category = (
                " + ".join(sorted(set(retrieval.get("models") or []))) or "unknown"
            )
            groups["knowledge"].setdefault(
                (provider, name, category), _Stats()
            ).add(message)
        calls_by_type: dict[str, list[dict]] = {}
        for call in meta.get("tool_calls") or []:
            # Lượt gọi tool search_cv cũ (trước khi Hugging Face thành data source) không có source_type.
            category = call.get("source_type") or (
                "huggingface" if call.get("source_id") == "huggingface" else "unknown"
            )
            calls_by_type.setdefault(category, []).append(call)
            total.add_source(call)
            model_stats.add_source(call)
        for category, calls in calls_by_type.items():
            source_stats = groups["source"].setdefault(
                (provider, name, category), _Stats()
            )
            source_stats.add(message)
            for call in calls:
                source_stats.add_source(call)

    rows: dict[str, list[AgentPerformanceRowModel]] = {}
    for dimension, buckets in groups.items():
        rows[dimension] = [
            AgentPerformanceRowModel(
                provider=provider, model=name, category=category, stats=stats.result()
            )
            for (provider, name, category), stats in sorted(buckets.items())
        ]
    return AgentDashboardModel(
        generated_at=now,
        days=days,
        knowledge_bases=db.knowledge_bases.count_documents({}),
        data_sources=db.data_sources.count_documents({}),
        agents=db.agents.count_documents({}),
        models=sorted(models),
        summary=total.result(),
        by_model=rows["model"],
        by_knowledge_type=rows["knowledge"],
        by_source_type=rows["source"],
    )
