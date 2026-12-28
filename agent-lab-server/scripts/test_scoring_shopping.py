"""Kiểm tra chấm điểm bộ mua sắm: luật chấm, worker, API, báo cáo (LLM, catalog, embedding giả).

Chạy: .venv/Scripts/python.exe scripts/test_scoring_shopping.py
Thêm `--live` để chấm chính sản phẩm đáp án của 750 testcase trên catalog thật: câu nào cũng phải
đạt theo từng yêu cầu, kể cả khi bộ chấm không biết đó là đáp án (không gọi LLM / embedding).
"""

import copy
import io
import os
import sys
import time
import unittest
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from unittest import mock

LIVE = "--live" in sys.argv
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.stdout.reconfigure(encoding="utf-8")
if not LIVE:
    os.environ.update(
        MONGODB_URI="mongomock://", GROQ_API_KEY="test", GEMINI_API_KEY="test",
        SHOP_PG_READER_URI="postgresql://reader@db/shop", AUTH_DEFAULT_USERNAME="tester",
        AUTH_DEFAULT_PASSWORD="Scoring@test1",
    )

import httpx2 as httpx  # noqa: E402
import numpy as np  # noqa: E402
import openai  # noqa: E402
import openpyxl  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import main as app_main  # noqa: E402
from schemas import AgentSqlRowsDto  # noqa: E402
from service import db as agent_db  # noqa: E402
from service.scoring import shopping, worker  # noqa: E402

SOURCE = {"_id": "shop", "type": "postgres", "uri": "postgresql://reader@db/shop"}


def product(id_: int, shop: int, title: str, price: float, **extra) -> dict:
    return {
        "product_id": id_, "shop_id": shop, "title": title, "price": price, "services": [],
        "sku_options": {}, "attributes": {}, **extra,
    }  # fmt: skip


CATALOG = {
    p["product_id"]: p
    for p in (
        product(1, 10, "shirt gold", 100, services=["COD"], attributes={"fit": ["slim", "long"]},
                sku_options={"1": {"color": "red", "size": "M"}, "2": {"color": "blue", "size": "L"}}),
        product(2, 10, "shirt other", 90, services=["COD"], attributes={"fit": ["slim"]},
                sku_options={"1": {"color": "red", "size": "M"}}),
        product(3, 20, "shirt mixed", 90, services=["COD"], attributes={"fit": ["slim"]},
                sku_options={"1": {"color": "red", "size": "L"}, "2": {"color": "blue", "size": "M"}}),
        product(4, 10, "lamp gold", 200),
        product(5, 20, "lamp other", 50),
    )
}  # fmt: skip
SHIRT = {
    "product_id": "1", "title": ["shirt gold"], "price": [{"less than": [None, 100]}],
    "service": ["COD"], "sku_options": [{"color": "red", "size": "M"}],
    "attributes": [{"fit": ["slim"]}],
}  # fmt: skip
LAMP = {"product_id": "4", "title": ["lamp gold"]}
VOUCHER = {
    "voucher_type": "shop", "threshold": 250, "discount_type": "fixed", "face_value": 50,
    "discount": None, "cap": None, "budget": 250,
}  # fmt: skip


@contextmanager
def fake_session(source: dict) -> Iterator:
    def fetch(sql: str, params: tuple = ()) -> AgentSqlRowsDto:
        columns = [c.strip() for c in sql.split("SELECT ")[1].split(" FROM")[0].split(",")]
        rows = [tuple(CATALOG[i][c] for c in columns) for i in params[0] if i in CATALOG]
        return AgentSqlRowsDto(columns, rows)

    yield fetch


def fake_embed(texts: list[str], model: object) -> np.ndarray:
    """Cùng từ đầu tiên = cùng loại hàng."""
    kinds = {"shirt": [1.0, 0.0], "lamp": [0.0, 1.0]}
    return np.array([kinds[text.split()[0]] for text in texts])


def call(*ids: int, ok: bool = True) -> dict:
    return {
        "tool": "recommend_products", "ok": ok, "rows": [{"product_id": i} for i in ids],
    }  # fmt: skip


