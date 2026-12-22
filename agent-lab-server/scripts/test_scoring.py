"""Kiểm chứng bộ chấm BIRD: đáp án chuẩn phải đạt 100%, câu sai phải trượt đúng lý do.

Chạy: .venv/Scripts/python.exe scripts/test_scoring.py
Cần container BIRD (docker compose -f scoring/docker-compose.yml up -d --wait); không gọi LLM.
"""

import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.stdout.reconfigure(encoding="utf-8")

from schemas import AgentScoringCaseDto, AgentScoringFailReasonEnum as Reason  # noqa: E402
from service.scoring import bird, executor, grader  # noqa: E402

failures: list[str] = []


def check(name: str, ok: bool, detail: object = "") -> None:
    print(("PASS" if ok else "FAIL"), name, "" if ok else detail)
    if not ok:
        failures.append(name)


def gold_vs_gold(cases: list[AgentScoringCaseDto]) -> list[tuple[int, int, float, float]]:
    """(question_id, ex, f1, ms) khi lấy chính gold làm câu trả lời của model."""
    with executor.connect(cases[0].db_id) as conn:
        out = []
        for case in cases:
            grade = grader.grade(conn, grader.extract_sql(f"```sql\n{case.gold_sql}\n```"), case.gold_sql)
            out.append((case.question_id, grade.ex, grade.soft_f1, grade.gold.elapsed_ms))
        return out


started = time.time()
cases = bird.load_cases()
check("500 testcase", len(cases) == 500, len(cases))

by_db: dict[str, list[AgentScoringCaseDto]] = {}
for case in cases:
    by_db.setdefault(case.db_id, []).append(case)
with ThreadPoolExecutor(4) as pool:
    results = [r for part in pool.map(gold_vs_gold, by_db.values()) for r in part]
bad = [r for r in results if r[1] != 1 or r[2] != 1.0]
check("gold so với gold: EX = F1 = 100%", len(results) == 500 and not bad, bad[:10])
slow = max(results, key=lambda r: r[3])
print(f"     gold chậm nhất: câu {slow[0]}, {slow[3]:.0f} ms")

GOLD = "SELECT id, superhero_name FROM superhero WHERE id <= 3 ORDER BY id"
with executor.connect("superhero") as conn:
    def ex(sql: str) -> tuple[int, Reason | None]:
        grade = grader.grade(conn, sql, GOLD)
        return grade.ex, grade.fail_reason

    check("khác thứ tự dòng vẫn đúng", ex(GOLD + " DESC") == (1, None))
    check("thiếu dòng", ex(GOLD.replace("3", "2")) == (0, Reason.wrong_result))
    check("đổi thứ tự cột", ex(GOLD.replace("id, superhero_name", "superhero_name, id")) == (0, Reason.wrong_result))
    check("LIKE '%…%' chạy được", ex("SELECT id, superhero_name FROM superhero WHERE superhero_name LIKE '%a%'")[1] == Reason.wrong_result)
    check("sai tên bảng", ex("SELECT * FROM nope") == (0, Reason.sql_error))
    check("không có SQL", ex("") == (0, Reason.no_sql))
    check("hai câu lệnh bị chặn", ex("SELECT 1; SELECT 2") == (0, Reason.sql_error))
    for sql in ("DELETE FROM superhero", "CREATE TABLE x (a int)", "DROP TABLE superhero"):
        check(f"chặn ghi: {sql}", ex(sql) == (0, Reason.sql_error))
    extra = grader.grade(conn, "SELECT id, superhero_name, 'x' FROM superhero WHERE id <= 3 ORDER BY id", GOLD)
    check("thừa cột: EX = 0, F1 > 0", extra.ex == 0 and 0 < extra.soft_f1 < 1, extra.soft_f1)
    check("R-VES của gold nằm trong 0.75–1.25", 0.75 <= grader.measure_rves(conn, GOLD, GOLD) <= 1.25)
    executor.TIMEOUT_S, limit = 1, executor.TIMEOUT_S
    with executor.connect("superhero") as short:
        slow_grade = grader.grade(short, "SELECT count(*) FROM generate_series(1, 10000000000)", GOLD)
    executor.TIMEOUT_S = limit
    check("quá giờ", slow_grade.fail_reason == Reason.timeout, slow_grade.pred.error)

check("lấy khối SQL cuối", grader.extract_sql("```sql\nSELECT 1\n```\nfix:\n```sql\nSELECT 2;\n```") == "SELECT 2;")
check("không nhận văn xuôi", grader.extract_sql("I cannot answer") == "")

print(f"{'FAILED: ' + ', '.join(failures) if failures else 'All passed'} ({time.time() - started:.0f}s)")
sys.exit(bool(failures))
