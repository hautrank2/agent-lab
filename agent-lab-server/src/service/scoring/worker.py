"""Worker nền chạy các run chấm điểm: từng câu một, lưu ngay sau mỗi câu.

queued → running → done | stopped | error, hoặc paused khi hết hạn mức LLM rồi tự chạy tiếp ở
`resume_at`. Server khởi động lại thì run đang dở được xếp hàng lại từ câu chưa chấm.

Lỗi hạ tầng (mạng, hạn mức, database tắt) không bao giờ biến thành `failed`: `failed` chỉ có
nghĩa là model trả lời sai.
"""

import logging
import re
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

import psycopg
from bson import ObjectId
from pymongo import ReturnDocument

from schemas import (
    AgentDataSourceTypeEnum,
    AgentLlmProviderEnum,
    AgentScoringDatasetKindEnum as DatasetKind,
    AgentScoringExecutionDto,
    AgentScoringMetricsModel,
    AgentScoringModeEnum,
    AgentScoringResultStatusEnum as ResultStatus,
    AgentScoringRunStatusEnum as RunStatus,
    AgentScoringTableModel,
    AgentScoringTotalsModel,
)
from service import connectors as agent_connectors
from service import db as agent_db
from service import llm as agent_llm
from service.rag import shopping_tools as agent_shopping
from service.rag import tools as agent_tools
from service.scoring import datasets as scoring_datasets
from service.scoring import executor as scoring_executor
from service.scoring import grader as scoring_grader
from service.scoring import metrics as scoring_metrics
from service.scoring import shopping as scoring_shopping

logger = logging.getLogger(__name__)

UNFINISHED = [
    ResultStatus.pending.value, ResultStatus.running.value, ResultStatus.error.value
]
PREVIEW_ROWS = 20
MAX_ANSWER_CHARS = 20_000
LLM_RETRIES = 5  # SDK tự chờ theo Retry-After khi chạm giới hạn mỗi phút
MAX_ERRORS_IN_A_ROW = 3

# USD / 1 triệu token (vào, ra), giá Groq niêm yết ngày 2026-12-22.
# Model không có ở đây thì chi phí để trống.
PRICES = {
    "openai/gpt-oss-120b": (0.33, 0.71),
}

_AGENT_QUESTION = """{question}{evidence}

Explore the database with the query tool if needed. Select exactly the columns the question asks \
for, in the order asked, with no extra columns. Finish with one complete PostgreSQL query that \
answers the question, in a ```sql code block. Only that last query is graded; do not add a LIMIT \
that the question does not ask for."""

_executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="agent-scoring")


# ======================= Hàng đợi =======================


def enqueue(run_id: ObjectId) -> None:
    """Gửi run (đang `queued`) vào worker."""
    _executor.submit(_run_safe, run_id)


def requeue(run_id: ObjectId) -> None:
    """Đưa một run không hoạt động về `queued` rồi xếp hàng."""
    changed = agent_db.get_db().scoring_runs.update_one(
        {"_id": run_id, "status": {"$nin": [RunStatus.queued.value, RunStatus.running.value]}},
        {"$set": {
            "status": RunStatus.queued.value, "error": None,
            "resume_at": None, "finished_at": None,
        }},
    )
    if changed.modified_count:
        enqueue(run_id)


def _wake_later(run_id: ObjectId, seconds: float) -> None:
    def wake() -> None:
        # Người dùng có thể đã dừng hoặc tự chạy tiếp trong lúc chờ.
        try:
            query = {"_id": run_id, "status": RunStatus.paused.value}
            if agent_db.get_db().scoring_runs.find_one(query):
                requeue(run_id)
        except Exception:
            logger.exception("Cannot resume scoring run %s", run_id)

    timer = threading.Timer(max(seconds, 1), wake)
    timer.daemon = True
    timer.start()


def requeue_pending() -> None:
    """Run đang dở khi server tắt → xếp hàng lại; run tạm dừng → hẹn giờ lại."""
    try:
        db = agent_db.get_db()
        db.scoring_runs.update_many(
            {"status": RunStatus.running.value}, {"$set": {"status": RunStatus.queued.value}}
        )
        for run in db.scoring_runs.find({"status": RunStatus.queued.value}, {"_id": 1}):
            enqueue(run["_id"])
        for run in db.scoring_runs.find({"status": RunStatus.paused.value}):
            _wake_later(run["_id"], (run["resume_at"] - agent_db.now()).total_seconds())
    except Exception:
        logger.exception("Cannot requeue pending scoring runs")


