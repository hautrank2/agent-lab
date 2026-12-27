"""Kiểm tra API, worker và lịch sử chấm điểm bằng LLM giả (không tốn token, MongoDB trong RAM).

Chạy: .venv/Scripts/python.exe scripts/test_scoring_api.py
Cần container BIRD (docker compose -f scoring/docker-compose.yml up -d --wait).
"""

import io
import os
import sys
import time
from pathlib import Path

os.environ.update(
    MONGODB_URI="mongomock://", GROQ_API_KEY="test", AUTH_DEFAULT_USERNAME="tester",
    AUTH_DEFAULT_PASSWORD="Scoring@test1",
)
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
sys.stdout.reconfigure(encoding="utf-8")

import httpx2 as httpx  # noqa: E402
import openai  # noqa: E402
import openpyxl  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import main  # noqa: E402
from service import db as agent_db  # noqa: E402
from service.scoring import bird, datasets, executor, worker  # noqa: E402

failures: list[str] = []


def check(name: str, ok: bool, detail: object = "") -> None:
    print(("PASS" if ok else "FAIL"), name, "" if ok else detail)
    if not ok:
        failures.append(name)


# Dữ liệu theo cấu trúc cũ (chưa có scoring_datasets) để kiểm tra bước chuyển đổi.
old_db = agent_db.get_db()
old_db.scoring_cases.create_index([("dataset_version", 1), ("question_id", 1)], unique=True)
old_case = old_db.scoring_cases.insert_one({"dataset_version": "bird-mini-dev-pg-2026-10", **bird.load_cases()[0]._asdict()}).inserted_id
old_run = old_db.scoring_runs.insert_one({"owner_id": None}).inserted_id

client = TestClient(main.app)
check("cần đăng nhập", client.get("/api/scoring/datasets").status_code == 401)
login = client.post("/api/auth/login", json={"username": "tester", "password": "Scoring@test1"})
client.headers["Authorization"] = f"Bearer {login.json()['token']}"

sets = client.get("/api/scoring/datasets").json()
check("có hai bộ đề", [(d["name"], d["kind"], d["n_cases"]) for d in sets] == [("BIRD Mini-Dev", "sql", 500), ("ShoppingBench", "shopping", 750)], sets)
DATASET = sets[0]["id"]
listing = client.get(f"/api/scoring/datasets/{DATASET}/cases").json()
moved = old_db.scoring_cases.find_one({"_id": old_case})
check("chuyển dữ liệu cũ, giữ nguyên id", str(moved["dataset_id"]) == DATASET and "dataset_version" not in moved and old_db.scoring_cases.count_documents({}) == 500)
check("chuyển run cũ", str(old_db.scoring_runs.find_one({"_id": old_run})["dataset_id"]) == DATASET)
check("bỏ index cũ", "dataset_version_1_question_id_1" not in old_db.scoring_cases.index_information())
old_db.scoring_runs.delete_one({"_id": old_run})
cases = [c for c in listing["cases"] if c["db_id"] == "superhero"]
check("500 testcase, database sẵn sàng", len(listing["cases"]) == 500 and listing["database_error"] is None, listing["database_error"])
check("danh sách không lộ gold SQL", "gold_sql" not in listing["cases"][0])
gold = {c["id"]: client.get(f"/api/scoring/cases/{c['id']}").json()["gold_sql"] for c in cases[:4]}
by_question = {c["question"]: c["id"] for c in cases[:4]}

# LLM giả: `script` quyết định câu trả lời cho từng lượt gọi.
script: list = []
seen: list = []


def fake_stream(target, messages, temperature, tools=None, execute=None):
    seen.append((target, messages, tools))
    step = script.pop(0)
    if isinstance(step, Exception):
        raise step
    if callable(step):
        calls = []

        def run_tool(name, tool_input):
            outcome = execute(name, tool_input)
            calls.append(outcome.call)
            return outcome

        step = step(messages, run_tool)
        for call in calls:
            yield "tool_result", call
    yield "delta", {"text": step}
    yield "usage", {"input_tokens": 1000, "output_tokens": 100}


worker.agent_llm.stream_chat = fake_stream


def rate_limit(seconds: float) -> openai.RateLimitError:
    response = httpx.Response(429, headers={"retry-after": str(seconds)}, request=httpx.Request("POST", "http://x"))
    return openai.RateLimitError("limit", response=response, body=None)


def start(ids: list[str], **body) -> str:
    res = client.post("/api/scoring/runs", json={"dataset_id": DATASET, "case_ids": ids, "model": "openai/gpt-oss-120b", **body})
    assert res.status_code == 201, res.text
    return res.json()["id"]


def wait(run_id: str, *statuses: str) -> dict:
    for _ in range(200):
        data = client.get(f"/api/scoring/runs/{run_id}").json()
        if data["run"]["status"] in statuses:
            return data
        time.sleep(0.05)
    raise TimeoutError(data["run"])


a, b, c, d = [x["id"] for x in cases[:4]]