@unittest.skipIf(LIVE, "chỉ chạy với catalog giả")
class ShoppingScoringTest(unittest.TestCase):
    def setUp(self) -> None:
        self.embed = mock.Mock(side_effect=fake_embed)
        for target, name, value in (
            (shopping.connector_sql, "session", fake_session),
            (shopping.agent_embedding, "embed_passages", self.embed),
        ):
            patcher = mock.patch.object(target, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)

    def grade(self, kind: str, answers: list[dict], *calls: dict, voucher: dict | None = None):
        case = {"db_id": kind, "answers": answers, "voucher": voucher}
        result = shopping.grade(SOURCE, case, list(calls))
        return result.passed, result.fail_reason and result.fail_reason.value, result

    def test_exact_product_needs_no_embedding(self) -> None:
        self.assertEqual(self.grade("product", [SHIRT], call(1))[:2], (True, None))
        self.embed.assert_not_called()

    def test_other_product_meeting_everything_passes(self) -> None:
        self.assertEqual(self.grade("product", [SHIRT], call(2))[:2], (True, None))

    def test_options_must_be_one_variant(self) -> None:
        # Có đỏ và có size M, nhưng không có chiếc nào vừa đỏ vừa M.
        passed, reason, result = self.grade("product", [SHIRT], call(3))
        self.assertEqual((passed, reason), (False, "wrong_product"))
        self.assertEqual(sum(not c.ok for c in result.checks), 1)
        self.assertAlmostEqual(result.rule_score, 5 / 6)

    def test_other_kind_of_product_fails(self) -> None:
        result = self.grade("product", [SHIRT], call(5))[2]
        failed = [c.requirement for c in result.checks if not c.ok]
        self.assertIn("similar to “shirt gold”", failed)
        self.assertNotIn("price at most 100", failed)

    def test_price_modes(self) -> None:
        for price, ok in (
            ({"less than": [None, 89]}, False), ({"less than": [None, 90]}, True),
            ({"greater than": [90, None]}, True), ({"greater than": [91, None]}, False),
            ({"between": [80, 90]}, True), ({"between": [91, 99]}, False),
        ):  # fmt: skip
            with self.subTest(price):
                answer = {"product_id": "1", "title": ["shirt gold"], "price": [price]}
                self.assertEqual(self.grade("product", [answer], call(2))[0], ok)

    def test_last_successful_call_counts_and_extras_are_ignored(self) -> None:
        self.assertTrue(self.grade("product", [SHIRT], call(5), call(1, 5))[0])
        self.assertTrue(self.grade("product", [SHIRT], call(1), call(5, ok=False))[0])
        self.assertFalse(self.grade("product", [SHIRT], call(1), call(5, 1))[0])

    def test_nothing_recommended(self) -> None:
        self.assertEqual(self.grade("product", [SHIRT])[:2], (False, "no_products"))

    def test_shop(self) -> None:
        self.assertTrue(self.grade("shop", [SHIRT, LAMP], call(1, 4))[0])
        self.assertEqual(
            self.grade("shop", [SHIRT, LAMP], call(1, 5))[:2], (False, "different_shops")
        )
        self.assertEqual(self.grade("shop", [SHIRT, LAMP], call(1))[:2], (False, "wrong_product"))
        # Sai thứ tự món là sai, như bản gốc.
        self.assertFalse(self.grade("shop", [SHIRT, LAMP], call(4, 1))[0])

    def test_voucher(self) -> None:
        def run(*ids: int, **changes):
            return self.grade("voucher", [SHIRT, LAMP], call(*ids), voucher=VOUCHER | changes)[:2]

        self.assertEqual(run(1, 4), (True, None))  # 300 − 50 = 250
        self.assertEqual(run(1, 4, budget=249), (False, "over_budget"))
        self.assertEqual(run(1, 4, threshold=301), (False, "over_budget"))
        self.assertEqual(run(1, 5), (True, None))  # 150: đủ tiền, không cần voucher
        self.assertEqual(run(1, 5, budget=140, threshold=0), (False, "over_budget"))  # khác shop
        percent = {"discount_type": "percentage", "discount": 0.5, "face_value": None}
        self.assertEqual(run(1, 4, **percent, cap=50), (True, None))
        self.assertEqual(run(1, 4, **percent, cap=49), (False, "over_budget"))

    def test_embedding_error_is_not_a_wrong_answer(self) -> None:
        self.embed.side_effect = shopping.agent_embedding.EmbeddingCallError("down")
        with self.assertRaises(ValueError):
            self.grade("product", [SHIRT], call(2))

    def test_run_through_api(self) -> None:
        db = agent_db.get_db()
        kinds = [("product", [SHIRT], None), ("shop", [SHIRT, LAMP], None),
                 ("voucher", [SHIRT, LAMP], VOUCHER)]  # fmt: skip
        client = TestClient(app_main.app)
        login = {"username": "tester", "password": "Scoring@test1"}
        client.headers["Authorization"] = (
            f"Bearer {client.post('/api/auth/login', json=login).json()['token']}"
        )
        sets = {d["name"]: d for d in client.get("/api/scoring/datasets").json()}
        dataset = sets["ShoppingBench"]
        self.assertEqual(
            (sets["BIRD Mini-Dev"]["kind"], dataset["kind"], dataset["n_cases"]),
            ("sql", "shopping", 750),
        )
        cases_url = f"/api/scoring/datasets/{dataset['id']}/cases"
        missing = client.get(cases_url)
        self.assertEqual(missing.status_code, 400)
        self.assertIn("import_shopping_bench.py", missing.json()["detail"])

        db.shopping_cases.insert_many([
            {"_id": f"{i:03}", "kind": kind, "question": f"Q{i}", "answers": answers,
             "voucher": voucher}
            for i in range(250)
            for kind, answers, voucher in [kinds[i % 3]]
        ] + [
            {"_id": f"x{i:03}", "kind": "product", "question": "x", "answers": [SHIRT],
             "voucher": None}
            for i in range(500)
        ])  # fmt: skip
        source = SOURCE | {"name": "Shop", "tables": [], "table_schemas": []}
        prompts, scripted = [], [[1], [1, 5], None, [1, 4]]

        def fake_stream(target, messages, temperature, tools=None, execute=None, max_rounds=6):
            prompts.append((messages, [t.name for t in tools], max_rounds))
            ids = scripted.pop(0)
            if ids:
                yield "tool_result", execute("recommend_products", {
                    "source_id": "shop", "product_ids": ids,
                }).call
            yield "delta", {"text": "Here you go"}
            yield "usage", {"input_tokens": 1000, "output_tokens": 100}

        with (
            mock.patch.object(shopping, "data_source", return_value=source),
            mock.patch.object(worker.agent_shopping, "is_shop", return_value=True),
            mock.patch.object(worker.agent_llm, "stream_chat", fake_stream),
        ):
            listing = client.get(cases_url).json()
            self.assertIsNone(listing["database_error"])
            self.assertEqual(len(listing["cases"]), 750)
            self.assertNotIn("answers", listing["cases"][0])
            ids = [c["id"] for c in listing["cases"][:3]]

            def start(**body) -> dict:
                run = client.post("/api/scoring/runs", json={
                    "dataset_id": dataset["id"], "model": "openai/gpt-oss-120b", **body,
                }).json()
                for _ in range(100):
                    data = client.get(f"/api/scoring/runs/{run['id']}").json()
                    if data["run"]["status"] in ("done", "error"):
                        return data
                    time.sleep(0.05)
                raise TimeoutError(data["run"])

            data = start(case_ids=ids)
            agent_id = db.agents.insert_one({
                "name": "Shopper", "owner_id": db.users.find_one()["_id"],
                "system_prompt": "Be brief.", "temperature": 0.1,
            }).inserted_id
            by_agent = start(case_ids=ids[2:], mode="agent", agent_id=str(agent_id))

            # Sửa rồi xoá agent: run cũ giữ cấu hình đã đo, chạy tiếp vẫn theo cấu hình đó.
            run_url = f"/api/scoring/runs/{by_agent['run']['id']}"
            run_id = agent_db.oid(by_agent["run"]["id"], "Run")
            db.agents.update_one({"_id": agent_id}, {"$set": {"system_prompt": "Changed."}})
            db.agents.delete_one({"_id": agent_id})
            kept = client.get(run_url).json()["agent_config"]

            def resume() -> dict:
                db.scoring_results.update_many({"run_id": run_id}, {"$set": {"status": "error"}})
                scripted.append([1, 4])
                client.post(f"{run_url}/resume")
                for _ in range(100):
                    got = client.get(run_url).json()
                    if got["run"]["status"] in ("done", "error"):
                        return got
                    time.sleep(0.05)
                raise TimeoutError(got["run"])

            resumed = resume()
            resumed_prompt = prompts[-1][0][0]["content"]
            agent_report = client.get(f"{run_url}/report?format=md").text
            # Run từ trước khi có bản chụp thì vẫn cần agent.
            db.scoring_runs.update_one({"_id": run_id}, {"$unset": {"agent_config": 1}})
            legacy = resume()

            # Catalog tắt giữa chừng: câu trượt thành lỗi hạ tầng, câu vẫn đạt thì giữ nguyên.
            def broken(source, name, args, real=worker.agent_shopping.run):
                if name == "find_products":
                    raise shopping.connector_sql.SqlUnavailableError("postgres: down")
                return real(source, name, args)

            def outage_stream(target, messages, temperature, tools, execute, max_rounds):
                execute("find_products", {"source_id": "shop", "query": "x"})
                if messages[-1]["content"] == "Q0":
                    yield "tool_result", execute("recommend_products", {
                        "source_id": "shop", "product_ids": [1],
                    }).call
                yield "delta", {"text": "Sorry"}

            with (
                mock.patch.object(worker.agent_shopping, "run", broken),
                mock.patch.object(worker.agent_llm, "stream_chat", outage_stream),
            ):
                outage = start(case_ids=ids[:2])
        self.assertEqual([r["status"] for r in outage["results"]], ["passed", "error"])
        self.assertEqual(outage["run"]["totals"]["error"], 1)
        config = {"system_prompt": "Be brief.", "temperature": 0.1, "effort": "default",
                  "top_k": None, "min_score": None}  # fmt: skip
        self.assertEqual(kept, config)
        self.assertEqual(resumed["run"]["status"], "done")
        self.assertTrue(resumed_prompt.startswith("Be brief."))
        self.assertIn("> Be brief.", agent_report)
        self.assertIsNone(data["agent_config"])
        self.assertIsNone(legacy["agent_config"])
        self.assertIn("deleted", legacy["run"]["error"])
        self.assertEqual(
            [(r["status"], r["fail_reason"]) for r in data["results"]],
            [("passed", None), ("failed", "different_shops"), ("failed", "no_products")],
        )
        run = data["run"]
        self.assertEqual((run["dataset_kind"], run["status"]), ("shopping", "done"))
        self.assertAlmostEqual(run["metrics"]["ex"], 100 / 3)
        self.assertAlmostEqual(run["metrics"]["rule_score"], 200 / 3)
        self.assertIsNone(run["metrics"]["r_ves"])
        self.assertEqual(by_agent["run"]["totals"]["passed"], 1)
        messages, tools, rounds = prompts[0]
        self.assertIn("Shop catalogs", messages[0]["content"])
        self.assertIn("recommend_products", tools)
        self.assertGreater(rounds, 6)
        self.assertNotIn("shirt gold", str(prompts))  # LLM không thấy đáp án
        self.assertTrue(prompts[-1][0][0]["content"].startswith("Be brief."))

        detail = client.get(f"/api/scoring/cases/{ids[1]}").json()
        self.assertEqual(detail["requirements"]["n_rows"], 2)
        attempt = next(r for r in detail["results"] if r["run_id"] == run["id"])
        self.assertEqual(attempt["pred"]["n_rows"], 2)
        self.assertFalse(attempt["checks"][-1]["ok"])
        report = f"/api/scoring/runs/{run['id']}/report"
        book = openpyxl.load_workbook(io.BytesIO(client.get(f"{report}?format=xlsx").content))
        header, *rows = book["Test cases"].iter_rows(values_only=True)
        self.assertEqual([r[header.index("Result")] for r in rows], ["passed", "failed", "failed"])
        self.assertIn("one shop", rows[1][header.index("Why it failed")])
        self.assertEqual(len(header), len([v for v in header if v]))
        markdown = client.get(f"{report}?format=md").text
        self.assertIn("## By task", markdown)
        self.assertIn("Not from one shop", markdown)
        self.assertNotIn("SQL", markdown)


