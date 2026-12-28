"""Kiểm tra tool tự tạo trên data source (không cần database thật).

Chạy: .venv/Scripts/python.exe scripts/test_data_source_tools.py
"""

import json
import os
import socket
import struct
import sys
import threading
import unittest
from contextlib import closing
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.stdout.reconfigure(encoding="utf-8")
os.environ.update(
    MONGODB_URI="mongomock://", GROQ_API_KEY="test", GEMINI_API_KEY="test",
    AGENT_DATA_SOURCES="1", AUTH_DEFAULT_USERNAME="tester",
    AUTH_DEFAULT_PASSWORD="Scoring@test1",
)  # fmt: skip

import psycopg  # noqa: E402
import sqlglot  # noqa: E402
from bson import ObjectId  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from pymysql.connections import Connection as MySqlConnection  # noqa: E402

import main as app_main  # noqa: E402
from schemas import AgentSqlRowsDto  # noqa: E402
from service import db as agent_db  # noqa: E402
from service.connectors import huggingface, mongo, sql  # noqa: E402
from service.rag import custom_tools, tools  # noqa: E402

FIELDS = ["name", "status", "city", "age", "joined"]
EVIL = "x' OR 1=1 -- \\' */ %s :word ; DROP TABLE users"


def param(name: str, type_: str = "string", required: bool = True) -> dict:
    return {"name": name, "type": type_, "description": "", "required": required}


def tool(query: str, *parameters: dict, **extra) -> dict:
    return {
        "name": "find_users", "description": "Find users", "parameters": list(parameters),
        "table": "", "query": query, "order_by": "", **extra,
    }  # fmt: skip


def source(type_: str, **extra) -> dict:
    return {
        "_id": ObjectId(), "name": "Staff", "type": type_, "uri": "postgresql://r:x@db/x",
        "database": "", "all_tables": False, "row_limit": 2, "timeout_s": 5,
        "tables": [{"name": "users", "description": "", "hidden_fields": ["salary"]}],
        "table_schemas": [
            {"name": "users", "n_rows": 3, "fields": [{"name": f, "type": "text"} for f in FIELDS]}
        ],
        **extra,
    }  # fmt: skip


class FakeMySql(MySqlConnection):
    """Kết nối thật của PyMySQL nhưng chưa mở socket: đủ để escape giá trị."""

    def __init__(self) -> None:
        super().__init__(defer_connect=True)
        self.server_status = 0

    def close(self) -> None:
        pass


def postgres_connection() -> psycopg.Connection:
    """
    Kết nối psycopg thật tới một server giả chỉ biết bắt tay: đủ để driver escape giá trị theo
    kết nối, không chạy được truy vấn.
    """

    def message(kind: bytes, body: bytes) -> bytes:
        return kind + struct.pack("!i", len(body) + 4) + body

    def serve() -> None:
        with closing(listener.accept()[0]) as peer:
            peer.recv(4096)
            settings = {"client_encoding": "UTF8", "standard_conforming_strings": "on"}
            peer.sendall(
                message(b"R", struct.pack("!i", 0))
                + b"".join(
                    message(b"S", f"{k}\0{v}\0".encode()) for k, v in settings.items()
                )
                + message(b"Z", b"I")
            )
            peer.recv(4096)

    listener = socket.create_server(("127.0.0.1", 0))
    threading.Thread(target=serve, daemon=True).start()
    port = listener.getsockname()[1]
    return psycopg.connect(
        f"host=127.0.0.1 port={port} user=x dbname=x sslmode=disable gssencmode=disable",
        autocommit=True,
    )


