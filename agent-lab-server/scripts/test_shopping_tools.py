"""Kiểm tra tool mua sắm với catalog giả: nhận diện shop, tham số, voucher, kết quả gửi LLM.

Chạy: .venv/Scripts/python.exe scripts/test_shopping_tools.py
Thêm `--live` để tìm thử và tính lại voucher của 250 testcase trên catalog thật (cần
SHOP_PG_READER_URI và MONGODB_URI trong .env, đã chạy import_shopping_bench.py).
"""

import json
import os
import sys
import unittest
from collections.abc import Iterator
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import psycopg  # noqa: E402

from schemas import AgentDataSourceTypeEnum, AgentSqlRowsDto  # noqa: E402
from service import connectors as agent_connectors  # noqa: E402
from service.rag import shopping_tools as agent_shopping  # noqa: E402
from service.rag import tools as agent_tools  # noqa: E402

REAL_SESSION = agent_shopping.connector_sql.session
FIELDS = [
    "product_id", "shop_id", "title", "brand", "category", "price", "sold_count", "services",
    "sku_options", "attributes", "short_description", "image_url", "search",
]  # fmt: skip
CATALOG = {
    1: {"product_id": 1, "shop_id": 10, "price": 100.0},
    2: {"product_id": 2, "shop_id": 10, "price": 250.0},
    3: {"product_id": 3, "shop_id": 20, "price": 50.0},
    4: {"product_id": 4, "shop_id": None, "price": 70.0},
}


def make_source(fields: list[str] = FIELDS, **extra) -> dict:
    """Data source như lúc đọc từ MongoDB."""
    return {
        "_id": "shop",
        "name": "Shop",
        "type": "postgres",
        "uri": "postgresql://reader@db/shop",
        "tables": [{"name": "products", "description": "", "hidden_fields": []}],
        "table_schemas": [
            {"name": "products", "fields": [{"name": f, "type": "text"} for f in fields]}
        ],
        **extra,
    }


