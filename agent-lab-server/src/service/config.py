"""Cấu hình tĩnh (model embedding, provider LLM, giới hạn upload) và số liệu tổng quan."""

from schemas import (
    AgentConfigModel,
    AgentDocumentStatusEnum,
    AgentEmbeddingInfoModel,
    AgentEmbeddingModelEnum,
    AgentOverviewCountsModel,
    AgentOverviewModel,
)
from service import data_sources as agent_data_sources
from service import db as agent_db
from service import drives as agent_drives
from service.ingestion import extract as agent_extract
from service.ingestion import embedding as agent_embedding
from service import kb as agent_kb
from service import llm as agent_llm
from service import profiles as agent_profiles


def config() -> AgentConfigModel:
    """Cấu hình công khai cho studio, không trả API key."""
    return AgentConfigModel(
        embeddings=[
            AgentEmbeddingInfoModel(
                name=model,
                repo=spec.repo,
                dim=spec.dim,
                note=spec.note,
                loaded=agent_embedding.is_loaded(model),
            )
            for model, spec in agent_embedding.EMBEDDING_SPECS.items()
            if model == AgentEmbeddingModelEnum.gemini
        ],
        providers=agent_llm.provider_infos(),
        database=agent_db.status(),
        default_system_prompt=agent_profiles.DEFAULT_SYSTEM_PROMPT,
        prompt_presets=agent_profiles.PROMPT_PRESETS,
        max_files=agent_kb.MAX_FILES,
        max_file_mb=agent_kb.MAX_FILE_MB,
        supported_exts=sorted(agent_extract.SUPPORTED_EXTS),
        data_sources_enabled=agent_data_sources.enabled(),
        drives_enabled=agent_drives.enabled(),
    )


def overview() -> AgentOverviewModel:
    """Trạng thái database và thống kê các thực thể của studio."""
    database = agent_db.status()
    if not database.connected:
        return AgentOverviewModel(database=database, counts=None)
    db = agent_db.get_db()
    return AgentOverviewModel(
        database=database,
        counts=AgentOverviewCountsModel(
            knowledge_bases=db.knowledge_bases.count_documents({}),
            documents=db.documents.count_documents({}),
            documents_ready=db.documents.count_documents(
                {"status": AgentDocumentStatusEnum.ready.value}
            ),
            chunks=db.chunks.count_documents({}),
            agents=db.agents.count_documents({}),
            conversations=db.conversations.count_documents({}),
            messages=db.messages.count_documents({}),
        ),
    )