class SqlToolTest(unittest.TestCase):
    """Dùng escape thật của PyMySQL; câu SQL sau khi điền phải vẫn là một câu như câu mẫu."""

    def run_tool(self, item: dict, arguments: dict, type_: str = "mysql") -> str:
        ran = []

        def fetch(conn: object, text: str, params: tuple = ()) -> AgentSqlRowsDto:
            ran.append((text, params))
            return AgentSqlRowsDto(["name"], [("An",)])

        connect = FakeMySql if type_ == "mysql" else postgres_connection
        with mock.patch.object(sql, "_connect", lambda *a: connect()), mock.patch.object(
            sql, "_fetch", fetch
        ):
            result = custom_tools.run(source(type_), item, arguments)
        self.assertEqual(ran, [(result.query, ())])
        return result.query

    def test_values_are_escaped(self) -> None:
        item = tool("SELECT name FROM users WHERE name = :word", param("word"))
        query = self.run_tool(item, {"word": EVIL})
        statement = sqlglot.parse(query, read="mysql")
        self.assertEqual(len(statement), 1)
        literal = statement[0].args["where"].this.expression
        self.assertEqual((literal.key, literal.this), ("literal", EVIL))
        self.assertIn("LIMIT 3", query)

    def test_types_percent_and_keyword_names(self) -> None:
        item = tool(
            "SELECT name FROM users WHERE name LIKE 'A%' AND age % 2 = :n AND joined >= :from "
            "AND (:city IS NULL OR city = :city) AND status <> ':n'",
            param("n", "integer"), param("from", "date"), param("city", required=False),
        )  # fmt: skip
        query = self.run_tool(item, {"n": "1", "from": "2026-01-31"})
        for part in ("'A%'", "% 2 = 1", ">= '2026-01-31'", "NULL IS NULL", "':n'"):
            self.assertIn(part, query)

    def test_limit_parameter_is_kept_and_capped(self) -> None:
        item = tool("SELECT name FROM users LIMIT :n", param("n", "integer"))
        query = self.run_tool(item, {"n": 100000})
        self.assertRegex(query, r"LIMIT 100000\) AS _q LIMIT 3$")

    def test_postgres_values_are_escaped(self) -> None:
        item = tool(
            "SELECT name FROM users WHERE joined >= :day::date AND name ILIKE '%' || :word || '%' "
            "AND (:age IS NULL OR age > :age) LIMIT :n",
            param("day", "date"), param("word"), param("age", "integer", required=False),
            param("n", "integer"),
        )  # fmt: skip
        custom_tools.check(source("postgres"), item)
        query = self.run_tool(item, {"day": "2026-01-01", "word": EVIL, "n": 5}, "postgres")
        statements = sqlglot.parse(query, read="postgres")
        self.assertEqual(len(statements), 1)
        # Backslash trong giá trị: psycopg ghi dạng E'…', trong đó `\\\\` là một dấu.
        for part in ("'2026-01-01'", "'%' ||", "x'' OR 1=1", "NULL IS NULL", "LIMIT 5) AS _q LIMIT 3"):
            self.assertIn(part, query)
        self.assertFalse(list(statements[0].find_all(sqlglot.exp.Drop)))

    def test_bad_templates(self) -> None:
        word = param("word")
        cases = {
            "SELECT name FROM users WHERE name = ':word'": "does not use :word",
            "SELECT name FROM users": "does not use :word",
            "SELECT name FROM users WHERE city = :word AND age = :age": "uses :age",
            "SELECT name FROM users WHERE name = 'a\\' :word' OR 1 = :word": "inside quotes",
            "SELECT name FROM users /* :word */ WHERE name = :word": "inside quotes",
            "SELECT name AS :word FROM users": "inside quotes",
            "SELECT name FROM :word": "':word' is not allowed",
            "SELECT salary FROM users WHERE name = :word": "hidden",
            "SELECT name FROM secrets WHERE name = :word": "not allowed",
            "DELETE FROM users WHERE name = :word": "Only SELECT",
            "SELECT 1; SELECT name FROM users WHERE name = :word": "exactly one",
            "": "does not use",
        }
        for query, message in cases.items():
            with self.subTest(query), self.assertRaises(ValueError) as caught:
                custom_tools.check(source("mysql"), tool(query, word))
            self.assertIn(message, str(caught.exception))
        with self.assertRaisesRegex(ValueError, "exactly one|required"):
            custom_tools.check(source("mysql"), tool(""))

    def test_bad_arguments(self) -> None:
        item = tool(
            "SELECT name FROM users WHERE age > :n AND joined > :day",
            param("n", "integer"), param("day", "date"),
        )  # fmt: skip
        for arguments, message in (
            ({"n": 1}, "day is required"),
            ({"n": 1.5, "day": "2026-01-01"}, "n must be a whole number"),
            ({"n": True, "day": "2026-01-01"}, "n must be a whole number"),
            ({"n": 1, "day": "yesterday"}, "day must be a date"),
            ({"n": 1, "day": "2026-01-01", "x": 1}, "Unknown parameter: x"),
        ):
            with self.subTest(arguments), self.assertRaisesRegex(ValueError, message):
                self.run_tool(item, arguments)