def live() -> None:
    """Chấm chính đáp án theo từng yêu cầu, giấu product_id để không được tính là trùng."""
    from dotenv import load_dotenv

    load_dotenv(ROOT / ".env")
    source = shopping.data_source()
    cases = shopping.load_cases()

    def same_title(texts: list[str], model: object) -> np.ndarray:
        numbers = {text: i for i, text in enumerate(dict.fromkeys(texts))}
        return np.eye(len(numbers))[[numbers[text] for text in texts]]

    def check(case) -> list[str]:
        ids = [int(a["product_id"]) for a in case.answers]
        hidden = copy.deepcopy(case.answers)
        for answer in hidden:
            answer["product_id"] = "0"
        fields = {"db_id": case.db_id, "answers": hidden, "voucher": case.voucher}
        result = shopping.grade(source, fields, [call(*ids)])
        return [f"{case.question_id}: {c}" for c in result.checks if not c.ok]

    with (
        mock.patch.object(shopping.agent_embedding, "embed_passages", same_title),
        ThreadPoolExecutor(8) as pool,
    ):
        problems = list(pool.map(check, cases))
    bad = [p for p in problems if p]
    print(f"{len(cases) - len(bad)}/{len(cases)} câu: đáp án đạt mọi yêu cầu")
    for problem in bad[:8]:
        print("  ", problem[:3])


class RetryAfterTest(unittest.TestCase):
    """Thời gian chờ khi hết hạn mức LLM."""

    def test_wait_from_header_body_or_default(self) -> None:
        def wait(**response) -> float | None:
            request = httpx.Request("POST", "http://x")
            reply = httpx.Response(429, request=request, **response)
            return worker._retry_after(openai.RateLimitError("limit", response=reply, body=None))

        daily = [{"error": {"code": 429, "details": [{"retryDelay": "58866s"}]}}]
        self.assertEqual(wait(json=daily), 58866)
        self.assertEqual(wait(headers={"retry-after": "7"}, json=daily), 7)
        self.assertEqual(wait(), 60)
        self.assertIsNone(worker._retry_after(ValueError("other")))


if __name__ == "__main__":
    if LIVE:
        live()
    else:
        unittest.main()