agent_db.register_on_connect(requeue_pending)


# ======================= Chạy một run =======================


def _finish(run_id: ObjectId, status: RunStatus, error: str | None = None, **fields: object) -> None:
    """Đổi trạng thái cuối, trừ khi người dùng đã bấm dừng trước đó."""
    agent_db.get_db().scoring_runs.update_one(
        {"_id": run_id, "status": RunStatus.running.value},
        {"$set": {
            "status": status.value, "error": error, "finished_at": agent_db.now(), **fields,
        }},
    )


def _summarize(run_id: ObjectId) -> None:
    """Tính lại tổng và điểm của run từ các câu đã chấm."""
    db = agent_db.get_db()
    records = list(db.scoring_results.find(
        {"run_id": run_id},
        {"status": 1, "soft_f1": 1, "rves_reward": 1, "rule_score": 1, "usage": 1, "cost_usd": 1},
    ))
    count = {
        s: sum(r["status"] == s for r in records) for s in ("passed", "failed", "error")
    }
    graded = [r for r in records if r["status"] in ("passed", "failed")]
    costs = [r["cost_usd"] for r in graded if r.get("cost_usd") is not None]
    metrics = AgentScoringMetricsModel(
        input_tokens=sum(r["usage"]["input_tokens"] for r in graded),
        output_tokens=sum(r["usage"]["output_tokens"] for r in graded),
        cost_usd=sum(costs) if costs else None,
    )
    if graded:
        metrics.ex = 100 * count["passed"] / len(graded)
        # Mỗi run chỉ thuộc một bộ đề, nên mọi câu có cùng loại điểm.
        if graded[0].get("rule_score") is not None:
            metrics.rule_score = 100 * sum(r["rule_score"] for r in graded) / len(graded)
        else:
            metrics.soft_f1 = 100 * sum(r["soft_f1"] for r in graded) / len(graded)
            metrics.r_ves = scoring_metrics.rves_score([r["rves_reward"] or 0 for r in graded])
    totals = AgentScoringTotalsModel(total=len(records), **count)
    db.scoring_runs.update_one(
        {"_id": run_id},
        {"$set": {"totals": totals.model_dump(), "metrics": metrics.model_dump()}},
    )


def _table(execution: AgentScoringExecutionDto) -> dict | None:
    if execution.fail_reason:
        return None
    rows = [agent_connectors.to_json(row, set()) for row in execution.rows[:PREVIEW_ROWS]]
    return AgentScoringTableModel(
        columns=execution.columns, rows=rows, n_rows=len(execution.rows)
    ).model_dump()


def _retry_after(err: Exception) -> float | None:
    """Số giây phải chờ nếu là lỗi hết hạn mức của SDK openai / anthropic, ngược lại None."""
    if getattr(err, "status_code", None) != 429:
        return None
    response = err.response  # type: ignore[attr-defined]
    # Gemini không gửi header mà ghi trong body; hết hạn mức ngày thì thời gian chờ là nhiều giờ.
    in_body = re.search(r'"retryDelay":\s*"([\d.]+)s"', response.text)
    try:
        return float(response.headers.get("retry-after") or (in_body[1] if in_body else ""))
    except ValueError:
        return 60.0


