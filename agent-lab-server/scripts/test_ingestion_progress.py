"""Verify ingestion progress without model downloads or external services.

Run: .venv/Scripts/python.exe scripts/test_ingestion_progress.py
"""

import sys
import io
import json
import os
import unittest
from collections.abc import Callable
from pathlib import Path
from unittest.mock import Mock, patch

import mongomock
from bson import ObjectId
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from main import app
from api import auth as api_auth  # noqa: E402
from service import auth as agent_auth  # noqa: E402


TEST_USER_ID = "000000000000000000000001"


async def _test_session() -> None:
    """Bỏ qua đăng nhập: mọi request chạy dưới một user cố định."""
    agent_auth.bind_user(TEST_USER_ID)


app.dependency_overrides[api_auth.require_session] = _test_session
from schemas import AgentEmbeddingModelEnum
from service import db as agent_db
from service import kb as agent_kb
from service.ingestion import embedding as agent_embedding
from service.ingestion import pipeline as agent_pipeline


class IngestionProgressTest(unittest.TestCase):
    def setUp(self) -> None:
        self.db = mongomock.MongoClient(tz_aware=True).ingestion_test
        # Gọi thẳng service: gắn user như dependency đăng nhập vẫn làm.
        agent_auth.bind_user(TEST_USER_ID)
        self.kb_id = self.db.knowledge_bases.insert_one({
            "owner_id": ObjectId(TEST_USER_ID),
            "embedding_model": "gemini-embedding-001", "chunk_size": 100, "chunk_overlap": 20,
        }).inserted_id
        self.doc_id = self.db.documents.insert_one({
            "kb_id": self.kb_id, "filename": "policy.txt", "ext": ".txt",
            "size": 400, "content_hash": "test", "storage_key": "test-policy",
            "status": "queued", "created_at": agent_db.now(), "updated_at": agent_db.now(),
        }).inserted_id
        self.client = TestClient(app)
        db_patch = patch.object(agent_db, "get_db", return_value=self.db)
        db_patch.start()
        self.addCleanup(db_patch.stop)
        storage_patch = patch.object(
            agent_pipeline.agent_storage, "read",
            return_value=("Employees receive annual leave. Requests require manager approval. " * 8).encode(),
        )
        storage_patch.start()
        self.addCleanup(storage_patch.stop)

    def test_live_steps_outputs_and_ready_history(self) -> None:
        def embed(
            texts: list[str],
            model: AgentEmbeddingModelEnum,
            on_progress: Callable[[int, int], None],
            on_batch: Callable[[int, np.ndarray], None],
        ) -> np.ndarray:
            on_progress(0, len(texts))
            response = self.client.get(f"/api/documents/{self.doc_id}")
            self.assertEqual(response.status_code, 200)
            doc = response.json()
            self.assertEqual(doc["status"], "processing")
            self.assertEqual([s["status"] for s in doc["processing_steps"]],
                             ["complete", "complete", "complete", "running", "pending"])
            self.assertIn("100 characters", doc["processing_steps"][2]["detail"])
            sections = self.client.get(f"/api/documents/{self.doc_id}/processing-data?kind=sections").json()
            self.assertEqual(sections["items"][0]["text"], ("Employees receive annual leave. Requests require manager approval. " * 8).strip())
            chunks = self.client.get(f"/api/documents/{self.doc_id}/processing-data?kind=chunks&limit=2").json()
            self.assertEqual(len(chunks["items"]), 2)
            self.assertIsNone(chunks["items"][0]["vector"])
            vectors = np.zeros((len(texts), 768), dtype=np.float32)
            vectors[:, 0] = 1
            on_batch(0, vectors[:2])
            partial = self.client.get(f"/api/documents/{self.doc_id}/processing-data?kind=vectors").json()
            self.assertEqual(partial["total"], 2)
            self.assertEqual(len(partial["items"][0]["vector"]), 768)
            self.assertEqual(partial["items"][0]["text"], texts[0])
            on_batch(2, vectors[2:])
            on_progress(len(texts), len(texts))
            running = agent_kb.get_document(str(self.doc_id)).processing_steps[3]
            self.assertEqual(running.completed_units, len(texts))
            self.assertIsNone(running.output)
            return vectors

        with patch.object(agent_embedding, "embed_passages", side_effect=embed):
            agent_pipeline._process_safe(self.doc_id)
        doc = agent_kb.get_document(str(self.doc_id))
        self.assertEqual(doc.status.value, "ready")
        self.assertTrue(all(s.status == "complete" for s in doc.processing_steps))
        self.assertTrue(all(s.output and s.elapsed_ms is not None for s in doc.processing_steps))
        self.assertTrue(all(len(s.preview or "") <= 500 for s in doc.processing_steps))
        self.assertIn("768 dimensions", doc.processing_steps[3].output)
        self.assertEqual(self.db.chunks.count_documents({"document_id": self.doc_id}), doc.n_chunks)
        result = self.client.get(f"/api/documents/{self.doc_id}/processing-data?kind=vectors&offset=2&limit=2").json()
        self.assertEqual(result["total"], doc.n_chunks)
        self.assertEqual(result["items"][0]["index"], 2)

    def test_failure_marks_active_step_and_preserves_previous_outputs(self) -> None:
        for failure in ["extract", "embed"]:
            with self.subTest(failure=failure):
                self.db.documents.update_one({"_id": self.doc_id}, {"$set": {"status": "queued"}})
                target = (
                    patch.object(agent_pipeline.agent_extract, "extract_sections", side_effect=ValueError("Invalid text"))
                    if failure == "extract" else
                    patch.object(agent_embedding, "embed_passages", side_effect=RuntimeError("Model unavailable"))
                )
                with target, self.assertLogs(agent_pipeline.logger, level="ERROR"):
                    agent_pipeline._process_safe(self.doc_id)
                doc = agent_kb.get_document(str(self.doc_id))
                self.assertEqual(doc.status.value, "error")
                failed = next(s for s in doc.processing_steps if s.id == failure)
                self.assertEqual(failed.status, "error")
                self.assertIsNone(failed.output)
                self.assertEqual(doc.processing_steps[0].status, "complete")
                self.assertEqual(doc.processing_steps[-1].status, "pending")

    def test_reindex_and_restart_clear_previous_progress(self) -> None:
        for action in ["reindex", "restart"]:
            with self.subTest(action=action):
                self.db.documents.update_one({"_id": self.doc_id}, {"$set": {
                    "status": "ready" if action == "reindex" else "processing",
                    "processing_steps": [{"id": "old"}], "processing_ms": 123,
                }})
                with patch.object(agent_pipeline, "enqueue") as enqueue:
                    if action == "reindex":
                        doc = agent_kb.reindex_document(str(self.doc_id))
                    else:
                        agent_pipeline.requeue_pending()
                        doc = agent_kb.get_document(str(self.doc_id))
                    enqueue.assert_called_once_with(self.doc_id)
                self.assertEqual(doc.status.value, "queued")
                self.assertEqual(doc.processing_steps, [])
                self.assertIsNone(doc.processing_ms)

    def test_status_endpoint_does_not_extract_or_read_storage(self) -> None:
        with patch.object(agent_pipeline.agent_storage, "read") as read:
            response = self.client.get(f"/api/documents/{self.doc_id}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["processing_steps"], [])
        read.assert_not_called()
        self.assertEqual(self.client.get("/api/documents/not-an-id").status_code, 404)

    def test_embedding_batch_progress_and_vector_order(self) -> None:
        texts = [str(i) for i in range(35)]
        def respond(req, **kwargs):
            batch = json.loads(req.data)["requests"]
            values = []
            for item in batch:
                vector = [0.0] * 768
                vector[int(item["content"]["parts"][0]["text"])] = 1.0
                values.append({"values": vector})
            return io.BytesIO(json.dumps({"embeddings": values}).encode())
        progress = Mock()
        batch_output = Mock()
        with patch.dict(os.environ, {"GEMINI_API_KEY": "test-key"}), patch.object(
            agent_embedding.urllib_request, "urlopen", side_effect=respond
        ):
            vectors = agent_embedding.embed_passages(texts, AgentEmbeddingModelEnum.gemini, progress, batch_output)
        self.assertEqual(vectors.shape, (35, 768))
        np.testing.assert_array_equal(vectors.argmax(axis=1), np.arange(35))
        self.assertEqual([c.args for c in progress.call_args_list],
                         [(0, 35), (8, 35), (16, 35), (24, 35), (32, 35), (35, 35)])
        self.assertEqual([c.args[0] for c in batch_output.call_args_list], [0, 8, 16, 24, 32])
        np.testing.assert_array_equal(batch_output.call_args_list[-1].args[1].argmax(axis=1), [32, 33, 34])

    def test_processing_output_isolated_by_run_and_validates_pagination(self) -> None:
        self.db.documents.update_one({"_id": self.doc_id}, {"$set": {"processing_run_id": "new"}})
        self.db.ingestion_artifacts.insert_many([
            {"document_id": self.doc_id, "run_id": run, "kind": "sections", "index": 0,
             "page": None, "n_chars": len(run), "text": run}
            for run in ["old", "new"]
        ])
        response = self.client.get(f"/api/documents/{self.doc_id}/processing-data")
        self.assertEqual(response.json()["total"], 1)
        self.assertEqual(response.json()["items"][0]["text"], "new")
        for params in ["limit=0", "limit=21", "offset=-1", "kind=unknown"]:
            self.assertEqual(self.client.get(f"/api/documents/{self.doc_id}/processing-data?{params}").status_code, 422)
        with patch.object(agent_pipeline, "enqueue"):
            self.db.documents.update_one({"_id": self.doc_id}, {"$set": {"status": "ready"}})
            agent_kb.reindex_document(str(self.doc_id))
        reset = self.client.get(f"/api/documents/{self.doc_id}/processing-data").json()
        self.assertEqual(reset["items"], [])
        self.assertIsNone(reset["run_id"])


if __name__ == "__main__":
    unittest.main()
