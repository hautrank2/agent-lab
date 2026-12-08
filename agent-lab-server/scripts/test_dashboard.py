"""Kiểm tra dashboard với MongoDB giả lập, không gọi LLM hoặc database thật.

Chạy: .venv/Scripts/python.exe scripts/test_dashboard.py
"""

from datetime import timedelta
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import mongomock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from service import dashboard as agent_dashboard
from service import db as agent_db


class DashboardTest(unittest.TestCase):
    def setUp(self) -> None:
        self.db = mongomock.MongoClient(tz_aware=True).dashboard_test
        self.db.knowledge_bases.insert_many([{}, {}])
        self.db.data_sources.insert_one({"uri": "secret"})
        self.db.agents.insert_one({})
        self.db_patch = patch.object(agent_db, "get_db", return_value=self.db)
        self.db_patch.start()
        self.addCleanup(self.db_patch.stop)

    def insert(self, model: str, llm_ms: float | None, **overrides: object) -> None:
        record = {
            "role": "assistant", "status": "done", "created_at": agent_db.now(),
            "content": "private", "meta": {
                "provider": "ollama", "model": model, "llm_ms": llm_ms,
                "prompt": [{"content": "private"}],
                "retrieval": {"models": ["minilm"], "elapsed_ms": 100},
                "tool_calls": [],
            },
        }
        record.update(overrides)
        self.db.messages.insert_one(record)

    def test_weighted_average_and_incomplete_turns(self) -> None:
        self.insert("a", 100)
        self.insert("b", 1000)
        self.insert("b", 1000)
        self.insert("b", 9000, status="error")
        self.insert("b", None, status="stopped")
        self.insert("a", None)
        self.insert("a", 9999, role="user")
        result = agent_dashboard.dashboard(30, "")
        self.assertEqual(result.summary.requests, 6)
        self.assertEqual(result.summary.samples, 3)
        self.assertEqual(result.summary.avg_total_ms, 800)
        self.assertEqual(result.summary.errors, 1)
        self.assertEqual(result.summary.stopped, 1)
        self.assertNotIn("private", result.model_dump_json())
        self.assertNotIn("secret", result.model_dump_json())

    def test_tools_are_not_double_counted_and_types_not_duplicated(self) -> None:
        self.insert("a", 1000, meta={
            "provider": "ollama", "model": "a", "llm_ms": 1000,
            "retrieval": {"models": ["minilm", "bge-base-en"], "elapsed_ms": 100},
            "tool_calls": [
                {"source_type": "postgres", "ok": True, "elapsed_ms": 50},
                {"source_type": "postgres", "ok": True, "elapsed_ms": 150},
                {"source_type": "mongodb", "ok": False, "elapsed_ms": 9000},
            ],
        })
        result = agent_dashboard.dashboard(30, "")
        self.assertEqual(result.summary.avg_total_ms, 1100)
        self.assertEqual(result.summary.avg_source_ms, 100)
        self.assertEqual(result.summary.source_samples, 2)
        self.assertEqual(result.summary.source_errors, 1)
        self.assertEqual(len(result.by_knowledge_type), 1)
        self.assertEqual(result.by_knowledge_type[0].category, "bge-base-en + minilm")
        postgres = next(row for row in result.by_source_type if row.category == "postgres")
        self.assertEqual(postgres.stats.requests, 1)
        self.assertEqual(postgres.stats.source_samples, 2)

    def test_filters_and_inventory_counts(self) -> None:
        self.insert("a", 100)
        self.insert("b", 200)
        self.insert("old", 300, created_at=agent_db.now() - timedelta(days=40))
        result = agent_dashboard.dashboard(7, "ollama/a")
        self.assertEqual(result.summary.requests, 1)
        self.assertEqual(result.models, ["ollama/a", "ollama/b"])
        self.assertEqual(result.knowledge_bases, 2)
        self.assertEqual(result.data_sources, 1)
        self.assertEqual(result.agents, 1)
        self.assertEqual(agent_dashboard.dashboard(0, "").summary.requests, 3)

    def test_empty_legacy_and_invalid_durations(self) -> None:
        empty = agent_dashboard.dashboard(30, "")
        self.assertIsNone(empty.summary.avg_total_ms)
        self.assertEqual(empty.by_model, [])
        self.insert("legacy", None, meta=None)
        self.insert("invalid", float("nan"))
        self.insert("invalid", -10)
        self.insert("plain", 10, meta={"model": "plain", "llm_ms": 10})
        result = agent_dashboard.dashboard(30, "")
        self.assertEqual(result.summary.samples, 1)
        self.assertEqual(result.summary.avg_total_ms, 10)
        self.assertIsNone(result.summary.avg_source_ms)
        self.assertIn("unknown/unknown", result.models)


if __name__ == "__main__":
    unittest.main()
