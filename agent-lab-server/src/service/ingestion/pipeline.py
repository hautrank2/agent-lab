"""Hàng đợi xử lý tài liệu nền: tách chữ → chia chunk → embedding → ghi chunk vào MongoDB.

Upload chỉ lưu file gốc + một bản ghi `queued` rồi trả về ngay; việc nặng chạy ở
một worker thread riêng (một tài liệu một lúc, để không tranh CPU với request
khác). Client hỏi lại danh sách tài liệu để thấy trạng thái đổi
queued → processing → ready | error. Server khởi động lại giữa chừng thì tài liệu
dang dở được xếp hàng lại ở lần kết nối DB đầu tiên.

File gốc được đọc qua `service.storage` (ổ đĩa server hoặc Cloudflare R2) theo
`storage_key` của tài liệu, để có thể xử lý lại khi đổi model embedding / cách chia chunk.
"""

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from typing import Literal

import numpy as np
from bson import ObjectId
from pymongo import ReturnDocument

from schemas import (
    AgentDocumentStatusEnum,
    AgentEmbeddingModelEnum,
    AgentIngestionStepModel,
)
from service import db as agent_db
from service.ingestion import extract as agent_extract
from service.ingestion import chunking as agent_chunking
from service.ingestion import embedding as agent_embedding
from service import storage as agent_storage

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="agent-ingest")


def _update_step(
    doc_id: ObjectId,
    steps: list[AgentIngestionStepModel],
    step_id: str,
    status: Literal["running", "complete", "error"],
    *,
    detail: str | None = None,
    output: str | None = None,
    preview: str | None = None,
    completed_units: int | None = None,
    total_units: int | None = None,
) -> None:
    step = next(s for s in steps if s.id == step_id)
    now = agent_db.now()
    step.status = status
    if step.started_at is None:
        step.started_at = now
    if status != "running":
        step.completed_at = now
        step.elapsed_ms = round((now - step.started_at).total_seconds() * 1000, 1)
    if detail is not None:
        step.detail = detail
    step.output = output
    step.preview = preview
    step.completed_units = completed_units
    step.total_units = total_units
    agent_db.get_db().documents.update_one(
        {"_id": doc_id, "status": AgentDocumentStatusEnum.processing.value},
        {"$set": {"processing_steps": [s.model_dump() for s in steps], "updated_at": now}},
    )


# ======================= Hàng đợi =======================


def bump_revision(kb_id: ObjectId) -> None:
    """Tập chunk của kho vừa đổi → cache vector (chế độ local) sẽ tải lại."""
    agent_db.get_db().knowledge_bases.update_one(
        {"_id": kb_id},
        {"$inc": {"revision": 1}, "$set": {"updated_at": agent_db.now()}},
    )


def enqueue(doc_id: ObjectId) -> None:
    """Gửi tài liệu vào worker xử lý nền."""
    _executor.submit(_process_safe, doc_id)


def requeue_pending() -> None:
    """Tài liệu đang dở khi server tắt → xếp hàng lại."""
    try:
        db = agent_db.get_db()
        db.documents.update_many(
            {"status": AgentDocumentStatusEnum.processing.value},
            {"$set": {
                "status": AgentDocumentStatusEnum.queued.value,
                "processing_steps": [],
                "processing_run_id": None,
                "processing_ms": None,
            }},
        )
        for doc in db.documents.find(
            {"status": AgentDocumentStatusEnum.queued.value}, {"_id": 1}
        ):
            enqueue(doc["_id"])
    except Exception:
        logger.exception("Cannot requeue pending documents")


agent_db.register_on_connect(requeue_pending)


