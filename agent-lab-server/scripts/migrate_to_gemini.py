"""Chuyển mọi knowledge base từ model local cũ (bge-base-en, minilm) sang Gemini Embedding.

Với mỗi kho còn dùng model cũ: đổi `embedding_model` qua `update_kb` → xoá vector cũ,
xử lý lại mọi tài liệu từ file gốc. Tài liệu lỗi vì model local (kho đã là Gemini) cũng
và tài liệu lỗi Gemini tạm thời (quota 429, mạng)
được xử lý lại. Chạy lại an toàn: kho đã chuyển xong thì bỏ qua.

    .venv\\Scripts\\python scripts/migrate_to_gemini.py            # chuyển và chờ xử lý xong
    .venv\\Scripts\\python scripts/migrate_to_gemini.py --dry-run  # chỉ liệt kê

Cần GEMINI_API_KEY trong .env. Chế độ atlas: chạy create_atlas_vector_indexes.py trước.
"""
import argparse
import sys
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from schemas import (  # noqa: E402
    AgentDocumentStatusEnum,
    AgentEmbeddingModelEnum,
    AgentKnowledgeBaseUpdateModel,
)
from service import db as agent_db  # noqa: E402
from service import kb as agent_kb  # noqa: E402
from service.ingestion import embedding as agent_embedding  # noqa: E402

GEMINI = AgentEmbeddingModelEnum.gemini
# Lỗi có thể xử lý lại: model local cũ, hoặc Gemini tạm lỗi (quota / mạng).
RETRY_ERROR_MARK = "^(Local embeddings are no longer supported|Gemini embedding|Cannot reach Gemini)"
WAIT_TIMEOUT_S = 3600
PENDING = (AgentDocumentStatusEnum.queued.value, AgentDocumentStatusEnum.processing.value)


def main() -> None:
    """Chuyển kho, xếp lại tài liệu lỗi, chờ xử lý xong rồi in kết quả."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--dry-run", action="store_true", help="only list what would change")
    args = parser.parse_args()

    db = agent_db.get_db()
    old_kbs = list(db.knowledge_bases.find({"embedding_model": {"$ne": GEMINI.value}}))
    failed_docs = list(db.documents.find({
        "status": AgentDocumentStatusEnum.error.value,
        "error": {"$regex": RETRY_ERROR_MARK},
        "kb_id": {"$nin": [kb["_id"] for kb in old_kbs]},
    }))
    for kb in old_kbs:
        n_docs = db.documents.count_documents({"kb_id": kb["_id"]})
        print(f"KB '{kb['name']}': {kb['embedding_model']} -> {GEMINI.value} ({n_docs} documents)")
    for doc in failed_docs:
        print(f"Document '{doc.get('filename')}': re-process (failed: {doc['error'][:60]})")
    if not old_kbs and not failed_docs:
        print("Nothing to migrate: every knowledge base already uses Gemini.")
        return
    if args.dry_run:
        return

    # Thử key trước khi xoá vector cũ: key sai thì dừng, dữ liệu cũ còn nguyên.
    agent_embedding.embed_query("connection check", GEMINI)

    kb_ids = {kb["_id"] for kb in old_kbs} | {doc["kb_id"] for doc in failed_docs}
    for kb in old_kbs:
        result = agent_kb.update_kb(str(kb["_id"]), AgentKnowledgeBaseUpdateModel(embedding_model=GEMINI))
        print(f"Queued {result.reindexed} documents of '{kb['name']}'")
    for doc in failed_docs:
        agent_kb.reindex_document(str(doc["_id"]))

    # Chờ worker xử lý hết (worker chạy trong process này, hoặc server nếu đang chạy).
    started = time.monotonic()
    query = {"kb_id": {"$in": list(kb_ids)}}
    while time.monotonic() - started < WAIT_TIMEOUT_S:
        statuses = Counter(d["status"] for d in db.documents.find(query, {"status": 1}))
        pending = sum(statuses[s] for s in PENDING)
        print(f"  {dict(statuses)}", flush=True)
        if not pending:
            break
        time.sleep(5)

    print("\nResult:")
    exit_code = 0
    for kb in db.knowledge_bases.find({"_id": {"$in": list(kb_ids)}}):
        n_chunks = db.chunks.count_documents({"kb_id": kb["_id"], "embedding_model": GEMINI.value})
        print(f"KB '{kb['name']}': {kb['embedding_model']}, {n_chunks} Gemini chunks")
        for doc in db.documents.find({"kb_id": kb["_id"]}):
            line = f"  - {doc.get('filename')}: {doc['status']}, {doc.get('n_chunks', 0)} chunks"
            if doc.get("error"):
                line += f" | {doc['error']}"
                exit_code = 1
            print(line)
    sys.exit(exit_code)


if __name__ == "__main__":
    main()