class MongoToolTest(unittest.TestCase):
    def setUp(self) -> None:
        self.source = source("mongodb", uri="mongomock://staff")
        users = mongo._client("mongomock://staff")["staff"]["users"]
        users.delete_many({})
        users.insert_many([
            {"name": "An", "status": "active", "age": 30, "salary": 1},
            {"name": "Bo", "status": "left", "age": 40, "salary": 2},
        ])
        self.tool = tool(
            '[{"$match": {"status": ":status", "age": {"$gte": ":age"}}}, {"$sort": {"name": 1}}]',
            param("status", required=False), param("age", "integer", required=False),
            table="users",
        )  # fmt: skip

    def names(self, arguments: dict) -> list[str]:
        return [r["name"] for r in custom_tools.run(self.source, self.tool, arguments).rows]

    def test_filters_and_omitted_parameters(self) -> None:
        custom_tools.check(self.source, self.tool)
        self.assertEqual(self.names({"status": "active", "age": 30}), ["An"])
        self.assertEqual(self.names({"age": 35}), ["Bo"])
        self.assertEqual(self.names({}), ["An", "Bo"])

    def test_values_cannot_become_operators(self) -> None:
        with self.assertRaisesRegex(ValueError, "status must be a text"):
            self.names({"status": {"$ne": "x"}})
        self.assertEqual(self.names({"status": '{"$ne": "x"}'}), [])
        with self.assertRaisesRegex(ValueError, "hidden"):
            self.names({"status": "$salary"})

    def test_bad_templates(self) -> None:
        for query, table, message in (
            ("nope", "users", "not valid JSON"),
            ('{"$match": {}}', "users", "list of stages"),
            ('[{"$out": "x"}]', "users", "not allowed"),
            ('[{"$match": {"salary": 1}}]', "users", "hidden"),
            ("[]", "other", "not allowed"),
        ):
            with self.subTest(query), self.assertRaisesRegex(ValueError, message):
                custom_tools.check(self.source, tool(query, table=table))


class HuggingFaceToolTest(unittest.TestCase):
    def test_where_clause(self) -> None:
        sent = []

        def get(path: str, params: dict, timeout: float) -> dict:
            sent.append((path, params))
            return {"rows": [{"row": {"name": "An"}}], "num_rows_total": 7}

        item = tool(
            "name = :word AND (:age IS NULL OR age > :age)", param("word"),
            param("age", "integer", required=False), table="users", order_by="age DESC",
        )  # fmt: skip
        hub = source("huggingface", uri="https://huggingface.co/datasets/a/b")
        custom_tools.check(hub, item)
        with mock.patch.object(huggingface, "_get", get):
            result = custom_tools.run(hub, item, {"word": "O'Neil :age"})
        where = sent[0][1]["where"]
        self.assertEqual(where, "name = 'O''Neil :age' AND (NULL IS NULL OR age > NULL)")
        self.assertEqual((sent[0][0], sent[0][1]["orderby"], result.total), ("filter", "age DESC", 7))
        with self.assertRaisesRegex(ValueError, "inside quotes"):
            custom_tools.check(hub, tool("name = 1 -- :word\n OR name = :word", param("word"), table="users"))


