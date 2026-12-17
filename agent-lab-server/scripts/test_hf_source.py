"""Kiểm tra data source Hugging Face từ API tới tool `query_dataset`, với Hugging Face giả.

Chạy: .venv/Scripts/python.exe scripts/test_hf_source.py
Thêm `--live` để tạo thử một data source trên dataset CV thật (cần mạng; MongoDB vẫn giả).
"""

import io
import json
import os
import sys
import unittest
import urllib.error
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
os.environ.update(MONGODB_URI="mongomock://", AGENT_DATA_SOURCES="1")

from fastapi.testclient import TestClient  # noqa: E402

import main as app_main  # noqa: E402
from api import auth as api_auth  # noqa: E402
from service import auth as agent_auth  # noqa: E402


async def _test_session() -> None:
    """Bỏ qua đăng nhập: mọi request chạy dưới một user cố định."""
    agent_auth.bind_user("000000000000000000000001")


app_main.app.dependency_overrides[api_auth.require_session] = _test_session
from service.connectors import huggingface as connector_hf  # noqa: E402
from service.rag import tools as agent_tools  # noqa: E402

REPO = "lang-uk/recruitment-dataset-candidate-profiles-english"
LINK = f"https://huggingface.co/datasets/{REPO}"
SPLITS = {"splits": [{"dataset": REPO, "config": "default", "split": "train"}]}
INFO = {
    "dataset_info": {
        "features": {
            "Position": {"dtype": "string", "_type": "Value"},
            "Experience Years": {"dtype": "float64", "_type": "Value"},
            "CV": {"dtype": "string", "_type": "Value"},
            "Email": {"dtype": "string", "_type": "Value"},
            "Level": {"names": ["junior", "senior"], "_type": "ClassLabel"},
            "Tags": {"feature": {"dtype": "string", "_type": "Value"}, "_type": "Sequence"},
            "__index_level_0__": {"dtype": "int64", "_type": "Value"},
        },
        "splits": {"train": {"name": "train", "num_examples": 210250}},
    }
}
ROW = {
    "Position": "Python Developer", "Experience Years": 6.0, "CV": "Django, Kafka",
    "Email": "a@b.c", "Level": 1, "Tags": ["python"], "__index_level_0__": 7,
}
requests: list[dict] = []


def fake_open(request, timeout=None):
    """Trả lời như Dataset Viewer API, ghi lại mọi request."""
    parsed = urllib.parse.urlsplit(request.full_url)
    params = {k: v[0] for k, v in urllib.parse.parse_qs(parsed.query).items()}
    requests.append({"path": parsed.path, "timeout": timeout, **params})
    if params.get("dataset") != REPO:
        raise urllib.error.HTTPError(
            request.full_url, 404, "nf", {}, io.BytesIO(b'{"error":"The dataset does not exist"}')
        )
    body = {
        "/splits": SPLITS,
        "/info": INFO,
        "/rows": {"rows": [{"row": ROW}], "num_rows_total": 210250},
        "/filter": {"rows": [{"row": ROW}] * 3, "num_rows_total": 3},
    }[parsed.path]
    return io.BytesIO(json.dumps(body).encode())


class HfSourceTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.client = TestClient(app_main.app)
        cls.patch = mock.patch.object(connector_hf.request, "urlopen", side_effect=fake_open)
        cls.patch.start()
        response = cls.client.post(
            "/api/data-sources",
            json={
                "name": "CVs",
                "type": "huggingface",
                "uri": LINK + "/viewer",
                "tables": [{"name": "train", "hidden_fields": ["Email"]}],
                "row_limit": 500,
            },
        )
        assert response.status_code == 201, response.text
        cls.source = response.json()
        from service import db as agent_db  # sau khi app đã nạp cấu hình

        cls.record = agent_db.get_db().data_sources.find_one()

    @classmethod
    def tearDownClass(cls) -> None:
        cls.patch.stop()

    def test_probe_lists_configs_and_splits(self) -> None:
        response = self.client.post(
            "/api/data-sources/probe", json={"type": "huggingface", "uri": f"hf://datasets/{REPO}"}
        )
        self.assertEqual(response.status_code, 200, response.text)
        body = response.json()
        self.assertEqual((body["database"], body["databases"], body["tables"]),
                         ("default", ["default"], ["train"]))

    def test_bad_links_are_rejected(self) -> None:
        for uri, status in (
            ("mongodb://x", 400),
            ("https://example.com/datasets/a/b", 400),
            ("https://huggingface.co/datasets/nobody/none", 400),
        ):
            with self.subTest(uri=uri):
                response = self.client.post(
                    "/api/data-sources/probe", json={"type": "huggingface", "uri": uri}
                )
                self.assertEqual(response.status_code, status, response.text)

    def test_schema_types_and_hidden_columns(self) -> None:
        schema = self.source["table_schemas"][0]
        types = {f["name"]: f["type"] for f in schema["fields"]}
        self.assertEqual(schema["n_rows"], 210250)
        self.assertEqual(types["Experience Years"], "float64")
        self.assertEqual(types["Level"], "int label (0=junior, 1=senior)")
        self.assertEqual(types["Tags"], "list")
        self.assertNotIn("Email", types)
        self.assertNotIn("__index_level_0__", types)
        self.assertEqual(self.source["database"], "")

    def test_tool_and_prompt(self) -> None:
        tools = agent_tools.build_tools([self.record])
        self.assertEqual([t.name for t in tools], ["query_dataset"])
        prompt = agent_tools.system_section([self.record])
        self.assertIn("(huggingface)", prompt)
        self.assertIn("- train (~210250 rows)", prompt)
        self.assertNotIn("Email", prompt)

    def test_filter_query(self) -> None:
        outcome = agent_tools.execute(
            [self.record],
            "query_dataset",
            {
                "source_id": str(self.record["_id"]),
                "split": "train",
                "where": "\"Experience Years\" >= 5 AND \"CV\" ILIKE '%kafka%';",
                "orderby": '"Experience Years" DESC',
                "offset": 0,
            },
        )
        self.assertFalse(outcome.is_error, outcome.content)
        sent = requests[-1]
        self.assertEqual(sent["path"], "/filter")
        self.assertEqual(sent["where"], "\"Experience Years\" >= 5 AND \"CV\" ILIKE '%kafka%'")
        self.assertEqual(sent["length"], str(connector_hf.MAX_LENGTH))
        self.assertGreaterEqual(sent["timeout"], connector_hf.MIN_TIMEOUT_S)
        content = json.loads(outcome.content)
        self.assertEqual(content["total"], 3)
        self.assertNotIn("Email", content["rows"][0])
        self.assertNotIn("__index_level_0__", content["rows"][0])
        self.assertEqual(outcome.call["source_type"], "huggingface")
        self.assertTrue(outcome.call["query"].startswith("train WHERE"))

    def test_in_list_becomes_or(self) -> None:
        # Hugging Face trả 422 cho IN (...): server phải đổi trước khi gửi.
        outcome = agent_tools.execute(
            [self.record],
            "query_dataset",
            {
                "source_id": str(self.record["_id"]),
                "split": "train",
                "where": "\"Position\" IN ('a', 'b') AND \"CV\" NOT IN ('x')",
            },
        )
        self.assertFalse(outcome.is_error, outcome.content)
        self.assertEqual(
            requests[-1]["where"],
            "(\"Position\" = 'a' OR \"Position\" = 'b') AND NOT (\"CV\" = 'x')",
        )

    def test_no_filter_reads_rows_and_pages(self) -> None:
        outcome = agent_tools.execute(
            [self.record],
            "query_dataset",
            {"source_id": str(self.record["_id"]), "split": "train", "offset": 20},
        )
        self.assertEqual(requests[-1]["path"], "/rows")
        content = json.loads(outcome.content)
        self.assertTrue(content["truncated"])
        self.assertIn("210250 rows match", content["note"])
        self.assertEqual(outcome.call["query"], "train OFFSET 20")

    def test_blocked_queries(self) -> None:
        for name, tool_input, message in (
            ("query_dataset", {"where": '"Email" ILIKE \'%@%\''}, "hidden"),
            ("query_dataset", {"where": "nope = 1"}, "Unknown column"),
            ("query_dataset", {"where": '"CV" IN (SELECT 1)'}, "Subqueries"),
            ("query_dataset", {"where": "\"CV\" = 'x' LIMIT 5"}, "one WHERE clause"),
            ("query_dataset", {"split": "test"}, "not allowed"),
            ("query_sql", {"sql": "SELECT 1"}, "use query_dataset"),
        ):
            with self.subTest(tool_input=tool_input):
                before = len(requests)
                outcome = agent_tools.execute(
                    [self.record],
                    name,
                    {"source_id": str(self.record["_id"]), "split": "train", **tool_input},
                )
                self.assertTrue(outcome.is_error)
                self.assertIn(message, json.loads(outcome.content)["error"])
                self.assertEqual(len(requests), before)  # không gửi gì tới Hugging Face


def live() -> None:
    """Tạo data source trên dataset thật và chạy một lần lọc."""
    client = TestClient(app_main.app)
    response = client.post(
        "/api/data-sources",
        json={
            "name": "CVs live", "type": "huggingface", "uri": LINK,
            "tables": [{"name": "train"}], "row_limit": 5,
        },
    )
    assert response.status_code == 201, response.text
    from service import db as agent_db

    record = agent_db.get_db().data_sources.find_one({"name": "CVs live"})
    outcome = agent_tools.execute(
        [record],
        "query_dataset",
        {
            "source_id": str(record["_id"]),
            "split": "train",
            "where": "\"Primary Keyword\" = 'Python' AND \"Experience Years\" >= 5 "
                     "AND \"CV\" ILIKE '%kafka%'",
            "orderby": '"Experience Years" DESC',
        },
    )
    content = json.loads(outcome.content)
    if outcome.is_error:
        raise SystemExit(f"Live call failed: {content['error']}")
    fields = [f["name"] for f in response.json()["table_schemas"][0]["fields"]]
    print(f"Live: fields={fields}")
    print(f"Live: total={content['total']} rows={content['row_count']} "
          f"first={content['rows'][0]['Position']!r} {content['rows'][0]['Experience Years']} "
          f"elapsed={outcome.call['elapsed_ms']} ms")


if __name__ == "__main__":
    if "--live" in sys.argv:
        live()
    else:
        unittest.main()
