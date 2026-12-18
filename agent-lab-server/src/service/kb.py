"""Knowledge base và tài liệu: CRUD, upload, xử lý lại, xem chunk, thử Retrieval.

Một knowledge base (kho) cố định model embedding + cách chia chunk cho mọi tài
liệu bên trong — vector của các model khác nhau không so sánh được với nhau.
Đổi các tham số này thì mọi tài liệu được xử lý lại.
"""

import hashlib
from pathlib import Path

from bson import ObjectId
from pymongo.errors import DuplicateKeyError

from schemas import (
    AgentOwnerScopeEnum,
    AgentChunkInfoModel,
    AgentChunkVectorFullModel,
    AgentChunkVectorModel,
    AgentDocumentChunksModel,
    AgentDocumentFileDto,
    AgentDocumentPreviewModel,
    AgentDocumentPipelineModel,
    AgentDocumentVectorsModel,
    AgentEmbeddingModelEnum,
    AgentSectionInfoModel,
    AgentDocumentModel,
    AgentDocumentStatusEnum,
    AgentKnowledgeBaseCreateModel,
    AgentKnowledgeBaseModel,
    AgentKnowledgeBaseUpdateModel,
    AgentKnowledgeBaseUpdateResultModel,
    AgentRetrievalModel,
    AgentSearchRequestModel,
    AgentUploadResultModel,
    AgentUploadSkipModel,
)
from service import auth as agent_auth
from service import db as agent_db
from service.ingestion import embedding as agent_embedding
from service.ingestion import extract as agent_extract
from service.ingestion import preview as agent_preview
from service.ingestion import pipeline as agent_pipeline
from service import storage as agent_storage
from service.rag import retrieval as agent_retrieval

MAX_FILES = 20
MAX_FILE_MB = 20
MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024

CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/markdown; charset=utf-8",
}

VECTOR_FULL_DECIMALS = 5      # làm tròn khi trả vector đầy đủ để response nhẹ hơn
VECTOR_PREVIEW_DIMS = 32       # số chiều đầu của vector gửi cho trình xem chunk
SECTION_PREVIEW_CHARS = 400    # số ký tự đầu mỗi section sau bước tách chữ

REPROCESS_FIELDS = ("embedding_model", "chunk_size", "chunk_overlap")


def _check_chunking(chunk_size: int, chunk_overlap: int) -> None:
    if chunk_overlap * 2 > chunk_size:
        raise ValueError("chunk_overlap must be at most half of chunk_size")


# ======================= Chuyển bản ghi → model =======================