class ToolApiTest(unittest.TestCase):
    def setUp(self) -> None:
        self.db = agent_db.get_db()
        self.client = TestClient(app_main.app)
        login = self.client.post(
            "/api/auth/login", json={"username": "tester", "password": "Scoring@test1"}
        ).json()
        self.client.headers["Authorization"] = f"Bearer {login['token']}"
        self.db.data_sources.delete_many({})
        now = agent_db.now()
        self.source = source(
            "mongodb", uri="mongomock://staff", description="", created_at=now, updated_at=now,
            owner_id=self.db.users.find_one({"username": "tester"})["_id"],
        )  # fmt: skip
        self.db.data_sources.insert_one(self.source)
        self.url = f"/api/data-sources/{self.source['_id']}/tools"
        self.body = tool('[{"$match": {"status": ":status"}}]', param("status"), table="users")
        users = mongo._client("mongomock://staff")["staff"]["users"]
        users.delete_many({})
        users.insert_one({"name": "An", "status": "active"})

    def test_create_edit_delete(self) -> None:
        self.assertEqual(self.client.get(self.url[:-6]).json()["tools"], [])
        created = self.client.post(self.url, json=self.body)
        self.assertEqual(created.status_code, 201, created.text)
        tool_id = created.json()["tools"][0]["id"]
        again = self.client.post(self.url, json=self.body)
        self.assertEqual((again.status_code, "already has" in again.text), (400, True))
        edited = self.client.put(f"{self.url}/{tool_id}", json=self.body | {"description": "New"})
        self.assertEqual(edited.json()["tools"][0]["description"], "New")
        self.assertEqual(edited.json()["tools"][0]["id"], tool_id)
        self.assertEqual(self.client.put(f"{self.url}/nope", json=self.body).status_code, 404)
        for name in ("query_mongo", "read_drive", "find_products"):
            response = self.client.post(self.url, json=self.body | {"name": name})
            self.assertIn("built-in", response.text)
        self.assertEqual(self.client.delete(f"{self.url}/{tool_id}").json()["tools"], [])

    def test_only_the_owner_can_change_tools(self) -> None:
        self.db.data_sources.update_one({}, {"$set": {"owner_id": ObjectId()}})
        test = {"tool": self.body, "arguments": {"status": "active"}}
        self.assertEqual(self.client.post(self.url, json=self.body).status_code, 403)
        self.assertEqual(self.client.post(f"{self.url}/test", json=test).status_code, 403)
        self.assertEqual(self.client.delete(f"{self.url}/x").status_code, 403)

    def test_try_before_saving(self) -> None:
        call = self.client.post(
            f"{self.url}/test", json={"tool": self.body, "arguments": {"status": "active"}}
        ).json()
        self.assertEqual((call["ok"], call["rows"][0]["name"]), (True, "An"))
        call = self.client.post(f"{self.url}/test", json={"tool": self.body, "arguments": {}}).json()
        self.assertEqual((call["ok"], call["error"]), (False, "Parameter status is required"))
        self.assertEqual(self.client.get(self.url[:-6]).json()["tools"], [])

    def test_agent_sees_and_calls_tools(self) -> None:
        mine = self.source | {"tools": [self.body]}
        other = self.source | {"_id": ObjectId(), "name": "Other", "tools": [self.body]}
        built = tools.build_tools([mine, other])
        self.assertEqual([t.name for t in built], ["query_mongo", "find_users", "find_users_2"])
        self.assertEqual(built[1].input_schema["required"], ["status"])
        self.assertIn("find_users, find_users_2", tools.system_section([mine, other]))
        outcome = tools.execute([mine, other], "find_users_2", {"status": "active"})
        self.assertEqual((outcome.is_error, outcome.call["source_name"]), (False, "Other"))
        self.assertEqual(json.loads(outcome.content)["row_count"], 1)
        self.assertNotIn("prepared query", tools.system_section([self.source]))


if __name__ == "__main__":
    unittest.main()
