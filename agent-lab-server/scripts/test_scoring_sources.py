"""Kiểm tra chấm agent trên knowledge base, data source và drive (LLM, database, drive giả).

Chạy: .venv/Scripts/python.exe scripts/test_scoring_sources.py
"""

import io
import json
import os
import sys
import time
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.stdout.reconfigure(encoding="utf-8")
os.environ.update(
    MONGODB_URI="mongomock://", GROQ_API_KEY="test", GEMINI_API_KEY="test",
    AGENT_DATA_SOURCES="1", AGENT_ONEDRIVE="1", AUTH_DEFAULT_USERNAME="tester",
    AUTH_DEFAULT_PASSWORD="Scoring@test1",
)  # fmt: skip

import httpx2 as httpx  # noqa: E402
import openai  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import main as app_main  # noqa: E402
from schemas import (  # noqa: E402
    AgentChunkHitModel,
    AgentDriveItemDto,
    AgentRetrievalModel,
    AgentScoringExecutionDto,
)
from service import auth, connectors, db as agent_db, drives, llm  # noqa: E402
from service.rag import retrieval  # noqa: E402
from service.scoring import evaluations, executor, judge, shopping, worker  # noqa: E402

LINK = "https://1drv.ms/w/s!abc"
ROWS = {"SELECT name FROM users": [("An",), ("Bo",)], "SELECT 1": [(1,)]}
PASSWORD_ROWS = [("An", "s3cret"), ("Bo", "hunter2")]


class FakeConnection:
    broken = False

    def close(self) -> None:
        pass


def fake_execute(conn: FakeConnection, sql: str) -> AgentScoringExecutionDto:
    if sql.startswith("SELECT * FROM users"):
        return AgentScoringExecutionDto(["name", "password"], PASSWORD_ROWS, 1.0)
    for start, rows in ROWS.items():
        if sql.startswith(start):
            return AgentScoringExecutionDto(["name"], rows, 1.0)
    raise AssertionError(f"SQL lạ: {sql}")


def is_judge(messages: list[dict]) -> bool:
    return messages[0]["content"] == judge._SYSTEM


