"""Paginated inspection of actual intermediate ingestion outputs."""

from schemas import (
    AgentProcessingArtifactKindType,
    AgentProcessingArtifactModel,
    AgentProcessingDataModel,
)
from service import db as agent_db
from service import kb as agent_kb


def processing_data(
    doc_id: str,
    kind: AgentProcessingArtifactKindType,
    offset: int = 0,
    limit: int = 5,
) -> AgentProcessingDataModel:
    """Return complete section/chunk text or full vectors from the current run."""
    doc = agent_kb.get_document(doc_id)
    items: list[AgentProcessingArtifactModel] = []
    total = 0
    if doc.processing_run_id:
        collection = agent_db.get_db().ingestion_artifacts
        query = {
            "document_id": agent_db.oid(doc_id, "Document"),
            "run_id": doc.processing_run_id,
            "kind": kind,
        }
        if kind == "vectors":
            query["vector"] = {"$exists": True}
        total = collection.count_documents(query)
        projection = {"_id": 0} if kind == "vectors" else {"_id": 0, "vector": 0}
        for record in collection.find(query, projection).sort("index", 1).skip(offset).limit(limit):
            items.append(AgentProcessingArtifactModel.model_validate(record))
    return AgentProcessingDataModel(
        document_id=doc_id, run_id=doc.processing_run_id, kind=kind,
        offset=offset, limit=limit, total=total, items=items,
    )