def _score_case(
    run: dict,
    agent: dict | None,
    case: dict,
    conn: psycopg.Connection | None,
    source: dict | None,
) -> dict:
    """
    Hỏi LLM, chấm, trả các field của kết quả. Lỗi LLM / database ném ra cho `_run_safe`.
    `conn` là database BIRD để chấm SQL; None = câu mua sắm, `source` là catalog.
    """
    target = agent_llm.resolve(AgentLlmProviderEnum(run["provider"]), run["model"])
    target = target._replace(max_retries=LLM_RETRIES)
    max_rounds = {}
    if conn is None:
        system_prompt = agent["system_prompt"] if agent else scoring_shopping.SYSTEM_PROMPT
        messages = [
            {
                "role": "system",
                "content": f"{system_prompt}\n\n{agent_tools.system_section([source])}",
            },
            {"role": "user", "content": case["question"]},
        ]
        temperature = agent.get("temperature", 0.2) if agent else 0.0
        max_rounds = {"max_rounds": agent_shopping.MAX_TOOL_ROUNDS}
    elif agent and source:
        evidence = f"\n\nEvidence: {case['evidence']}" if case["evidence"].strip() else ""
        messages = [
            {
                "role": "system",
                "content": f"{agent['system_prompt']}\n\n{agent_tools.system_section([source])}",
            },
            {
                "role": "user",
                "content": _AGENT_QUESTION.format(question=case["question"], evidence=evidence),
            },
        ]
        temperature = agent.get("temperature", 0.2)
    else:
        messages = [{"role": "user", "content": case["prompt"]}]
        temperature = 0.0
    tools, execute = None, None
    outages: list[str] = []
    if source:
        tools = agent_tools.build_tools([source])

        def execute(name: str, tool_input: dict):  # noqa: ANN202
            outcome = agent_tools.execute([source], name, tool_input)
            if outcome.unavailable:
                outages.append(outcome.call["error"])
            return outcome

    answer, tool_calls = "", []
    usage = {"input_tokens": 0, "output_tokens": 0}
    started = time.perf_counter()
    for event, data in agent_llm.stream_chat(
        target, messages, temperature, tools, execute, **max_rounds
    ):
        if event == "delta":
            answer += data["text"]
        elif event == "tool_result":
            tool_calls.append(data)
        elif event == "usage":
            usage = {k: usage[k] + (data[k] or 0) for k in usage}
    llm_ms = (time.perf_counter() - started) * 1000

    if conn is None:
        grade = scoring_shopping.grade(source, case, tool_calls)
        passed = grade.passed
        fields = {
            "rule_score": grade.rule_score,
            "checks": [check.model_dump() for check in grade.checks],
            "pred": grade.pred.model_dump(),
            "gold": grade.gold.model_dump(),
        }
    else:
        sql = scoring_grader.extract_sql(answer)
        grade = scoring_grader.grade(conn, sql, case["gold_sql"])
        passed = bool(grade.ex)
        fields = {
            "error": grade.pred.error or None,
            "soft_f1": grade.soft_f1,
            "rves_reward": (
                scoring_grader.measure_rves(conn, sql, case["gold_sql"]) if passed else None
            ),
            "llm_sql": sql,
            "pred": _table(grade.pred),
            "gold": _table(grade.gold),
            "pred_ms": round(grade.pred.elapsed_ms, 1),
            "gold_ms": round(grade.gold.elapsed_ms, 1),
        }
    if outages and not passed:
        # Tool từng hỏng vì database tắt: không biết model có trả lời đúng hay không.
        raise ValueError(f"The database failed while the model was answering. {outages[0]}")
    price = PRICES.get(run["model"])
    return {
        "status": (ResultStatus.passed if passed else ResultStatus.failed).value,
        "fail_reason": grade.fail_reason.value if grade.fail_reason else None,
        "error": None,
        **fields,
        "answer": answer[:MAX_ANSWER_CHARS],
        "llm_ms": round(llm_ms, 1),
        "usage": usage,
        "cost_usd": (
            (usage["input_tokens"] * price[0] + usage["output_tokens"] * price[1]) / 1e6
            if price
            else None
        ),
        "tool_calls": tool_calls,
    }