script[:] = [f"```sql\n{gold[a]}\n```", "```sql\nSELECT 1\n```", "```sql\nSELECT nope\n```", "I do not know"]
first = start([a, b, c, d])
data = wait(first, "done")
check("passed / failed đúng từng câu", [r["status"] for r in data["results"]] == ["passed", "failed", "failed", "failed"], data["results"])
check("lý do trượt", [r["fail_reason"] for r in data["results"]] == [None, "wrong_result", "sql_error", "no_sql"], data["results"])
run = data["run"]
check("tổng và điểm", run["totals"] == {"total": 4, "passed": 1, "failed": 3, "error": 0} and run["metrics"]["ex"] == 25, run)
check("token và chi phí", run["metrics"]["input_tokens"] == 4000 and abs(run["metrics"]["cost_usd"] - (4000 * 0.33 + 400 * 0.71) / 1e6) < 1e-9, run["metrics"])
check("LLM không thấy gold SQL", all(gold[i] not in str(m) for i, (_, m, _) in zip((a, b, c, d), seen)))

script[:] = [f"```sql\n{gold[b]}\n```"]
second = start([b])
wait(second, "done")
detail = client.get(f"/api/scoring/cases/{b}").json()
check("lịch sử giữ cả hai lần, mới nhất trước", [r["status"] for r in detail["results"]] == ["passed", "failed"], detail["results"])
check("chi tiết có SQL và hai bảng", detail["results"][1]["llm_sql"] == "SELECT 1" and detail["results"][1]["gold"]["n_rows"] > 0 and detail["results"][1]["pred"]["rows"] == [[1]])
latest = {r["case_id"]: r["status"] for r in client.get(f"/api/scoring/datasets/{DATASET}/results").json()}
check("trạng thái mới nhất", latest == {a: "passed", b: "passed", c: "failed", d: "failed"}, latest)
check("danh sách run", [r["id"] for r in client.get("/api/scoring/runs").json()] == [second, first])

script[:] = [f"```sql\n{gold[a]}\n```", rate_limit(3600), f"```sql\n{gold[b]}\n```"]
third = start([a, b])
data = wait(third, "paused")
check("hết hạn mức: tạm dừng, không tính failed", [r["status"] for r in data["results"]] == ["passed", "pending"] and data["run"]["resume_at"] and data["run"]["totals"]["failed"] == 0, data)
check("chạy tiếp", client.post(f"/api/scoring/runs/{third}/resume").status_code == 200)
data = wait(third, "done")
check("chạy tiếp chỉ câu còn lại", data["run"]["totals"]["passed"] == 2 and not script, data["run"])
check("không chạy tiếp run đã xong", client.post(f"/api/scoring/runs/{third}/resume").status_code == 400)

script[:] = [rate_limit(0.01), f"```sql\n{gold[a]}\n```"]
fourth = start([a])
wait(fourth, "paused")
check("tự chạy tiếp khi hết giờ chờ", wait(fourth, "done")["run"]["totals"]["passed"] == 1)

script[:] = [RuntimeError("boom")] * 3 + ["unused"]
fifth = start([a, b, c, d])
data = wait(fifth, "error")
check("3 lỗi liền: dừng run, câu cuối còn pending", [r["status"] for r in data["results"]] == ["error"] * 3 + ["pending"] and data["run"]["metrics"]["ex"] is None, data)

started = []


def slow(messages, execute):
    started.append(1)
    time.sleep(0.5)
    return "```sql\nSELECT 1\n```"


script[:] = [slow, "unused"]
sixth = start([a, b])
while not started:
    time.sleep(0.01)
client.post(f"/api/scoring/runs/{sixth}/stop")
time.sleep(1)
data = client.get(f"/api/scoring/runs/{sixth}").json()
check("dừng: giữ câu đang chạy, không chạy câu sau", data["run"]["status"] == "stopped" and [r["status"] for r in data["results"]] == ["failed", "pending"], data)

uri, executor.DEFAULT_URI = executor.DEFAULT_URI, "postgresql://x:x@127.0.0.1:1"
seventh = start([a])
data = wait(seventh, "error")
check("database tắt: báo lỗi run, câu vẫn pending", data["results"][0]["status"] == "pending" and "docker compose" in data["run"]["error"], data)
check("trang vẫn mở được khi database tắt", "docker compose" in client.get(f"/api/scoring/datasets/{DATASET}/cases").json()["database_error"])
executor.DEFAULT_URI = uri

# Chế độ agent: chạy tool thật trên database BIRD.
owner = agent_db.get_db().users.find_one()["_id"]
agent_id = agent_db.get_db().agents.insert_one({"name": "SQL bot", "owner_id": owner, "system_prompt": "You are a SQL expert.", "temperature": 0.1}).inserted_id
card = next(x for x in listing["cases"] if x["db_id"] == "card_games")
prompt_seen = []


def use_tool(messages, execute):
    prompt_seen.append(messages[0]["content"])
    source_id = seen[-1][2][0].input_schema["properties"]["source_id"]["enum"][0]
    outcome = execute("query_sql", {"source_id": source_id, "sql": "SELECT isalternative FROM cards WHERE name LIKE '%a%' LIMIT 1"})
    prompt_seen.append(outcome)
    return "```sql\nSELECT 1\n```"