def _process_safe(doc_id: ObjectId) -> None:
    steps: list[AgentIngestionStepModel] = []
    try:
        db = agent_db.get_db()
        run_id = str(ObjectId())
        # Nhận việc một cách nguyên tử: chỉ tài liệu còn `queued` mới được xử lý (tránh chạy 2 lần).
        doc = db.documents.find_one_and_update(
            {"_id": doc_id, "status": AgentDocumentStatusEnum.queued.value},
            {
                "$set": {
                    "status": AgentDocumentStatusEnum.processing.value,
                    "error": None,
                    "processing_run_id": run_id,
                    "updated_at": agent_db.now(),
                }
            },
            return_document=ReturnDocument.AFTER,
        )
        if doc is None:
            return
        db.ingestion_artifacts.delete_many({"document_id": doc_id})
        kb = db.knowledge_bases.find_one({"_id": doc["kb_id"]})
        if kb is None:
            raise ValueError("Knowledge base no longer exists")

        started = time.perf_counter()
        model = AgentEmbeddingModelEnum(kb["embedding_model"])
        spec = agent_embedding.EMBEDDING_SPECS[model]
        steps = [
            AgentIngestionStepModel(
                id="read", title="Read original file",
                detail="Read the uploaded file from storage. The original file is preserved.",
            ),
            AgentIngestionStepModel(
                id="extract", title="Extract text",
                detail="Parse the file into text sections and normalize whitespace and Unicode.",
            ),
            AgentIngestionStepModel(
                id="chunk", title="Split into chunks",
                detail=(f"Split along paragraph, sentence and word boundaries. "
                        f"Target: {kb['chunk_size']} characters; overlap: {kb['chunk_overlap']} characters."),
            ),
            AgentIngestionStepModel(
                id="embed", title="Generate embeddings",
                detail=f"Encode each chunk with {spec.repo} into a {spec.dim}-dimensional, L2-normalized vector.",
            ),
            AgentIngestionStepModel(
                id="store", title="Save chunks and vectors",
                detail="Store each chunk with its text, source reference and vector for retrieval.",
            ),
        ]
        _update_step(doc_id, steps, "read", "running")
        raw = agent_storage.read(doc["storage_key"])
        _update_step(
            doc_id, steps, "read", "complete",
            output=f"Original file loaded: {len(raw):,} bytes ({doc['ext'].lstrip('.').upper()}).",
        )

        _update_step(doc_id, steps, "extract", "running")
        sections = agent_extract.extract_sections(doc["filename"], raw)
        n_chars = sum(len(s.text) for s in sections)
        if not n_chars:
            raise ValueError("No extractable text found in this document")
        db.ingestion_artifacts.insert_many([
            {
                "document_id": doc_id, "kb_id": doc["kb_id"], "run_id": run_id,
                "kind": "sections", "index": i, "page": section.page,
                "text": section.text, "n_chars": len(section.text),
            }
            for i, section in enumerate(sections)
        ])
        _update_step(
            doc_id, steps, "extract", "complete",
            output=f"{len(sections):,} text sections containing {n_chars:,} characters.",
            preview="\n\n".join(s.text[:400] for s in sections[:2])[:500],
        )

        _update_step(doc_id, steps, "chunk", "running")
        chunks = agent_chunking.chunk_sections(
            sections, kb["chunk_size"], kb["chunk_overlap"]
        )
        if not chunks:
            raise ValueError("No chunks could be created from the extracted text")
        chunk_records = []
        for i, chunk in enumerate(chunks):
            overlap = 0
            previous = chunks[i - 1] if i else None
            if previous and previous.page == chunk.page:
                for length in range(min(kb["chunk_overlap"] + 1, len(previous.text), len(chunk.text)), 0, -1):
                    if (length == len(chunk.text) or chunk.text[length].isspace()) and previous.text.endswith(chunk.text[:length]):
                        overlap = length
                        break
            chunk_records.append({
                "document_id": doc_id, "kb_id": doc["kb_id"], "run_id": run_id,
                "kind": "chunks", "index": i, "page": chunk.page,
                "text": chunk.text, "n_chars": len(chunk.text), "overlap_chars": overlap,
            })
        db.ingestion_artifacts.insert_many(chunk_records)
        _update_step(
            doc_id, steps, "chunk", "complete",
            output=f"{len(chunks):,} chunks; average {round(sum(len(c.text) for c in chunks) / len(chunks)):,} characters per chunk.",
            preview=chunks[0].text[:500],
        )

        _update_step(
            doc_id, steps, "embed", "running",
            detail=(f"Loading {spec.repo} (first use may download model weights). "
                    f"Then encoding {len(chunks):,} chunks into {spec.dim}-dimensional vectors."),
            completed_units=0, total_units=len(chunks),
        )

        def embedding_progress(completed: int, total: int) -> None:
            _update_step(
                doc_id, steps, "embed", "running",
                detail=f"{spec.repo}: {completed:,} of {total:,} chunks encoded ({spec.dim} dimensions; L2-normalized).",
                completed_units=completed, total_units=total,
            )

        def embedding_batch(start: int, batch: np.ndarray) -> None:
            db.ingestion_artifacts.insert_many([
                {
                    **{key: value for key, value in chunk_records[start + offset].items() if key != "_id"},
                    "kind": "vectors", "vector": vector.tolist(),
                }
                for offset, vector in enumerate(batch)
            ])

        vectors = agent_embedding.embed_passages(
            [c.text for c in chunks], model, on_progress=embedding_progress,
            on_batch=embedding_batch,
        )
        if vectors.shape != (len(chunks), spec.dim):
            raise ValueError("Embedding output does not match the chunk count or vector dimensions")
        _update_step(
            doc_id, steps, "embed", "complete",
            output=f"{len(vectors):,} vectors × {spec.dim} dimensions. One L2-normalized vector per chunk.",
            preview=f"First vector, first 8 dimensions: {[round(float(v), 5) for v in vectors[0][:8]]}",
            completed_units=len(chunks), total_units=len(chunks),
        )

        _update_step(doc_id, steps, "store", "running")
        key = agent_db.vector_key(model)
        db.chunks.delete_many({"document_id": doc_id})
        if chunks:
            db.chunks.insert_many(
                [
                    {
                        "kb_id": doc["kb_id"],
                        "document_id": doc_id,
                        "index": i,
                        "page": chunk.page,
                        "text": chunk.text,
                        "n_chars": len(chunk.text),
                        "embedding_model": model.value,
                        "vectors": {key: vector.tolist()},
                    }
                    for i, (chunk, vector) in enumerate(zip(chunks, vectors))
                ]
            )

        bump_revision(doc["kb_id"])
        _update_step(
            doc_id, steps, "store", "complete",
            output=f"{len(chunks):,} chunk records saved with text, source references and vectors. Available for retrieval.",
        )
        pages = [s.page for s in sections if s.page is not None]
        result = db.documents.update_one(
            {"_id": doc_id},
            {
                "$set": {
                    "status": AgentDocumentStatusEnum.ready.value,
                    "error": None,
                    "n_pages": max(pages) if pages else None,
                    "n_chars": sum(len(s.text) for s in sections),
                    "n_chunks": len(chunks),
                    "embedding_model": model.value,
                    "chunk_size": kb["chunk_size"],
                    "chunk_overlap": kb["chunk_overlap"],
                    "processing_ms": round((time.perf_counter() - started) * 1000, 1),
                    "updated_at": agent_db.now(),
                }
            },
        )
        if result.matched_count == 0:
            # Tài liệu bị xoá trong lúc đang embedding → dọn chunk vừa ghi.
            db.chunks.delete_many({"document_id": doc_id})
            db.ingestion_artifacts.delete_many({"document_id": doc_id})
            bump_revision(doc["kb_id"])
    except Exception as e:
        logger.exception("Ingest failed for %s", doc_id)
        try:
            active_step = next((s for s in steps if s.status == "running"), None)
            if active_step is not None:
                _update_step(doc_id, steps, active_step.id, "error", detail=str(e)[:500])
            agent_db.get_db().documents.update_one(
                {"_id": doc_id},
                {
                    "$set": {
                        "status": AgentDocumentStatusEnum.error.value,
                        "error": str(e)[:500],
                        "updated_at": agent_db.now(),
                    }
                },
            )
        except Exception:
            logger.exception("Cannot mark %s as error", doc_id)
