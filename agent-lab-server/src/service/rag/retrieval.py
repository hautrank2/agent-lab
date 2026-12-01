"""Retrieval: tìm các chunk gần nghĩa nhất với câu hỏi trong một hoặc nhiều kho.

Hai chế độ (biến AGENT_VECTOR_SEARCH):

- `local` (mặc định, chạy với mọi MongoDB): tải toàn bộ vector của kho về RAM một
  lần thành ma trận numpy, cache theo `revision` của kho (revision tăng mỗi khi
  chunk của kho thay đổi). Mỗi câu hỏi chỉ còn một phép nhân ma trận — brute-force,
  chính xác tuyệt đối, đủ nhanh tới vài trăm nghìn chunk.
- `atlas`: để MongoDB Atlas tìm bằng `$vectorSearch` (index HNSW, xấp xỉ) — cần tạo
  Vector Search index trước, xem scripts/create_atlas_vector_indexes.py. Dữ liệu
  không phải tải về server Python.

Các kho dùng model embedding khác nhau thì câu hỏi được embedding riêng cho từng
model. Điểm cosine của 2 model khác thang đo nên trộn chung chỉ mang tính tham khảo.
"""

import threading
import time
from collections import defaultdict

import numpy as np
from bson import ObjectId
from pymongo.database import Database

from schemas import (
    AgentChunkHitModel,
    AgentEmbeddingModelEnum,
    AgentKbIndexDto,
    AgentRetrievalModel,
    AgentVectorSearchModeEnum,
)
from service.rag import clock as agent_clock
from service import db as agent_db
from service.ingestion import embedding as agent_embedding

_lock = threading.Lock()
_cache: dict[str, AgentKbIndexDto] = {}


def invalidate(kb_id: ObjectId) -> None:
    """Xoá cache vector của kho sau khi dữ liệu thay đổi."""
    with _lock:
        _cache.pop(str(kb_id), None)


def _ms(started: float) -> float:
    return (time.perf_counter() - started) * 1000


def search(
    db: Database, kbs: list[dict], query: str, top_k: int, min_score: float
) -> AgentRetrievalModel:
    """
    Tìm top-k chunk trên các kho, lọc theo `min_score`, xếp theo cosine giảm dần.

    Args:
        db (Database): database agent
        kbs (list[dict]): bản ghi knowledge_bases (cần _id, name, embedding_model, revision)
        query (str): câu hỏi
        top_k (int): số chunk lấy ra
        min_score (float): ngưỡng cosine tối thiểu

    Returns:
        AgentRetrievalModel: hits kèm thời gian từng bước
    """
    started = time.perf_counter()
    mode = agent_db.vector_mode()
    by_model: dict[AgentEmbeddingModelEnum, list[dict]] = defaultdict(list)
    for kb in kbs:
        by_model[AgentEmbeddingModelEnum(kb["embedding_model"])].append(kb)

    candidates: list[tuple[float, ObjectId, dict]] = []
    embed_ms = 0.0
    search_ms = 0.0
    n_chunks = 0
    for model, group in by_model.items():
        step = time.perf_counter()
        vector = agent_embedding.embed_query(
            agent_clock.expand_relative_dates(query), model
        )
        embed_ms += _ms(step)

        step = time.perf_counter()
        if mode == AgentVectorSearchModeEnum.atlas:
            kb_by_id = {kb["_id"]: kb for kb in group}
            pipeline = [
                {
                    "$vectorSearch": {
                        "index": agent_db.atlas_index_name(model),
                        "path": agent_db.vector_path(model),
                        "queryVector": vector.tolist(),
                        "numCandidates": max(100, top_k * 20),
                        "limit": top_k,
                        "filter": {"kb_id": {"$in": list(kb_by_id)}},
                    }
                },
                {
                    "$project": {
                        "_id": 1,
                        "kb_id": 1,
                        "score": {"$meta": "vectorSearchScore"},
                    }
                },
            ]
            # Atlas trả (1 + cosine) / 2; đổi về cosine trước khi trộn điểm.
            candidates.extend(
                (2 * row["score"] - 1, row["_id"], kb_by_id[row["kb_id"]])
                for row in db.chunks.aggregate(pipeline)
            )
        else:
            for kb in group:
                key = str(kb["_id"])
                revision = kb.get("revision", 0)
                with _lock:
                    index = _cache.get(key)
                # Chỉ tải lại ma trận khi kho có revision mới.
                if index is None or index.revision != revision:
                    vector_key = agent_db.vector_key(model)
                    chunk_ids: list[ObjectId] = []
                    rows: list[list[float]] = []
                    cursor = db.chunks.find(
                        {"kb_id": kb["_id"], "embedding_model": model.value},
                        {"_id": 1, agent_db.vector_path(model): 1},
                    )
                    for chunk in cursor:
                        chunk_vector = chunk.get("vectors", {}).get(vector_key)
                        if chunk_vector:
                            chunk_ids.append(chunk["_id"])
                            rows.append(chunk_vector)
                    dim = agent_embedding.EMBEDDING_SPECS[model].dim
                    matrix = (
                        np.asarray(rows, dtype=np.float32)
                        if rows
                        else np.zeros((0, dim), np.float32)
                    )
                    index = AgentKbIndexDto(revision, matrix, chunk_ids)
                    with _lock:
                        _cache[key] = index
                n_chunks += len(index.chunk_ids)
                if not index.chunk_ids:
                    continue
                # Vector đã chuẩn hoá nên tích vô hướng chính là cosine.
                scores = index.matrix @ vector
                k = min(top_k, len(scores))
                top = np.argpartition(-scores, k - 1)[:k]
                candidates.extend(
                    (float(scores[row]), index.chunk_ids[row], kb) for row in top
                )
        search_ms += _ms(step)

    candidates.sort(key=lambda item: item[0], reverse=True)
    candidates = [c for c in candidates if c[0] >= min_score][:top_k]

    # Chỉ đọc nội dung của các chunk thắng cuộc — vector không cần gửi về.
    chunk_docs = {
        doc["_id"]: doc
        for doc in db.chunks.find(
            {"_id": {"$in": [c[1] for c in candidates]}}, {"vectors": 0}
        )
    }
    filenames = {
        doc["_id"]: doc["filename"]
        for doc in db.documents.find(
            {"_id": {"$in": list({d["document_id"] for d in chunk_docs.values()})}},
            {"filename": 1},
        )
    }

    hits: list[AgentChunkHitModel] = []
    for score, chunk_id, kb in candidates:
        chunk = chunk_docs.get(chunk_id)
        if chunk is None:  # chunk vừa bị xoá giữa 2 bước
            continue
        hits.append(
            AgentChunkHitModel(
                rank=len(hits) + 1,
                kb_id=str(kb["_id"]),
                kb_name=kb["name"],
                document_id=str(chunk["document_id"]),
                filename=filenames.get(chunk["document_id"], "?"),
                chunk_id=str(chunk_id),
                chunk_index=chunk["index"],
                page=chunk.get("page"),
                text=chunk["text"],
                score=round(score, 4),
            )
        )

    return AgentRetrievalModel(
        mode=mode,
        models=list(by_model),
        n_chunks=n_chunks,
        embed_ms=round(embed_ms, 1),
        search_ms=round(search_ms, 1),
        elapsed_ms=round(_ms(started), 1),
        hits=hits,
    )