def document_model(doc: dict) -> AgentDocumentModel:
    """Bản ghi tài liệu → model trả client."""
    return AgentDocumentModel(
        id=str(doc["_id"]),
        kb_id=str(doc["kb_id"]),
        filename=doc["filename"],
        ext=doc["ext"],
        size=doc["size"],
        content_hash=doc["content_hash"],
        status=doc["status"],
        error=doc.get("error"),
        n_pages=doc.get("n_pages"),
        n_chars=doc.get("n_chars", 0),
        n_chunks=doc.get("n_chunks", 0),
        embedding_model=doc.get("embedding_model"),
        chunk_size=doc.get("chunk_size"),
        chunk_overlap=doc.get("chunk_overlap"),
        processing_ms=doc.get("processing_ms"),
        processing_steps=doc.get("processing_steps", []),
        processing_run_id=doc.get("processing_run_id"),
        source=doc.get("source", "upload"),
        source_url=doc.get("source_url"),
        last_synced_at=doc.get("last_synced_at"),
        last_sync_error=doc.get("last_sync_error"),
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _kb_stats(kb_ids: list[ObjectId]) -> dict[ObjectId, dict]:
    """Số tài liệu / số sẵn sàng / số chunk của mỗi kho (một truy vấn cho tất cả)."""
    stats = {kb_id: {"n_documents": 0, "n_ready": 0, "n_chunks": 0} for kb_id in kb_ids}
    cursor = agent_db.get_db().documents.find(
        {"kb_id": {"$in": kb_ids}}, {"kb_id": 1, "status": 1, "n_chunks": 1}
    )
    for doc in cursor:
        item = stats[doc["kb_id"]]
        item["n_documents"] += 1
        if doc["status"] == AgentDocumentStatusEnum.ready.value:
            item["n_ready"] += 1
            item["n_chunks"] += doc.get("n_chunks", 0)
    return stats


def _kb_model(kb: dict, stats: dict) -> AgentKnowledgeBaseModel:
    return AgentKnowledgeBaseModel(
        id=str(kb["_id"]),
        name=kb["name"],
        description=kb.get("description", ""),
        embedding_model=kb["embedding_model"],
        chunk_size=kb["chunk_size"],
        chunk_overlap=kb["chunk_overlap"],
        revision=kb.get("revision", 0),
        sync_hook_enabled=bool(kb.get("sync_hook_hash")),
        created_at=kb["created_at"],
        updated_at=kb["updated_at"],
        **agent_auth.owner_fields(kb),
        **stats,
    )


def get_kb_record(kb_id: str) -> dict:
    """Bản ghi kho nội bộ hoặc NotFoundError."""
    db = agent_db.get_db()
    return agent_db.find_or_404(
        db.knowledge_bases, agent_db.oid(kb_id, "Knowledge base"), "Knowledge base"
    )


def get_document_record(doc_id: str) -> dict:
    """Bản ghi tài liệu nội bộ hoặc NotFoundError."""
    db = agent_db.get_db()
    return agent_db.find_or_404(
        db.documents, agent_db.oid(doc_id, "Document"), "Document"
    )


# ======================= Knowledge base =======================


def list_kbs(scope: AgentOwnerScopeEnum) -> list[AgentKnowledgeBaseModel]:
    """Liệt kê kho (của tôi / tất cả) kèm thống kê tài liệu và chunk."""
    kbs = list(
        agent_db.get_db()
        .knowledge_bases.find(agent_auth.owner_query(scope))
        .sort("created_at", -1)
    )
    stats = _kb_stats([kb["_id"] for kb in kbs])
    return [_kb_model(kb, stats[kb["_id"]]) for kb in kbs]


def get_kb(kb_id: str) -> AgentKnowledgeBaseModel:
    """Đọc thông tin và thống kê của một kho."""
    kb = get_kb_record(kb_id)
    return _kb_model(kb, _kb_stats([kb["_id"]])[kb["_id"]])


def create_kb(body: AgentKnowledgeBaseCreateModel) -> AgentKnowledgeBaseModel:
    """Tạo kho với model embedding và cấu hình chunking."""
    _check_chunking(body.chunk_size, body.chunk_overlap)
    agent_embedding.get_spec(body.embedding_model)
    now = agent_db.now()
    record = {
        **body.model_dump(mode="json"),
        "name": body.name.strip(),
        "revision": 0,
        "owner_id": agent_auth.current_user_id(),
        "created_at": now,
        "updated_at": now,
    }
    result = agent_db.get_db().knowledge_bases.insert_one(record)
    return get_kb(str(result.inserted_id))


def update_kb(
    kb_id: str, body: AgentKnowledgeBaseUpdateModel
) -> AgentKnowledgeBaseUpdateResultModel:
    """Cập nhật kho và xếp lại tài liệu khi cấu hình xử lý đổi."""
    db = agent_db.get_db()
    kb = get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    changes = body.model_dump(mode="json", exclude_none=True)
    if "embedding_model" in changes:
        agent_embedding.get_spec(AgentEmbeddingModelEnum(changes["embedding_model"]))
    merged = {**kb, **changes}
    _check_chunking(merged["chunk_size"], merged["chunk_overlap"])

    reprocess = any(
        field in changes and changes[field] != kb[field] for field in REPROCESS_FIELDS
    )
    db.knowledge_bases.update_one(
        {"_id": kb["_id"]}, {"$set": {**changes, "updated_at": agent_db.now()}}
    )

    reindexed = 0
    if reprocess:
        # Vector cũ không còn khớp (khác model hoặc khác cách cắt) → xoá rồi xử lý lại từ file gốc.
        db.chunks.delete_many({"kb_id": kb["_id"]})
        doc_ids = [
            d["_id"] for d in db.documents.find({"kb_id": kb["_id"]}, {"_id": 1})
        ]
        db.documents.update_many(
            {"kb_id": kb["_id"]},
            {
                "$set": {
                    "status": AgentDocumentStatusEnum.queued.value,
                    "error": None,
                    "n_chunks": 0,
                    "processing_steps": [],
                    "processing_run_id": None,
                    "processing_ms": None,
                    "updated_at": agent_db.now(),
                }
            },
        )
        agent_pipeline.bump_revision(kb["_id"])
        for doc_id in doc_ids:
            agent_pipeline.enqueue(doc_id)
        reindexed = len(doc_ids)

    return AgentKnowledgeBaseUpdateResultModel(
        knowledge_base=get_kb(kb_id), reindexed=reindexed
    )


def delete_kb(kb_id: str) -> None:
    """Xoá kho, dữ liệu liên quan và gỡ tham chiếu trên agent."""
    db = agent_db.get_db()
    kb = get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    db.chunks.delete_many({"kb_id": kb["_id"]})
    db.documents.delete_many({"kb_id": kb["_id"]})
    db.ingestion_artifacts.delete_many({"kb_id": kb["_id"]})
    db.knowledge_bases.delete_one({"_id": kb["_id"]})
    db.agents.update_many({}, {"$pull": {"knowledge_base_ids": kb["_id"]}})
    agent_storage.delete_prefix(agent_storage.kb_prefix(kb["_id"]))
    agent_retrieval.invalidate(kb["_id"])


# ======================= Tài liệu =======================


def list_documents(kb_id: str) -> list[AgentDocumentModel]:
    """Liệt kê tài liệu và trạng thái xử lý của kho."""
    kb = get_kb_record(kb_id)
    cursor = (
        agent_db.get_db().documents.find({"kb_id": kb["_id"]}).sort("created_at", -1)
    )
    return [document_model(doc) for doc in cursor]


def get_document(doc_id: str) -> AgentDocumentModel:
    """Đọc trạng thái và tiến độ đã lưu, không tách lại file hoặc tải vector."""
    return document_model(get_document_record(doc_id))


def insert_document(kb: dict, filename: str, raw: bytes, **extra: object) -> dict:
    """
    Tạo bản ghi `queued`, lưu file gốc và xếp hàng xử lý nền (upload và tài liệu URL).

    Raises:
        DuplicateKeyError: kho đã có tài liệu cùng nội dung
    """
    db = agent_db.get_db()
    doc_id = ObjectId()
    now = agent_db.now()
    record = {
        "_id": doc_id,
        "kb_id": kb["_id"],
        "filename": filename,
        "ext": Path(filename).suffix.lower(),
        "size": len(raw),
        "content_hash": hashlib.sha256(raw).hexdigest(),
        "status": AgentDocumentStatusEnum.queued.value,
        "error": None,
        "n_pages": None,
        "n_chars": 0,
        "n_chunks": 0,
        "embedding_model": None,
        "chunk_size": None,
        "chunk_overlap": None,
        "processing_ms": None,
        "storage_key": None,
        "created_at": now,
        "updated_at": now,
        **extra,
    }
    db.documents.insert_one(record)
    key = agent_storage.make_key(kb["_id"], doc_id, record["ext"])
    try:
        agent_storage.save(key, raw)
    except Exception:
        # Không lưu được file gốc → bỏ bản ghi để không có tài liệu treo ở `queued`.
        db.documents.delete_one({"_id": doc_id})
        raise
    db.documents.update_one({"_id": doc_id}, {"$set": {"storage_key": key}})
    record["storage_key"] = key
    agent_pipeline.enqueue(doc_id)
    return record


def upload_documents(
    kb_id: str, files: list[tuple[str, bytes]]
) -> AgentUploadResultModel:
    """
    Nhận file, lưu file gốc + bản ghi `queued`, xếp hàng xử lý nền. Trả về ngay.

    File lỗi (định dạng lạ, rỗng, quá lớn, trùng nội dung trong kho) bị bỏ qua kèm lý do.
    """
    kb = get_kb_record(kb_id)
    agent_auth.require_owner(kb, "knowledge base")
    if len(files) > MAX_FILES:
        raise ValueError(f"Upload at most {MAX_FILES} files at once")

    accepted: list[AgentDocumentModel] = []
    skipped: list[AgentUploadSkipModel] = []
    for filename, raw in files:
        ext = Path(filename).suffix.lower()
        if ext not in agent_extract.SUPPORTED_EXTS:
            skipped.append(
                AgentUploadSkipModel(
                    filename=filename, reason=f"Unsupported file type {ext or '(none)'}"
                )
            )
            continue
        if not raw:
            skipped.append(AgentUploadSkipModel(filename=filename, reason="Empty file"))
            continue
        if len(raw) > MAX_FILE_BYTES:
            skipped.append(
                AgentUploadSkipModel(
                    filename=filename, reason=f"Larger than {MAX_FILE_MB}MB"
                )
            )
            continue

        try:
            record = insert_document(kb, filename, raw)
        except DuplicateKeyError:
            skipped.append(
                AgentUploadSkipModel(
                    filename=filename, reason="Already in this knowledge base"
                )
            )
            continue
        accepted.append(document_model(record))

    return AgentUploadResultModel(documents=accepted, skipped=skipped)


def document_chunks(doc_id: str) -> AgentDocumentChunksModel:
    """
    Các chunk đã tạo của một tài liệu, kèm cách tài liệu đi qua pipeline:
    file gốc lưu ở đâu → tách thành section nào → chunk (overlap) → vector.
    """
    doc = get_document_record(doc_id)

    # Bước 1 — file gốc: đọc lại để cho thấy các section sau khi tách chữ.
    key = doc.get("storage_key")
    raw: bytes | None = None
    if key:
        try:
            raw = agent_storage.read(key)
        except FileNotFoundError:
            raw = None
    sections: list[AgentSectionInfoModel] = []
    extract_error: str | None = None
    if raw is not None:
        try:
            for section in agent_extract.extract_sections(doc["filename"], raw):
                sections.append(
                    AgentSectionInfoModel(
                        page=section.page,
                        n_chars=len(section.text),
                        preview=section.text[:SECTION_PREVIEW_CHARS],
                    )
                )
        except ValueError as e:
            extract_error = str(e)
    else:
        extract_error = "Original file is missing from storage"

    # Bước 2 + 3 — chunk và vector đã lưu trong collection `chunks`.
    raw_chunks = list(
        agent_db.get_db().chunks.find({"document_id": doc["_id"]}).sort("index", 1)
    )
    overlap_limit = (doc.get("chunk_overlap") or 0) + 1
    chunks: list[AgentChunkInfoModel] = []
    for i, c in enumerate(raw_chunks):
        text = c["text"]
        # Overlap thực tế: số ký tự đầu chunk lặp lại đúng đuôi chunk trước
        # (cùng trang, dừng ở ranh giới từ).
        overlap = 0
        previous = raw_chunks[i - 1] if i > 0 else None
        if previous and previous.get("page") == c.get("page"):
            prev_text = previous["text"]
            for k in range(min(overlap_limit, len(prev_text), len(text)), 0, -1):
                at_boundary = k == len(text) or text[k].isspace()
                if at_boundary and prev_text.endswith(text[:k]):
                    overlap = k
                    break

        # Mỗi chunk chỉ có một vector (của model kho dùng lúc xử lý).
        vector = next(iter((c.get("vectors") or {}).values()), None)
        chunks.append(
            AgentChunkInfoModel(
                id=str(c["_id"]),
                index=c["index"],
                page=c.get("page"),
                n_chars=c.get("n_chars", len(text)),
                text=text,
                overlap_chars=overlap,
                vector=(
                    AgentChunkVectorModel(
                        dim=len(vector),
                        norm=round(sum(v * v for v in vector) ** 0.5, 4),
                        preview=[round(v, 4) for v in vector[:VECTOR_PREVIEW_DIMS]],
                    )
                    if vector
                    else None
                ),
            )
        )

    model_value = doc.get("embedding_model")
    spec = None
    vector_field = None
    if model_value:
        model = AgentEmbeddingModelEnum(model_value)
        spec = agent_embedding.EMBEDDING_SPECS[model]
        vector_field = agent_db.vector_path(model)
    return AgentDocumentChunksModel(
        document=document_model(doc),
        chunks=chunks,
        pipeline=AgentDocumentPipelineModel(
            storage_backend=agent_storage.backend_name(),
            storage_key=key,
            storage_location=agent_storage.location(key) if key else None,
            storage_exists=raw is not None,
            sections=sections,
            extract_error=extract_error,
            embedding_repo=spec.repo if spec else None,
            embedding_dim=spec.dim if spec else None,
            max_seq_length=spec.max_seq_length if spec else None,
            passage_prefix=spec.passage_prefix if spec else "",
            collection="chunks",
            vector_field=vector_field,
        ),
    )


def document_file(doc_id: str) -> AgentDocumentFileDto:
    """
    Đọc file gốc của tài liệu từ storage.

    Raises:
        NotFoundError: không có tài liệu, hoặc file gốc không còn trong storage
    """
    doc = get_document_record(doc_id)
    key = doc.get("storage_key")
    try:
        if not key:
            raise FileNotFoundError(doc_id)
        raw = agent_storage.read(key)
    except FileNotFoundError as e:
        raise agent_db.NotFoundError("Original file is missing from storage") from e
    return AgentDocumentFileDto(
        filename=doc["filename"],
        content_type=CONTENT_TYPES.get(doc["ext"], "application/octet-stream"),
        raw=raw,
    )


def document_preview(doc_id: str) -> AgentDocumentPreviewModel:
    """Bản xem trước file gốc (cấu trúc DOCX, các sheet XLSX, chữ TXT / MD)."""
    file = document_file(doc_id)
    return agent_preview.build_preview(file.filename, file.raw)


def document_vectors(doc_id: str) -> AgentDocumentVectorsModel:
    """Toàn bộ vector đã lưu của một tài liệu, theo thứ tự chunk."""
    doc = get_document_record(doc_id)
    model_value = doc.get("embedding_model")
    model = AgentEmbeddingModelEnum(model_value) if model_value else None
    cursor = (
        agent_db.get_db()
        .chunks.find(
            {"document_id": doc["_id"]}, {"index": 1, "page": 1, "vectors": 1}
        )
        .sort("index", 1)
    )
    chunks: list[AgentChunkVectorFullModel] = []
    for c in cursor:
        vector = next(iter((c.get("vectors") or {}).values()), None) or []
        chunks.append(
            AgentChunkVectorFullModel(
                index=c["index"],
                page=c.get("page"),
                vector=[round(v, VECTOR_FULL_DECIMALS) for v in vector],
            )
        )
    return AgentDocumentVectorsModel(
        document_id=str(doc["_id"]),
        embedding_model=model,
        dim=len(chunks[0].vector) if chunks else 0,
        vector_field=agent_db.vector_path(model) if model else None,
        chunks=chunks,
    )


def reindex_document(doc_id: str) -> AgentDocumentModel:
    """Xử lý lại một tài liệu từ file gốc với cấu hình hiện tại của kho."""
    db = agent_db.get_db()
    doc = get_document_record(doc_id)
    agent_auth.require_owner(get_kb_record(str(doc["kb_id"])), "knowledge base")
    if doc["status"] in (
        AgentDocumentStatusEnum.queued.value,
        AgentDocumentStatusEnum.processing.value,
    ):
        raise ValueError("Document is already being processed")
    db.chunks.delete_many({"document_id": doc["_id"]})
    db.documents.update_one(
        {"_id": doc["_id"]},
        {
            "$set": {
                "status": AgentDocumentStatusEnum.queued.value,
                "error": None,
                "n_chunks": 0,
                "processing_steps": [],
                "processing_run_id": None,
                "processing_ms": None,
                "updated_at": agent_db.now(),
            }
        },
    )
    agent_pipeline.bump_revision(doc["kb_id"])
    agent_pipeline.enqueue(doc["_id"])
    return document_model(get_document_record(doc_id))


def delete_document(doc_id: str) -> None:
    """Xoá tài liệu, file gốc và chunk, cập nhật revision kho."""
    db = agent_db.get_db()
    doc = get_document_record(doc_id)
    agent_auth.require_owner(get_kb_record(str(doc["kb_id"])), "knowledge base")
    db.documents.delete_one({"_id": doc["_id"]})
    db.chunks.delete_many({"document_id": doc["_id"]})
    db.ingestion_artifacts.delete_many({"document_id": doc["_id"]})
    agent_storage.delete(doc.get("storage_key"))
    agent_pipeline.bump_revision(doc["kb_id"])


# ======================= Thử Retrieval =======================


def search_kb(kb_id: str, body: AgentSearchRequestModel) -> AgentRetrievalModel:
    """Tìm chunk liên quan trong một kho, không gọi LLM."""
    kb = get_kb_record(kb_id)
    return agent_retrieval.search(
        agent_db.get_db(), [kb], body.query, body.top_k, body.min_score
    )