class ShoppingToolsTest(unittest.TestCase):
    def setUp(self) -> None:
        self.queries: list[tuple[str, tuple]] = []
        agent_shopping._term_stats.clear()

        def fetch(sql: str, params: tuple = ()) -> AgentSqlRowsDto:
            self.queries.append((sql, params))
            if "tsvector_to_array" in sql:
                words = [w for w in params[0].lower().split() if w not in ("the", "of")]
                return AgentSqlRowsDto(["terms"], [(words,)])
            if "pg_stats" in sql:
                return AgentSqlRowsDto(["e", "f"], [(["shirt", "red"], [0.2, 0.1])])
            if "product_id = ANY" in sql:
                columns = [c.strip() for c in sql.split("SELECT ")[1].split(" FROM")[0].split(",")]
                rows = [
                    tuple({"title": f"P{i}", "services": [], **CATALOG[i]}.get(c) for c in columns)
                    for i in set(params[0]) & CATALOG.keys()
                ]
                return AgentSqlRowsDto(columns, rows)
            columns = ["product_id", "shop_id", "title", "price", "sold_count", "services"]
            return AgentSqlRowsDto(
                columns, [(i, 10, f"P{i}", 1.0, 0, []) for i in range(1, 12)]
            )

        @contextmanager
        def session(source: dict) -> Iterator:
            yield fetch

        patcher = mock.patch.object(agent_shopping.connector_sql, "session", session)
        patcher.start()
        self.addCleanup(patcher.stop)

    def call(self, name: str, **tool_input) -> tuple[dict, dict]:
        outcome = agent_tools.execute([make_source()], name, {"source_id": "shop", **tool_input})
        return json.loads(outcome.content), outcome.call

    def voucher(self, ids: list[int], **changes) -> dict:
        args = {
            "budget": 300, "voucher_scope": "platform", "threshold": 200,
            "discount_type": "fixed", "discount_value": 60, **changes,
        }  # fmt: skip
        content, call = self.call("check_voucher", product_ids=ids, **args)
        return call["rows"][0] if call["ok"] else content

    def test_shop_replaces_query_sql(self) -> None:
        other = make_source(["id", "name"], _id="crm", name="CRM")
        names = [t.name for t in agent_tools.build_tools([make_source(), other])]
        self.assertEqual(names, [*agent_shopping.TOOL_NAMES, "query_sql"])
        sql_tool = agent_tools.build_tools([make_source(), other])[-1]
        self.assertEqual(sql_tool.input_schema["properties"]["source_id"]["enum"], ["crm"])
        prompt = agent_tools.system_section([make_source(), other])
        self.assertIn("## Databases", prompt)
        self.assertIn("## Shop catalogs", prompt)
        self.assertNotIn("## Databases", agent_tools.system_section([make_source()]))

    def test_hidden_column_keeps_query_sql(self) -> None:
        # Schema đã lưu không còn cột bị ẩn, nên tool mua sắm không thể để lộ cột đó.
        source = make_source([f for f in FIELDS if f != "price"])
        self.assertEqual([t.name for t in agent_tools.build_tools([source])], ["query_sql"])

    def test_tools_do_not_mix(self) -> None:
        content, _ = self.call("query_sql", sql="SELECT 1")
        self.assertIn("use find_products", content["error"])

    def test_find_ranks_rare_terms_first(self) -> None:
        content, call = self.call("find_products", query="red shirt cymbal", max_price=99)
        self.assertEqual(len(content["rows"]), agent_shopping.PAGE_SIZE)
        self.assertTrue(content["truncated"])
        self.assertIn("page", content["note"])
        self.assertIsInstance(content["rows"][0], list)  # gọn cho LLM
        self.assertIsInstance(call["rows"][0], dict)  # đủ tên cột cho giao diện
        _, params = self.queries[-1]
        self.assertEqual(params[-2:], ("'cymbal' | 'red' | 'shirt'", 99.0))

    def test_find_quotes_terms(self) -> None:
        self.call("find_products", query="o'neil a\\b")
        self.assertEqual(self.queries[-1][1][-1], "'o''neil' | 'a\\\\b'")

    def test_find_rejects_bad_input(self) -> None:
        for tool_input in (
            {"query": "the of"},
            {"query": "x", "page": 6},
            {"query": "x", "services": ["free"]},
            {"query": "x", "sort": "random"},
            {"query": "x", "max_price": "cheap"},
            {"query": "x", "min_price": -1},
            {"query": "x", "min_price": 10**400},
            {"query": "x", "services": [{"name": "COD"}]},
            {"query": "x", "sort": ["price_asc"]},
        ):
            with self.subTest(tool_input):
                self.assertIn("error", self.call("find_products", **tool_input)[0])

    def test_recommend_keeps_order_and_rejects_unknown(self) -> None:
        _, call = self.call("recommend_products", product_ids=[3, 1])
        self.assertEqual([r["product_id"] for r in call["rows"]], [3, 1])
        content, _ = self.call("recommend_products", product_ids=[1, 999])
        self.assertIn("999", content["error"])
        for ids in ([float("inf")], [[1]], [{"id": 1}]):
            with self.subTest(ids):
                content, _ = self.call("recommend_products", product_ids=ids)
                self.assertIn("list of integer ids", content["error"])

    def test_outage_is_told_apart_from_bad_input(self) -> None:
        def execute(**tool_input) -> bool:
            outcome = agent_tools.execute(
                [make_source()], "view_products", {"source_id": "shop", **tool_input}
            )
            self.assertTrue(outcome.is_error)
            return outcome.unavailable

        self.assertFalse(execute(product_ids=[999]))
        cursor = mock.MagicMock()
        cursor.__enter__.return_value.execute.side_effect = [
            psycopg.OperationalError("server closed the connection"),
            psycopg.errors.QueryCanceled("statement timeout"),
            psycopg.DataError("bad value"),
        ]
        conn = mock.Mock(cursor=mock.Mock(return_value=cursor))
        with (
            mock.patch.object(agent_shopping.connector_sql, "session", REAL_SESSION),
            mock.patch("psycopg.connect", side_effect=[conn, conn, conn, psycopg.OperationalError]),
        ):
            outages = [execute(product_ids=[1]) for _ in range(4)]
        self.assertEqual(outages, [True, True, False, True])

    def test_voucher(self) -> None:
        applied = self.voucher([1, 2])
        self.assertEqual((applied["final_price"], applied["within_budget"]), (290.0, True))
        # Đúng bằng ngưỡng thì voucher vẫn áp dụng, như bộ chấm của ShoppingBench.
        self.assertEqual(self.voucher([1, 1])["final_price"], 140.0)
        self.assertEqual(self.voucher([1])["discount"], 0)
        capped = {"discount_type": "percentage", "discount_value": 50}
        self.assertEqual(self.voucher([1, 2], **capped)["discount"], 175.0)
        self.assertEqual(self.voucher([1, 2], **capped, discount_cap=40)["discount"], 40.0)

    def test_shop_voucher_needs_one_shop(self) -> None:
        scope = {"voucher_scope": "shop"}
        self.assertEqual(self.voucher([1, 2], **scope)["discount"], 60.0)
        self.assertEqual(self.voucher([2, 3], **scope)["discount"], 0)
        # Không rõ shop thì không coi là cùng shop.
        self.assertEqual(self.voucher([4], **scope, threshold=0)["discount"], 0)

    def test_voucher_rejects_fraction(self) -> None:
        content = self.voucher([1], discount_type="percentage", discount_value=0.14)
        self.assertIn("14 for 14%", content["error"])