class SourceScoringTest(unittest.TestCase):
    def setUp(self) -> None:
        self.db = agent_db.get_db()
        for name in self.db.list_collection_names():
            if name not in ("users", "sessions"):
                self.db[name].delete_many({})
        worker.scoring_datasets._ready = False
        self.client = self.login("tester")
        self.owner = self.db.users.find_one({"username": "tester"})["_id"]
        self.answers: list[str] = []
        self.verdicts: list[str] = []
        self.prompts: list[list[dict]] = []
        for target, name, value in (
            (llm, "stream_chat", self.stream),
            (executor, "connect_source", lambda source: FakeConnection()),
            (executor, "execute", fake_execute),
        ):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        self.agent = self.db.agents.insert_one({
            "name": "Helper", "owner_id": self.owner, "provider": "groq", "model": "",
            "system_prompt": "Be brief.", "temperature": 0.1, "top_k": 7, "min_score": 0.4,
            "knowledge_base_ids": [], "data_source_ids": [], "drive_ids": [],
        }).inserted_id  # fmt: skip

    def login(self, username: str) -> TestClient:
        client = TestClient(app_main.app)
        body = {"username": username, "password": "Scoring@test1"}
        token = client.post("/api/auth/login", json=body).json()["token"]
        client.headers["Authorization"] = f"Bearer {token}"
        return client

    def stream(self, target, messages, temperature, tools=None, execute=None, max_rounds=6):
        self.prompts.append(messages)
        reply = self.verdicts.pop(0) if is_judge(messages) else self.answers.pop(0)
        if isinstance(reply, Exception):
            raise reply
        if callable(reply):
            reply = yield from reply(execute)
        yield "delta", {"text": reply}
        yield "usage", {"input_tokens": 100, "output_tokens": 10}

    def evaluation(self, type_: str, source_id: object, kind: str = "answer", **extra) -> dict:
        judged = {"judge_provider": "groq"} if kind == "answer" else {}
        response = self.client.post("/api/scoring/evaluations", json={
            "source_type": type_, "source_id": str(source_id), "kind": kind, **judged, **extra,
        })  # fmt: skip
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def add(self, evaluation: dict, question: str, expected: str, group: str = "") -> dict:
        response = self.client.post(
            f"/api/scoring/evaluations/{evaluation['id']}/testcases",
            json={"question": question, "expected": expected, "group": group},
        )
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def start(self, evaluation: dict, *cases: dict, **extra) -> dict:
        response = self.client.post("/api/scoring/runs", json={
            "dataset_id": evaluation["id"], "case_ids": [c["id"] for c in cases],
            "mode": "agent", "agent_id": str(self.agent), "model": "openai/gpt-oss-120b", **extra,
        })  # fmt: skip
        self.assertEqual(response.status_code, 201, response.text)
        return self.wait(response.json()["id"])

    def wait(self, run_id: str) -> dict:
        for _ in range(100):
            data = self.client.get(f"/api/scoring/runs/{run_id}").json()
            if data["run"]["status"] not in ("queued", "running"):
                return data
            time.sleep(0.05)
        raise TimeoutError(data["run"])

    def detail(self, case: dict) -> dict:
        return self.client.get(f"/api/scoring/cases/{case['id']}").json()

    def knowledge_base(self) -> object:
        kb_id = self.db.knowledge_bases.insert_one(
            {"name": "Handbook", "description": "Rules", "owner_id": self.owner}
        ).inserted_id
        self.db.chunks.insert_one({"kb_id": kb_id})
        return kb_id

    def data_source(self, **changes) -> object:
        return self.db.data_sources.insert_one({
            "name": "Sales", "description": "", "type": "postgres", "uri": "postgresql://r@db/x",
            "database": "", "all_tables": False, "owner_id": self.owner, "row_limit": 50,
            "tables": [{"name": "users", "description": "", "hidden_fields": []}],
            "table_schemas": [], **changes,
        }).inserted_id  # fmt: skip

    # ======================= Từng loại nguồn =======================

    def test_knowledge_base(self) -> None:
        kb_id = self.knowledge_base()
        evaluation = self.evaluation("knowledge_base", kb_id)
        self.assertEqual(evaluation["judge_model"], llm.resolve(worker.AgentLlmProviderEnum.groq).model)
        cases = [self.add(evaluation, f"Q{i}", f"A{i}", "Leave") for i in range(3)]
        hit = AgentChunkHitModel(
            rank=1, kb_id="k", kb_name="Handbook", document_id="d", filename="rules.pdf",
            chunk_id="c", chunk_index=0, page=3, text="12 days", score=0.8,
        )  # fmt: skip
        found = AgentRetrievalModel(
            mode="local", models=[], n_chunks=1, embed_ms=0, search_ms=0, elapsed_ms=0, hits=[hit]
        )
        self.answers = ["12 days", "I do not know", ""]
        self.verdicts = ['```json\n{"reason": "Same.", "passed": true}\n```',
                         '{"reason": "Not found.", "passed": false}']  # fmt: skip
        with mock.patch.object(retrieval, "search", return_value=found) as search:
            data = self.start(evaluation, *cases)
        self.assertEqual([r["status"] for r in data["results"]], ["passed", "failed", "failed"])
        self.assertEqual(search.call_args.args[2:], ("Q2", 7, 0.4))
        self.assertAlmostEqual(data["run"]["metrics"]["ex"], 100 / 3)
        self.assertIsNone(data["run"]["metrics"]["r_ves"])
        self.assertEqual(data["run"]["metrics"]["input_tokens"], 300)  # không tính giám khảo
        self.assertEqual(data["agent_config"]["top_k"], 7)
        self.assertEqual(data["evaluation"]["source_name"], "Handbook")
        # Agent không bao giờ thấy đáp án.
        agent_prompts = [m for m in self.prompts if not is_judge(m)]
        self.assertNotIn("A0", json.dumps(agent_prompts))
        self.assertIn("12 days", agent_prompts[0][-1]["content"])

        result = self.detail(cases[1])["results"][0]
        self.assertEqual((result["fail_reason"], result["judge_reason"]), ("wrong_answer", "Not found."))
        self.assertEqual((result["passages"][0]["filename"], result["passages"][0]["page"]), ("rules.pdf", 3))
        url = f"/api/scoring/runs/{data['run']['id']}/report"
        report = self.client.get(f"{url}?format=md").text
        for text in ("Judge", "Handbook (Knowledge base)", "Not found.", "Expected answer:"):
            self.assertIn(text, report)
        self.assertNotIn("## By difficulty", report)
        self.assertEqual(self.client.get(url).status_code, 200)

    def test_sql(self) -> None:
        source_id = self.data_source()
        evaluation = self.evaluation("data_source", source_id, "sql")
        bad = self.client.post(
            f"/api/scoring/evaluations/{evaluation['id']}/testcases",
            json={"question": "Q", "expected": "DELETE FROM users"},
        )
        self.assertEqual(bad.status_code, 400)
        cases = [self.add(evaluation, f"Q{i}", "SELECT name FROM users") for i in range(5)]
        self.answers = [
            "```sql\nSELECT name FROM users\n```", "```sql\nSELECT 1\n```", "no idea",
            "```sql\nSELECT * FROM secrets\n```", "```sql\nSELECT * FROM users\n```",
        ]  # fmt: skip
        data = self.start(evaluation, *cases)
        self.assertEqual(
            [r["fail_reason"] for r in data["results"]],
            [None, "wrong_result", "no_sql", "sql_error", "wrong_result"],
        )
        self.assertIsNone(data["run"]["metrics"]["r_ves"])
        self.assertIsNotNone(data["run"]["metrics"]["soft_f1"])
        self.assertIn("not allowed", self.detail(cases[3])["results"][0]["error"])
        # `SELECT *` không làm lộ cột bị ẩn ra trang kết quả.
        pred = self.detail(cases[4])["results"][0]["pred"]
        self.assertEqual(pred["rows"], [["An", "(hidden)"], ["Bo", "(hidden)"]])
        self.assertNotIn("SELECT name", json.dumps(self.prompts))
        for format_ in ("md", "xlsx"):
            url = f"/api/scoring/runs/{data['run']['id']}/report?format={format_}"
            self.assertEqual(self.client.get(url).status_code, 200)

    def test_drive(self) -> None:
        drive_id = self.db.drives.insert_one({
            "name": "Team", "description": "", "provider": "onedrive", "owner_id": self.owner,
            "links": [{"url": LINK, "note": "Plan"}],
        }).inserted_id  # fmt: skip
        evaluation = self.evaluation("drive", drive_id)
        case = self.add(evaluation, "When?", "May")
        listing = self.client.get(f"/api/scoring/datasets/{evaluation['id']}/cases").json()
        self.assertIn("not signed in", listing["database_error"])
        self.db.drives.update_one({"_id": drive_id}, {"$set": {"refresh_token": "t"}})

        def read(execute):
            outcome = execute("read_drive", {"drive_id": str(drive_id), "url": LINK})
            yield "tool_result", outcome.call
            return "In May"

        item = AgentDriveItemDto(name="plan.docx", text="Launch in May", children=[], truncated=False)
        self.answers, self.verdicts = [read, read], ['{"reason": "ok", "passed": true}']
        with mock.patch.object(drives, "read", return_value=item):
            data = self.start(evaluation, case)
        self.assertEqual(data["results"][0]["status"], "passed")
        self.assertEqual(self.detail(case)["results"][0]["drive_reads"][0]["name"], "plan.docx")
        # Không mở được file là lỗi hạ tầng, không phải agent sai.
        with mock.patch.object(drives, "read", side_effect=ValueError("sign-in expired")):
            data = self.start(evaluation, case)
        self.assertEqual(data["results"][0]["status"], "error")
        self.assertIn("sign-in expired", self.detail(case)["results"][0]["error"])

    def test_shopping_bench_becomes_a_data_source(self) -> None:
        source_id = self.data_source()
        body = {"source_type": "data_source", "source_id": str(source_id), "kind": "shopping"}
        response = self.client.post("/api/scoring/evaluations", json=body)
        self.assertEqual(response.status_code, 400)
        names = [d["name"] for d in self.client.get("/api/scoring/datasets").json()]
        self.assertIn("ShoppingBench", names)
        self.db.shopping_cases.insert_many([
            {"_id": f"{i:03}", "kind": "product", "question": f"Q{i}", "voucher": None,
             "answers": [{"product_id": "1", "title": ["shirt"]}]}
            for i in range(750)
        ])  # fmt: skip
        with mock.patch.object(worker.agent_shopping, "is_shop", return_value=True):
            evaluation = self.evaluation("data_source", source_id, "shopping")
            self.assertEqual(evaluation["n_cases"], 750)
            datasets = self.client.get("/api/scoring/datasets").json()
            self.assertEqual([d["name"] for d in datasets], ["Sales", "BIRD Mini-Dev"])
            cases = self.client.get(f"/api/scoring/datasets/{evaluation['id']}/cases").json()["cases"]

            def recommend(execute):
                yield "tool_result", {
                    "id": "c", "source_id": "s", "source_name": "Sales", "query": "",
                    "tool": "recommend_products", "ok": True, "rows": [{"product_id": 1}],
                }  # fmt: skip
                return "Here"

            self.answers = [recommend]
            row = (1, 10, "shirt", 5.0, [], {}, {})
            with mock.patch.object(shopping.connector_sql, "session") as session:
                fetch = session.return_value.__enter__.return_value
                fetch.return_value = connectors.sql.AgentSqlRowsDto(list(shopping._PRODUCT_COLUMNS), [row])
                data = self.start(evaluation, cases[0])
        self.assertEqual(data["results"][0]["status"], "passed", self.detail(cases[0]))
        self.assertEqual(data["run"]["metrics"]["rule_score"], 100)
        detail = self.detail(cases[0])
        self.assertFalse(detail["editable"])
        self.assertEqual(self.client.delete(f"/api/scoring/testcases/{cases[0]['id']}").status_code, 400)

    # ======================= Testcase =======================

    def test_editing_a_scored_case_keeps_the_old_one(self) -> None:
        evaluation = self.evaluation("data_source", self.data_source(), "sql")
        url = f"/api/scoring/datasets/{evaluation['id']}/cases"
        case = self.add(evaluation, "Old", "SELECT 1")
        body = {"question": "Fixed typo", "expected": "SELECT 1", "group": ""}
        same = self.client.put(f"/api/scoring/testcases/{case['id']}", json=body).json()
        self.assertEqual(same["id"], case["id"])
        self.answers = ["```sql\nSELECT 1\n```"]
        run = self.start(evaluation, case)
        body["question"] = "New"
        new = self.client.put(f"/api/scoring/testcases/{case['id']}", json=body).json()
        self.assertNotEqual(new["id"], case["id"])
        self.assertEqual(new["question_id"], case["question_id"])
        self.assertEqual([c["question"] for c in self.client.get(url).json()["cases"]], ["New"])
        kept = self.wait(run["run"]["id"])
        self.assertEqual(kept["results"][0]["case"]["question"], "Fixed typo")
        self.assertFalse(self.detail(case)["editable"])
        self.assertEqual(self.client.put(f"/api/scoring/testcases/{case['id']}", json=body).status_code, 404)
        # Xoá cả bộ: run cũ vẫn mở được.
        self.assertEqual(self.client.delete(f"/api/scoring/evaluations/{evaluation['id']}").status_code, 204)
        self.assertNotIn(evaluation["id"], [d["id"] for d in self.client.get("/api/scoring/datasets").json()])
        self.assertEqual(self.wait(run["run"]["id"])["run"]["dataset_name"], "Sales")
        self.assertEqual(len(self.client.get("/api/scoring/runs").json()), 1)

    def test_csv(self) -> None:
        evaluation = self.evaluation("knowledge_base", self.knowledge_base())
        url = f"/api/scoring/evaluations/{evaluation['id']}/testcases/import"

        def upload(data: bytes):
            return self.client.post(url, files={"file": ("cases.csv", io.BytesIO(data), "text/csv")})

        for text, message in (
            ("question,answer\nQ,A\n", "expected"),
            ("question,expected\nQ,A\nQ2,\n", "Line 3"),
            ("question,expected\n", "no test case"),
        ):
            response = upload(text.encode())
            self.assertEqual(response.status_code, 400)
            self.assertIn(message, response.json()["detail"])
        self.assertEqual(upload("question,expected\nh\xe9,A".encode("latin-1")).status_code, 400)
        self.assertEqual(self.db.testcases.count_documents({}), 0)
        excel = "\ufeffQuestion;Expected;Group\r\n\"Mấy ngày;\nphép?\";12 ngày;Nghỉ\r\n;;\r\nQ2;A2;\r\n"
        self.assertEqual(upload(excel.encode()).json(), {"added": 2})
        cases = self.client.get(f"/api/scoring/datasets/{evaluation['id']}/cases").json()["cases"]
        self.assertEqual(cases[0]["question"], "Mấy ngày;\nphép?")
        self.assertEqual([c["db_id"] for c in cases], ["Nghỉ", "General"])
        self.assertEqual([c["question_id"] for c in cases], [1, 2])

    def test_other_users_see_nothing(self) -> None:
        evaluation = self.evaluation("knowledge_base", self.knowledge_base())
        case = self.add(evaluation, "Q", "Secret answer")
        self.db.users.delete_many({"username": "other"})
        self.db.users.insert_one({
            "username": "other", "password_hash": auth.hash_password("Scoring@test1"),
            "created_at": agent_db.now(),
        })  # fmt: skip
        other = self.login("other")
        self.assertNotIn(evaluation["id"], [d["id"] for d in other.get("/api/scoring/datasets").json()])
        for method, path in (
            ("GET", f"datasets/{evaluation['id']}/cases"), ("GET", f"datasets/{evaluation['id']}/results"),
            ("GET", f"cases/{case['id']}"), ("DELETE", f"testcases/{case['id']}"),
            ("DELETE", f"evaluations/{evaluation['id']}"),
        ):  # fmt: skip
            self.assertEqual(other.request(method, f"/api/scoring/{path}").status_code, 404, path)

    # ======================= Lỗi =======================

    def test_judge_problems_are_not_wrong_answers(self) -> None:
        evaluation = self.evaluation("data_source", self.data_source())
        cases = [self.add(evaluation, f"Q{i}", "A") for i in range(2)]
        request = httpx.Request("POST", "http://llm")
        limit = openai.RateLimitError(
            "slow", response=httpx.Response(429, request=request, headers={"retry-after": "900"}), body=None
        )
        self.answers, self.verdicts = ["A", "A"], ["maybe", "yes", limit]
        data = self.start(evaluation, *cases)
        self.assertEqual(data["run"]["status"], "paused")
        self.assertEqual([r["status"] for r in data["results"]], ["error", "pending"])
        self.assertIn("verdict", self.detail(cases[0])["results"][0]["error"])

    def test_source_must_be_ready(self) -> None:
        kb_id = self.knowledge_base()
        evaluation = self.evaluation("knowledge_base", kb_id)
        case = self.add(evaluation, "Q", "A")
        body = {"dataset_id": evaluation["id"], "case_ids": [case["id"]]}
        for extra, message in (
            ({}, "Pick an agent"),
            ({"mode": "agent", "agent_id": str(self.agent)}, "no ready document"),
        ):
            self.db.chunks.delete_many({})
            response = self.client.post("/api/scoring/runs", json=body | extra)
            self.assertEqual(response.status_code, 400)
            self.assertIn(message, response.json()["detail"])
        self.db.knowledge_bases.delete_many({})
        url = f"/api/scoring/datasets/{evaluation['id']}/cases"
        self.assertIn("was deleted", self.client.get(url).json()["database_error"])

    def test_evaluation_rules(self) -> None:
        kb_id, mongo = self.knowledge_base(), self.data_source(type="mongodb")
        for type_, id_, kind, extra in (
            ("knowledge_base", kb_id, "sql", {}), ("data_source", mongo, "sql", {}),
            ("knowledge_base", kb_id, "answer", {}),
            ("knowledge_base", kb_id, "answer", {"judge_provider": "custom", "judge_model": "x"}),
        ):  # fmt: skip
            response = self.client.post("/api/scoring/evaluations", json={
                "source_type": type_, "source_id": str(id_), "kind": kind, **extra,
            })  # fmt: skip
            self.assertEqual(response.status_code, 400, response.text)
        evaluation = self.evaluation("knowledge_base", kb_id)
        again = {"source_type": "knowledge_base", "source_id": str(kb_id), "kind": "answer",
                 "judge_provider": "groq"}  # fmt: skip
        self.assertEqual(self.client.post("/api/scoring/evaluations", json=again).status_code, 400)
        url = f"/api/scoring/evaluations/{evaluation['id']}"
        changed = self.client.patch(url, json={"judge_provider": "groq", "judge_model": "m2"})
        self.assertEqual(changed.json()["judge_model"], "m2")
        self.assertEqual(self.client.delete(url).status_code, 204)
        self.assertEqual(self.db.evaluations.count_documents({}), 0)

    def test_check_sql_limit(self) -> None:
        source = self.db.data_sources.find_one({"_id": self.data_source()})
        sql = evaluations.check_sql(source, "SELECT name FROM users ORDER BY name")
        self.assertTrue(sql.endswith(f"LIMIT {executor.MAX_ROWS + 1}"))


if __name__ == "__main__":
    unittest.main()
