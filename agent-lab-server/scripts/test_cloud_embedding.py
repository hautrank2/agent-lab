"""Test cloud embeddings, migration and RAG without API keys or live services."""

import io
import json
import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch
from urllib.error import HTTPError, URLError

import mongomock
import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from main import app
from api import auth as api_auth  # noqa: E402
from service import auth as agent_auth  # noqa: E402


async def _test_session() -> None:
    """Bỏ qua đăng nhập: mọi request chạy dưới một user cố định."""
    agent_auth.bind_user("000000000000000000000001")


app.dependency_overrides[api_auth.require_session] = _test_session
from schemas import AgentEmbeddingModelEnum
from service import db as agent_db
from service.ingestion import embedding as agent_embedding
from service.ingestion import pipeline as agent_pipeline
from service.rag import retrieval as agent_retrieval


def response(req, **kwargs):
    """Return deterministic vectors while preserving Gemini's wire contract."""
    requests = json.loads(req.data)["requests"]
    return io.BytesIO(json.dumps({
        "embeddings": [{"values": [3.0, 4.0] + [0.0] * 766} for _ in requests]
    }).encode())


class CloudEmbeddingTest(unittest.TestCase):
    def setUp(self):
        self.db = mongomock.MongoClient(tz_aware=True).cloud_test
        self.client = TestClient(app)
        self.model = AgentEmbeddingModelEnum.gemini
        for fixture in (
            patch.dict(os.environ, {"GEMINI_API_KEY": "test-gemini", "GROQ_API_KEY": "test-groq",
                                    "GROQ_MODEL": "openai/gpt-oss-120b", "AGENT_VECTOR_SEARCH": "local"}),
            patch.object(agent_db, "get_db", return_value=self.db),
        ):
            fixture.start()
            self.addCleanup(fixture.stop)
        agent_retrieval._cache.clear()

    def test_document_and_query_contract_and_normalization(self):
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=response) as post:
            documents = agent_embedding.embed_passages(["Tài liệu tiếng Việt"], self.model)
            query = agent_embedding.embed_query("Câu hỏi?", self.model)
        np.testing.assert_allclose(documents[0, :2], [0.6, 0.8])
        np.testing.assert_allclose(np.linalg.norm(query), 1)
        self.assertEqual(documents.dtype, np.float32)
        self.assertEqual(documents.shape, (1, 768))
        for call, task in zip(post.call_args_list, ["RETRIEVAL_DOCUMENT", "RETRIEVAL_QUERY"]):
            req = call.args[0]
            self.assertNotIn("test-gemini", req.full_url)
            self.assertEqual(req.get_header("X-goog-api-key"), "test-gemini")
            request = json.loads(req.data)["requests"][0]
            self.assertEqual(request["model"], "models/gemini-embedding-001")
            self.assertEqual(request["taskType"], task)
            self.assertEqual(request["outputDimensionality"], 768)

    def test_missing_key_is_503_and_never_calls_network(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}), patch.object(
            agent_embedding.urllib_request, "urlopen"
        ) as post:
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 503)
        self.assertIn("GEMINI_API_KEY", result.json()["detail"])
        post.assert_not_called()

    def test_invalid_vectors_are_502(self):
        for payload in (
            {}, {"embeddings": []}, {"embeddings": [{"values": [1, 2]}]},
            {"embeddings": [{"values": [0] * 768}]},
            {"embeddings": [{"values": [float("nan")] * 768}]},
            {"embeddings": [{"values": [1] * 768}] * 2},
        ):
            with self.subTest(payload_type=list(payload)), patch.object(
                agent_embedding.urllib_request, "urlopen",
                return_value=io.BytesIO(json.dumps(payload).encode()),
            ):
                result = self.client.post("/api/embed", json={"texts": ["Hello"]})
                self.assertEqual(result.status_code, 502)

    def test_rate_limit_retry_and_secret_redaction(self):
        failure = HTTPError("https://example.invalid", 429, "secret body", {}, None)
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=[failure, response(
            SimpleNamespace(data=json.dumps({"requests": [{}]}).encode())
        )]) as post, patch.object(agent_embedding.time, "sleep"):
            self.assertEqual(agent_embedding.embed_query("Hello", self.model).shape, (768,))
            self.assertEqual(post.call_count, 2)
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=HTTPError(
            "https://example.invalid", 429, "test-gemini", {}, None
        )) as post, patch.object(agent_embedding.time, "sleep"):
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)
        self.assertEqual(post.call_count, agent_embedding.MAX_ATTEMPTS)
        self.assertNotIn("test-gemini", result.text)
        self.assertIn("quota", result.text)

    def test_rate_limit_waits_google_retry_delay(self):
        def quota_error(delay: str) -> HTTPError:
            body = {"error": {"code": 429, "message": "Quota exceeded.", "details": [
                {"@type": "type.googleapis.com/google.rpc.RetryInfo", "retryDelay": delay},
            ]}}
            return HTTPError("https://example.invalid", 429, "quota", {}, io.BytesIO(json.dumps(body).encode()))

        ok = response(SimpleNamespace(data=json.dumps({"requests": [{}]}).encode()))
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=[quota_error("6s"), ok]), \
                patch.object(agent_embedding.time, "sleep") as sleep:
            self.assertEqual(agent_embedding.embed_query("Hello", self.model).shape, (768,))
        sleep.assert_called_once_with(7.0)

        # Quota theo ngày (delay dài) → không chờ, báo lỗi ngay.
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=quota_error("3600s")) as post, \
                patch.object(agent_embedding.time, "sleep") as sleep:
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)
        self.assertEqual(post.call_count, 1)
        sleep.assert_not_called()

    def test_network_failure_retries_and_returns_502(self):
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=URLError("test-gemini")) as post, \
                patch.object(agent_embedding.time, "sleep"):
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)
        self.assertEqual(post.call_count, agent_embedding.MAX_ATTEMPTS)
        self.assertNotIn("test-gemini", result.text)

    def test_config_lab_and_legacy_guard(self):
        config = self.client.get("/api/config").json()
        self.assertEqual([item["name"] for item in config["embeddings"]], [self.model.value])
        self.assertFalse(config["embeddings"][0]["loaded"])
        self.assertEqual(config["providers"][0]["name"], "groq")
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=response) as post:
            result = self.client.post("/api/embed", json={"texts": ["Hello", "Xin chào"]})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(post.call_count, 1)
        self.assertEqual(result.json()["vectors"][0]["tokens"], [])
        self.assertIsNone(result.json()["vectors"][0]["n_tokens"])
        with patch.object(agent_embedding.urllib_request, "urlopen") as post:
            result = self.client.post("/api/embed", json={"texts": ["Hello"], "model": "minilm"})
        self.assertEqual(result.status_code, 400)
        self.assertIn("reprocess", result.text)
        post.assert_not_called()
        self.assertNotIn("torch", sys.modules)
        self.assertNotIn("sentence_transformers", sys.modules)

    def test_auth_failure_does_not_retry(self):
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=HTTPError(
            "https://example.invalid", 403, "test-gemini", {}, None
        )) as post:
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)
        self.assertEqual(post.call_count, 1)
        self.assertIn("key access", result.text)
        self.assertNotIn("test-gemini", result.text)

    def test_billing_failure_shows_google_message(self):
        body = io.BytesIO(b'{"error": {"code": 402, "message": "Your prepayment credits are depleted."}}')
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=HTTPError(
            "https://example.invalid", 402, "test-gemini", {}, body
        )) as post:
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)
        self.assertEqual(post.call_count, 1)
        self.assertIn("HTTP 402", result.text)
        self.assertIn("prepayment credits are depleted", result.text)
        self.assertNotIn("test-gemini", result.text)

    def test_empty_batch_and_malformed_json(self):
        with patch.object(agent_embedding.urllib_request, "urlopen") as post:
            self.assertEqual(agent_embedding.embed_passages([], self.model).shape, (0, 768))
        post.assert_not_called()
        with patch.object(agent_embedding.urllib_request, "urlopen", return_value=io.BytesIO(b"invalid")):
            result = self.client.post("/api/embed", json={"texts": ["Hello"]})
        self.assertEqual(result.status_code, 502)

    def test_upload_ingestion_retrieval_and_groq_generation(self):
        created = self.client.post("/api/knowledge-bases", json={"name": "Policies"})
        self.assertEqual(created.status_code, 201, created.text)
        kb_id = created.json()["id"]
        with patch.object(agent_pipeline.agent_storage, "save"), patch.object(agent_pipeline, "enqueue"):
            uploaded = self.client.post(f"/api/knowledge-bases/{kb_id}/documents", files={
                "files": ("leave.txt", b"Employees receive fourteen days of annual leave.", "text/plain")
            })
        self.assertEqual(uploaded.status_code, 202, uploaded.text)
        doc = self.db.documents.find_one()
        with patch.object(agent_pipeline.agent_storage, "read", return_value=b"Employees receive fourteen days of annual leave."), \
                patch.object(agent_embedding.urllib_request, "urlopen", side_effect=response):
            agent_pipeline._process_safe(doc["_id"])
        self.assertEqual(self.db.documents.find_one()["status"], "ready")
        self.assertIn("gemini_embedding_001", self.db.chunks.find_one()["vectors"])
        created = self.client.post("/api/agents", json={
            "name": "HR", "system_prompt": "Answer using the supplied documents.",
            "knowledge_base_ids": [kb_id],
        })
        self.assertEqual(created.status_code, 201, created.text)
        self.assertEqual(created.json()["provider"], "groq")
        client = Mock()
        client.chat.completions.create.return_value = [SimpleNamespace(choices=[SimpleNamespace(
            delta=SimpleNamespace(content="Fourteen days. [1]", tool_calls=None)
        )])]
        with patch.object(agent_embedding.urllib_request, "urlopen", side_effect=response) as embed, \
                patch("openai.OpenAI", return_value=client) as groq:
            answer = self.client.post(f"/api/agents/{created.json()['id']}/ask", json={
                "question": "How much annual leave do employees get?"
            })
        self.assertEqual(answer.status_code, 200, answer.text)
        self.assertEqual(answer.json()["answer"], "Fourteen days. [1]")
        self.assertEqual(len(answer.json()["sources"]), 1)
        self.assertEqual(groq.call_args.kwargs["base_url"], "https://api.groq.com/openai/v1")
        self.assertEqual(groq.call_args.kwargs["api_key"], "test-groq")
        self.assertEqual(json.loads(embed.call_args.args[0].data)["requests"][0]["taskType"], "RETRIEVAL_QUERY")
        self.assertIn("fourteen", client.chat.completions.create.call_args.kwargs["messages"][-1]["content"])

    def test_migrating_legacy_kb_queues_reembedding(self):
        created = self.client.post("/api/knowledge-bases", json={"name": "Old"}).json()
        kb_id = agent_db.oid(created["id"], "Knowledge base")
        self.db.knowledge_bases.update_one({"_id": kb_id}, {"$set": {"embedding_model": "minilm"}})
        doc_id = self.db.documents.insert_one({"kb_id": kb_id, "status": "ready"}).inserted_id
        self.db.chunks.insert_one({"kb_id": kb_id, "embedding_model": "minilm"})
        self.assertEqual(self.client.get(f"/api/knowledge-bases/{kb_id}").status_code, 200)
        with patch.object(agent_pipeline, "enqueue") as enqueue:
            result = self.client.patch(f"/api/knowledge-bases/{kb_id}", json={"embedding_model": self.model.value})
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["reindexed"], 1)
        self.assertEqual(self.db.documents.find_one()["status"], "queued")
        self.assertEqual(self.db.chunks.count_documents({}), 0)
        enqueue.assert_called_once_with(doc_id)


if __name__ == "__main__":
    unittest.main()