def live() -> None:
    """Tính lại voucher của mọi testcase và tìm thử trên catalog thật."""
    from dotenv import load_dotenv

    from service import db as agent_db

    load_dotenv(ROOT / ".env")
    uri = os.environ["SHOP_PG_READER_URI"]
    tables = [{"name": "products", "description": "", "hidden_fields": []}]
    schemas = agent_connectors.inspect(AgentDataSourceTypeEnum.postgres, uri, "", tables)
    source = make_source(uri=uri, timeout_s=15, table_schemas=[s.model_dump() for s in schemas])
    assert agent_shopping.is_shop(source)

    def is_right(case: dict) -> bool:
        voucher = case["voucher"]
        fixed = voucher["discount_type"] == "fixed"
        tool_input = {
            "product_ids": [int(a["product_id"]) for a in case["answers"]],
            "budget": voucher["budget"],
            "voucher_scope": voucher["voucher_type"],
            "threshold": voucher["threshold"],
            "discount_type": voucher["discount_type"],
            "discount_value": (
                voucher["face_value"] if fixed else round(voucher["discount"] * 100, 6)
            ),
            "discount_cap": voucher["cap"],
        }
        row = agent_shopping.run(source, "check_voucher", tool_input).rows[0]
        expected = voucher["price_after_voucher"]
        return row["within_budget"] and abs(row["final_price"] - expected) < 0.02

    cases = list(agent_db.get_db().shopping_cases.find({"kind": "voucher"}))
    with ThreadPoolExecutor(6) as pool:
        n_right = sum(pool.map(is_right, cases))
    print(f"voucher: {n_right}/{len(cases)} đúng giá trong đáp án")
    result = agent_shopping.run(
        source, "find_products", {"query": "hybrid ghost crash cymbal B20 cast bronze"}
    )
    print("tìm kiếm:", result.rows[0]["title"])
    assert n_right == len(cases) and result.rows[0]["product_id"] == 591486855


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    if "--live" in sys.argv:
        live()
    else:
        unittest.main()