def _run_safe(run_id: ObjectId) -> None:
    try:
        db = agent_db.get_db()
        # Nhận việc một cách nguyên tử: run đã dừng hoặc đã có lượt khác nhận thì bỏ qua.
        run = db.scoring_runs.find_one_and_update(
            {"_id": run_id, "status": RunStatus.queued.value},
            {"$set": {"status": RunStatus.running.value}},
            return_document=ReturnDocument.AFTER,
        )
        if run is None:
            return
        agent = None
        if run["mode"] == AgentScoringModeEnum.agent.value:
            agent = db.agents.find_one({"_id": run["agent_id"]})
            if agent is None:
                _finish(run_id, RunStatus.error, "The agent of this run was deleted")
                return

        dataset = scoring_datasets.get_dataset_record(run["dataset_id"])
        is_shopping = dataset["kind"] == DatasetKind.shopping.value
        catalog: dict | None = None
        connections: dict[str, psycopg.Connection] = {}
        sources: dict[str, dict] = {}
        errors_in_a_row = 0
        try:
            query = {"run_id": run_id, "status": {"$in": UNFINISHED}}
            for result in list(db.scoring_results.find(query, {"case_id": 1}).sort("_id", 1)):
                current = db.scoring_runs.find_one({"_id": run_id}, {"status": 1})
                if current is None or current["status"] != RunStatus.running.value:
                    return  # người dùng đã dừng
                case = db.scoring_cases.find_one({"_id": result["case_id"]})
                db_id = case["db_id"]

                # Database tắt là lỗi của cả run: các câu giữ `pending`, bật lên rồi chạy tiếp.
                try:
                    if is_shopping:
                        catalog = catalog or scoring_shopping.data_source()
                    elif db_id not in connections or connections[db_id].broken:
                        connections[db_id] = scoring_executor.connect(db_id)
                    if agent and not is_shopping and db_id not in sources:
                        sources[db_id] = _data_source(db_id)
                except ValueError as e:
                    _finish(run_id, RunStatus.error, str(e))
                    return

                db.scoring_results.update_one(
                    {"_id": result["_id"]}, {"$set": {"status": ResultStatus.running.value}}
                )
                try:
                    fields = _score_case(
                        run, agent, case, connections.get(db_id), catalog or sources.get(db_id)
                    )
                    errors_in_a_row = 0
                except Exception as e:
                    target = agent_llm.resolve(AgentLlmProviderEnum(run["provider"]), run["model"])
                    wait = _retry_after(e)
                    if wait is not None:
                        db.scoring_results.update_one(
                            {"_id": result["_id"]},
                            {"$set": {"status": ResultStatus.pending.value}},
                        )
                        # Hẹn giờ thay vì ngủ, để worker chạy run khác trong lúc chờ.
                        wait = max(wait, 5) + 1
                        _finish(
                            run_id,
                            RunStatus.paused,
                            agent_llm.describe_error(e, target),
                            resume_at=agent_db.now() + timedelta(seconds=wait),
                            finished_at=None,
                        )
                        _wake_later(run_id, wait)
                        return
                    if not isinstance(e, ValueError):
                        logger.warning("Scoring case %s failed: %s", case["question_id"], e)
                    detail = str(e) if isinstance(e, ValueError) else agent_llm.describe_error(e, target)
                    fields = {"status": ResultStatus.error.value, "error": detail[:1000]}
                    errors_in_a_row += 1
                db.scoring_results.update_one(
                    {"_id": result["_id"]},
                    {"$set": {**fields, "finished_at": agent_db.now()}},
                )
                _summarize(run_id)
                if errors_in_a_row >= MAX_ERRORS_IN_A_ROW:
                    _finish(run_id, RunStatus.error, fields["error"])
                    return
        finally:
            for conn in connections.values():
                conn.close()
        _finish(run_id, RunStatus.done)
    except Exception:
        logger.exception("Scoring run %s crashed", run_id)
        try:
            _finish(run_id, RunStatus.error, "Unexpected server error — see the server log")
        except Exception:
            logger.exception("Cannot mark scoring run %s as failed", run_id)


def _data_source(db_id: str) -> dict:
    """Data source tạm trong RAM cho một database BIRD, cùng dạng với bản ghi agent vẫn dùng."""
    uri = scoring_executor.uri()
    type_ = AgentDataSourceTypeEnum.postgres
    tables = agent_connectors.probe(type_, uri, db_id).tables
    schemas = agent_connectors.inspect(
        type_, uri, db_id, [{"name": t, "hidden_fields": []} for t in tables]
    )
    return {
        "_id": ObjectId(),
        "name": db_id,
        "description": "",
        "type": type_.value,
        "uri": uri,
        "database": db_id,
        "all_tables": True,
        "tables": [],
        "table_schemas": [s.model_dump() for s in schemas],
        "row_limit": 50,
        "timeout_s": scoring_executor.TIMEOUT_S,
    }