script[:] = [use_tool]
eighth = start([card["id"]], mode="agent", agent_id=str(agent_id))
wait(eighth, "done")
check("agent thấy cột isalternative và truy vấn được", "isalternative" in prompt_seen[0] and not prompt_seen[1].is_error, prompt_seen[1:])
check("agent không thấy database khác", "superhero" not in prompt_seen[0])
check("mode agent cần chọn agent", client.post("/api/scoring/runs", json={"dataset_id": DATASET, "case_ids": [a], "mode": "agent"}).status_code == 400)
check("testcase lạ", client.post("/api/scoring/runs", json={"dataset_id": DATASET, "case_ids": ["0" * 24]}).status_code == 400)

# Bộ thứ hai: cùng question_id vẫn được, không lẫn sang bộ đầu.
other = [c._replace(question=f"Other: {c.question}") for c in bird.load_cases()[:3]]
datasets.DATASETS.append(datasets.DATASETS[0]._replace(key="other", name="Other", n_cases=3, load=lambda: other))
datasets._ready = False
sets = client.get("/api/scoring/datasets").json()
second_id = next(d["id"] for d in sets if d["key"] == "other")
second_cases = client.get(f"/api/scoring/datasets/{second_id}/cases").json()["cases"]
check("bộ thứ hai có testcase riêng", len(sets) == 3 and len(second_cases) == 3 and second_cases[0]["question"].startswith("Other: "))
check("không trộn testcase giữa hai bộ", client.post("/api/scoring/runs", json={"dataset_id": DATASET, "case_ids": [second_cases[0]["id"]]}).status_code == 400)
script[:] = ["none"]
ninth = start([second_cases[0]["id"]], dataset_id=second_id)
ninth_run = wait(ninth, "done")
check("run ghi đúng bộ đề và nội dung câu hỏi", ninth_run["run"]["dataset_name"] == "Other" and ninth_run["results"][0]["case"]["question"].startswith("Other: "), ninth_run)
check("kết quả mới nhất tách theo bộ", len(client.get(f"/api/scoring/datasets/{second_id}/results").json()) == 1 and second_cases[0]["id"] not in [r["case_id"] for r in client.get(f"/api/scoring/datasets/{DATASET}/results").json()])
check("bộ đề không tồn tại", client.get("/api/scoring/datasets/" + "0" * 24 + "/cases").status_code == 404)

# Báo cáo
agent_db.get_db().scoring_results.update_one({"run_id": agent_db.oid(first), "fail_reason": "sql_error"}, {"$set": {"llm_sql": "=1+1\x07"}})
res = client.get(f"/api/scoring/runs/{first}/report?format=xlsx")
book = openpyxl.load_workbook(io.BytesIO(res.content))
sheet = book["Test cases"]
column = {cell.value: i for i, cell in enumerate(sheet[1])}
body = list(sheet.iter_rows(min_row=2))
check("Excel đủ 4 câu", [r[column["Result"]].value for r in body] == ["passed", "failed", "failed", "failed"])
cell = body[2][column["Model SQL"]]
check("SQL của LLM không thành công thức Excel", cell.value == "=1+1" and cell.data_type == "s", (cell.value, cell.data_type))
overview = {r[0].value: r[1].value for r in book["Summary"].iter_rows(max_col=2)}
check("Excel: điểm khớp run", overview["EX %"] == 25 and overview["Passed"] == 1 and overview["superhero"] == 4, overview)
md = client.get(f"/api/scoring/runs/{first}/report?format=md").text
check("Markdown: chỉ câu sai kèm SQL và lý do", md.count("Gold SQL:") == 3 and "Row count 1, gold has" in md and "SQL error: " in md, md[:3000])
agent_md = client.get(f"/api/scoring/runs/{eighth}/report?format=md").text
check("báo cáo chế độ agent", "Database queries by agent | 1 |" in agent_md, agent_md[:900])
check("báo cáo run dở ghi rõ thiếu câu", "Incomplete: 1 of 2" in client.get(f"/api/scoring/runs/{sixth}/report?format=md").text)
check("run chưa chấm câu nào: báo lỗi", client.get(f"/api/scoring/runs/{seventh}/report").status_code == 400)
sample = Path(sys.argv[1]) if len(sys.argv) > 1 else None
if sample:  # lưu file mẫu để xem bằng mắt
    sample.with_suffix(".xlsx").write_bytes(res.content)
    sample.with_suffix(".md").write_text(md, encoding="utf-8")

agent_db.get_db().scoring_runs.update_many({}, {"$set": {"owner_id": agent_db.oid("0" * 24)}})
check("không đọc được run của người khác", client.get(f"/api/scoring/runs/{first}").status_code == 404 and client.get(f"/api/scoring/runs/{first}/report").status_code == 404)

print(f"FAILED: {', '.join(failures)}" if failures else "All passed")
sys.stdout.flush()
os._exit(bool(failures))  # không đợi luồng nền của worker
