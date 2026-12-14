"""Kiểm tra tool `search_cv` với Hugging Face giả, không gọi mạng.

Chạy: .venv/Scripts/python.exe scripts/test_cv_tools.py
Thêm `--live` để gọi thật Dataset Viewer API một lần (cần mạng).
"""

import io
import json
import sys
import unittest
import urllib.error
import urllib.parse
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from service.rag import cv_tools as agent_cv_tools  # noqa: E402

ROW = {
    "id": "0123456789abcdef", "Position": "Python Developer", "Primary Keyword": "Python",
    "Experience Years": 4.0, "English Level": "upper", "CV": "x" * 2000,
    "Moreinfo": "Django, Kafka", "Highlights": "", "Looking For": "remote",
}


class CvToolsTest(unittest.TestCase):
    def run_tool(self, tool_input: dict, reply: dict | Exception) -> tuple[dict, dict, dict]:
        """Chạy tool với API giả; trả (tham số URL, nội dung cho LLM, call cho UI)."""
        seen: dict = {}

        def fake_open(request, timeout=None):
            parsed = urllib.parse.urlsplit(request.full_url)
            seen.update(path=parsed.path, **urllib.parse.parse_qs(parsed.query))
            if isinstance(reply, Exception):
                raise reply
            return io.BytesIO(json.dumps(reply).encode())

        with mock.patch.object(agent_cv_tools.request, "urlopen", side_effect=fake_open):
            outcome = agent_cv_tools.execute(tool_input)
        return seen, json.loads(outcome.content), outcome.call

    def test_filters_become_one_where_clause(self) -> None:
        seen, content, call = self.run_tool(
            {
                "keywords": ["kafka", "c++"],
                "category": "Python",
                "min_years": 3,
                "english_levels": ["upper", "fluent"],
                "limit": 50,
            },
            {"rows": [{"row": ROW}], "num_rows_total": 42},
        )
        where = seen["where"][0]
        self.assertEqual(seen["path"], "/filter")
        self.assertIn("\"CV\" ILIKE '%kafka%'", where)
        self.assertIn("ILIKE '%c++%'", where)
        self.assertIn("\"Primary Keyword\"='Python'", where)
        self.assertIn('"Experience Years">=3.0', where)
        self.assertIn("(\"English Level\"='upper' OR \"English Level\"='fluent')", where)
        self.assertEqual(seen["length"], [str(agent_cv_tools.MAX_LIMIT)])
        self.assertEqual(content["total"], 42)
        # Cột ngoài COLUMNS không lộ ra; chữ dài bị cắt.
        self.assertNotIn("Looking For", content["rows"][0])
        self.assertLessEqual(len(content["rows"][0]["CV"]), agent_cv_tools.MAX_FIELD_CHARS + 1)
        self.assertTrue(call["ok"])
        self.assertTrue(call["truncated"])
        self.assertIsNone(call["source_type"])
        self.assertEqual(call["source_id"], "huggingface")
        self.assertEqual(call["query"], where)

    def test_keyword_cannot_break_out_of_the_string(self) -> None:
        seen, _, _ = self.run_tool(
            {"keywords": ["x' OR 1=1 --"]}, {"rows": [], "num_rows_total": 0}
        )
        self.assertNotIn("'x'", seen["where"][0])
        self.assertEqual(seen["where"][0].count("'"), 2 * len(agent_cv_tools.TEXT_COLUMNS))

    def test_no_filter_reads_rows(self) -> None:
        seen, content, call = self.run_tool(
            {}, {"rows": [{"row": ROW}], "num_rows_total": 1, "partial": True}
        )
        self.assertEqual(seen["path"], "/rows")
        self.assertNotIn("where", seen)
        self.assertEqual(call["query"], "(all CVs)")
        self.assertFalse(call["truncated"])
        self.assertIn("note", content)

    def test_bad_input_is_returned_to_the_llm(self) -> None:
        for tool_input in (
            {"category": "Cobol"},
            {"english_levels": ["native"]},
            {"min_years": "many"},
        ):
            with self.subTest(tool_input=tool_input):
                _, content, call = self.run_tool(tool_input, {"rows": []})
                self.assertIn("error", content)
                self.assertFalse(call["ok"])

    def test_api_error_is_readable(self) -> None:
        error = urllib.error.HTTPError(
            "https://x", 503, "busy", {}, io.BytesIO(b'{"error":"indexing"}')
        )
        _, content, call = self.run_tool({"keywords": ["go"]}, error)
        self.assertIn("503", content["error"])
        self.assertIn("indexing", call["error"])


def live() -> None:
    """Một lời gọi thật để biết API và tên cột vẫn đúng."""
    outcome = agent_cv_tools.execute({"category": "Python", "min_years": 5, "limit": 2})
    data = json.loads(outcome.content)
    if outcome.is_error:
        raise SystemExit(f"Live call failed: {data['error']}")
    missing = [c for c in agent_cv_tools.COLUMNS if data["rows"] and c not in data["rows"][0]]
    print(f"Live: total={data['total']} rows={len(data['rows'])} "
          f"elapsed={outcome.call['elapsed_ms']} ms missing_columns={missing}")
    if not data["rows"] or any(data["rows"][0][c] is None for c in ("id", "Position", "CV")):
        raise SystemExit("Live call returned no rows or unexpected columns")


if __name__ == "__main__":
    if "--live" in sys.argv:
        sys.argv.remove("--live")
        live()
    unittest.main()
