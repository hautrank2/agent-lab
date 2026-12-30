"""Lần chạy và lịch sử chấm điểm: tạo run, đọc kết quả, dừng / chạy tiếp.

Collections:
- scoring_datasets, scoring_cases  bộ đề dựng sẵn dùng chung, xem `datasets.py`
- evaluations, testcases           testcase tự nhập trên nguồn của Studio, xem `evaluations.py`
- scoring_runs     một lần bấm chạy (1 hoặc nhiều câu), thuộc về người chạy
- scoring_results  kết quả từng câu của từng run; không bao giờ ghi đè run cũ
"""

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING

from schemas import (
    AgentLlmProviderEnum,
    AgentScoringCaseDetailModel,
    AgentScoringDatasetKindEnum as DatasetKind,
    AgentScoringEvaluationSnapshotModel,
    AgentScoringMetricsModel,
    AgentScoringModeEnum,
    AgentScoringResultDetailModel,
    AgentScoringResultModel,
    AgentScoringResultStatusEnum as ResultStatus,
    AgentScoringRunCreateModel,
    AgentScoringRunDetailModel,
    AgentScoringRunModel,
    AgentScoringRunResultModel,
    AgentScoringRunStatusEnum as RunStatus,
    AgentScoringStatsModel,
    AgentScoringStatsResultModel,
    AgentScoringTotalsModel,
)
from service import auth as agent_auth
from service import db as agent_db
from service import llm as agent_llm
from service import profiles as agent_profiles
from service.scoring import datasets as scoring_datasets
from service.scoring import evaluations as scoring_evaluations
from service.scoring import shopping as scoring_shopping
from service.scoring import worker as scoring_worker

MAX_HISTORY = 50  # số lần chạy cũ hiện ở chi tiết một câu
MAX_RUNS = 100
_ACTIVE = [RunStatus.queued.value, RunStatus.running.value, RunStatus.paused.value]
_LIGHT = {
    "run_id": 1, "case_id": 1, "status": 1, "fail_reason": 1, "soft_f1": 1,
    "rves_reward": 1, "rule_score": 1, "llm_ms": 1, "finished_at": 1,
}


def _result_fields(record: dict) -> dict:
    ids = {"id": record["_id"], "run_id": record["run_id"], "case_id": record["case_id"]}
    return record | {k: str(v) for k, v in ids.items()}


def _run_model(run: dict, dataset: dict) -> AgentScoringRunModel:
    agent_id = run.get("agent_id")
    return AgentScoringRunModel(
        **{k: v for k, v in run.items() if k not in ("_id", "agent_id", "dataset_id")},
        id=str(run["_id"]),
        dataset_id=str(run["dataset_id"]),
        dataset_name=dataset["name"],
        dataset_kind=dataset["kind"],
        agent_id=str(agent_id) if agent_id else None,
    )


def own_run(run_id: str) -> dict:
    """Run của user hiện tại; của người khác coi như không tồn tại (404)."""
    run = scoring_datasets.get_db().scoring_runs.find_one({
        "_id": agent_db.oid(run_id, "Run"),
        "owner_id": agent_auth.current_user_id(),
    })
    if run is None:
        raise agent_db.NotFoundError("Run not found")
    return run


# ======================= Testcase =======================


def get_case(case_id: str) -> AgentScoringCaseDetailModel:
    """Chi tiết một câu và các lần chạy trước của user hiện tại."""
    db = scoring_datasets.get_db()
    object_id = agent_db.oid(case_id, "Test case")
    testcase = scoring_evaluations.own_testcase(object_id)
    case = (
        scoring_evaluations.to_case(testcase)
        if testcase
        else agent_db.find_or_404(db.scoring_cases, object_id, "Test case")
    )
    records = list(
        db.scoring_results.find({
            "owner_id": agent_auth.current_user_id(),
            "case_id": case["_id"],
            "status": {"$ne": ResultStatus.pending.value},
        })
        .sort("_id", DESCENDING)
        .limit(MAX_HISTORY)
    )
    runs = {
        r["_id"]: r
        for r in db.scoring_runs.find({"_id": {"$in": [x["run_id"] for x in records]}})
    }
    kind = scoring_datasets.get_dataset_record(case["dataset_id"])["kind"]
    shared = ("mode", "provider", "model", "agent_name")
    return AgentScoringCaseDetailModel(
        **scoring_datasets.case_model(case).model_dump(),
        kind=kind,
        evidence=case["evidence"],
        gold_sql=case["gold_sql"],
        expected=case.get("expected", ""),
        editable=case.get("editable", False),
        requirements=(
            scoring_shopping.requirements_table(case["answers"])
            if kind == DatasetKind.shopping.value
            else None
        ),
        results=[
            AgentScoringResultDetailModel(
                **_result_fields(record),
                **{k: runs[record["run_id"]].get(k) for k in shared},
            )
            for record in records
            if record["run_id"] in runs
        ],
    )


def latest_results(dataset_id: str) -> list[AgentScoringResultModel]:
    """Kết quả mới nhất của mỗi câu trong một bộ. Câu đang chờ chỉ tính khi run của nó còn hoạt động."""
    db = scoring_datasets.get_db()
    owner_id = agent_auth.current_user_id()
    dataset = scoring_datasets.get_dataset_record(dataset_id)
    runs = {
        r["_id"]: r["status"]
        for r in db.scoring_runs.find(
            {"owner_id": owner_id, "dataset_id": dataset["_id"]}, {"status": 1}
        )
    }
    latest: dict[ObjectId, dict] = {}
    # _id tăng theo thời gian tạo, nên bản ghi sau luôn là lần chạy mới hơn.
    query = {"run_id": {"$in": list(runs)}}
    for record in db.scoring_results.find(query, _LIGHT).sort("_id", ASCENDING):
        if record["status"] != ResultStatus.pending.value or runs[record["run_id"]] in _ACTIVE:
            latest[record["case_id"]] = record
    return [AgentScoringResultModel(**_result_fields(r)) for r in latest.values()]


def agent_stats(dataset_id: str) -> list[AgentScoringStatsModel]:
    """
    Kết quả đã chấm của user hiện tại, gộp theo agent + model, mới chạy nhất trước. Câu được
    chạy nhiều lần chỉ tính lần mới nhất.
    """
    db = scoring_datasets.get_db()
    dataset = scoring_datasets.get_dataset_record(dataset_id)
    query = {"owner_id": agent_auth.current_user_id(), "dataset_id": dataset["_id"]}
    fields = {"agent_id": 1, "agent_name": 1, "provider": 1, "model": 1, "created_at": 1}
    runs = {r["_id"]: r for r in db.scoring_runs.find(query, fields)}

    # _id tăng theo thời gian tạo, nên bản ghi sau ghi đè là lần chạy mới hơn.
    latest: dict[tuple, dict[ObjectId, dict]] = {}
    used_runs: dict[tuple, dict[ObjectId, dict]] = {}
    graded = {
        "run_id": {"$in": list(runs)},
        "status": {"$in": [ResultStatus.passed.value, ResultStatus.failed.value]},
    }
    fields = {
        "run_id": 1, "case_id": 1, "status": 1, "rule_score": 1, "llm_ms": 1, "usage": 1,
        "cost_usd": 1,
    }
    for result in db.scoring_results.find(graded, fields).sort("_id", ASCENDING):
        run = runs[result["run_id"]]
        key = (run.get("agent_id"), run["provider"], run["model"])
        latest.setdefault(key, {})[result["case_id"]] = result
        used_runs.setdefault(key, {})[run["_id"]] = run

    cases = scoring_datasets.find_cases(list({i for found in latest.values() for i in found}))
    stats = []
    for key, results in latest.items():
        last_run = max(used_runs[key].values(), key=lambda r: r["created_at"])
        agent_id, provider, model = key
        stats.append(AgentScoringStatsModel(
            key=f"{agent_id or ''}|{provider}|{model}",
            agent_id=str(agent_id) if agent_id else None,
            agent_name=last_run.get("agent_name"),
            provider=provider,
            model=model,
            n_runs=len(used_runs[key]),
            last_run_at=last_run["created_at"],
            results=[
                AgentScoringStatsResultModel(
                    case_id=str(case_id),
                    group=cases[case_id]["db_id"],
                    passed=r["status"] == ResultStatus.passed.value,
                    rule_score=r.get("rule_score"),
                    llm_ms=r.get("llm_ms"),
                    tokens=sum((r.get("usage") or {}).values()),
                    cost_usd=r.get("cost_usd"),
                )
                for case_id, r in results.items()
            ],
        ))
    return sorted(stats, key=lambda s: s.last_run_at, reverse=True)


# ======================= Lần chạy =======================


def create_run(body: AgentScoringRunCreateModel) -> AgentScoringRunModel:
    """
    Ghi run cùng các câu ở trạng thái `pending`, xếp hàng chạy nền rồi trả về ngay.

    Raises:
        ValueError: thiếu API key, thiếu agent, nguồn chưa sẵn sàng, hoặc testcase không tồn tại
        PermissionError: agent của người khác
    """
    owner_id = agent_auth.current_user_id()
    agent = None
    if body.mode == AgentScoringModeEnum.agent:
        if not body.agent_id:
            raise ValueError("Pick an agent to score")
        agent = agent_profiles.get_agent_record(body.agent_id)
        if agent.get("owner_id") != owner_id:
            raise PermissionError("You can only score your own agents")
    if body.provider == AgentLlmProviderEnum.custom:
        raise ValueError("External LLMs are not supported for scoring yet")
    target = agent_llm.resolve(body.provider, body.model)

    case_ids = [agent_db.oid(i, "Test case") for i in dict.fromkeys(body.case_ids)]
    dataset = scoring_datasets.get_dataset_record(body.dataset_id)
    db = scoring_datasets.get_db()
    evaluation = None
    if dataset.get("source_type"):
        if agent is None:
            raise ValueError("Pick an agent to score on this source")
        source = scoring_evaluations.open_source(
            scoring_evaluations.own_evaluation(dataset["_id"])
        )
        evaluation = AgentScoringEvaluationSnapshotModel(
            **dataset, source_name=dataset["name"], tools=source.get("tools", [])
        ).model_dump(mode="json")
        found = db.testcases.count_documents(
            {"_id": {"$in": case_ids}, "evaluation_id": dataset["_id"], "archived": False}
        )
    else:
        found = db.scoring_cases.count_documents(
            {"_id": {"$in": case_ids}, "dataset_id": dataset["_id"]}
        )
    if found != len(case_ids):
        raise ValueError("Some test cases are not in this dataset — reload the page")

    run = {
        "_id": ObjectId(),
        "owner_id": owner_id,
        "dataset_id": dataset["_id"],
        "mode": body.mode.value,
        "provider": target.provider.value,
        "model": target.model,
        "agent_id": agent["_id"] if agent else None,
        "agent_name": agent["name"] if agent else None,
        "agent_config": (
            scoring_worker.agent_config(agent, target).model_dump(mode="json") if agent else None
        ),
        "evaluation": evaluation,
        "status": RunStatus.queued.value,
        "error": None,
        "totals": AgentScoringTotalsModel(total=len(case_ids)).model_dump(),
        "metrics": AgentScoringMetricsModel().model_dump(),
        "resume_at": None,
        "created_at": agent_db.now(),
        "finished_at": None,
    }
    # Kết quả trước, run sau: không bao giờ có run thiếu câu nếu đứt giữa chừng.
    db.scoring_results.insert_many([
        {
            "run_id": run["_id"],
            "owner_id": owner_id,
            "case_id": case_id,
            "status": ResultStatus.pending.value,
        }
        for case_id in case_ids
    ])
    db.scoring_runs.insert_one(run)
    scoring_worker.enqueue(run["_id"])
    return _run_model(run, dataset)


def list_runs() -> list[AgentScoringRunModel]:
    """Lịch sử chạy của user hiện tại trên các bộ đề đang hiện, mới nhất trước."""
    db = scoring_datasets.get_db()
    datasets = {d["_id"]: d for d in scoring_datasets.listed_records()}
    query = {"owner_id": agent_auth.current_user_id(), "dataset_id": {"$in": list(datasets)}}
    runs = (
        db.scoring_runs.find(query, {"agent_config": 0, "evaluation": 0})
        .sort("created_at", DESCENDING)
        .limit(MAX_RUNS)
    )
    return [_run_model(r, datasets[r["dataset_id"]]) for r in runs]


def _own_run_model(run_id: str) -> AgentScoringRunModel:
    run = own_run(run_id)
    return _run_model(run, scoring_datasets.get_dataset_record(run["dataset_id"]))


def get_run(run_id: str) -> AgentScoringRunDetailModel:
    """Một run và kết quả từng câu kèm nội dung câu hỏi."""
    run = own_run(run_id)
    db = scoring_datasets.get_db()
    query = {"run_id": run["_id"]}
    records = list(db.scoring_results.find(query, _LIGHT).sort("_id", ASCENDING))
    found = scoring_datasets.find_cases([r["case_id"] for r in records])
    cases = {case_id: scoring_datasets.case_model(c) for case_id, c in found.items()}
    return AgentScoringRunDetailModel(
        run=_run_model(run, scoring_datasets.get_dataset_record(run["dataset_id"])),
        agent_config=run.get("agent_config"),
        evaluation=run.get("evaluation"),
        results=[
            AgentScoringRunResultModel(**_result_fields(r), case=cases[r["case_id"]])
            for r in records
        ],
    )


def stop_run(run_id: str) -> AgentScoringRunModel:
    """Dừng sau câu đang chạy; các câu còn lại giữ `pending` để chạy tiếp được."""
    run = own_run(run_id)
    scoring_datasets.get_db().scoring_runs.update_one(
        {"_id": run["_id"], "status": {"$in": _ACTIVE}},
        {"$set": {
            "status": RunStatus.stopped.value,
            "resume_at": None,
            "finished_at": agent_db.now(),
        }},
    )
    return _own_run_model(run_id)


def resume_run(run_id: str) -> AgentScoringRunModel:
    """
    Chạy tiếp các câu chưa chấm và câu lỗi hạ tầng; câu đã passed / failed giữ nguyên.

    Raises:
        ValueError: run đang chạy, hoặc không còn câu nào để chạy
    """
    run = own_run(run_id)
    db = scoring_datasets.get_db()
    if run["status"] in (RunStatus.queued.value, RunStatus.running.value):
        raise ValueError("This run is already in progress")
    remaining = {"run_id": run["_id"], "status": {"$in": scoring_worker.UNFINISHED}}
    if db.scoring_results.count_documents(remaining) == 0:
        raise ValueError("Every test case of this run has been scored")
    db.scoring_results.update_many(
        remaining, {"$set": {"status": ResultStatus.pending.value, "error": None}}
    )
    scoring_worker.requeue(run["_id"])
    return _own_run_model(run_id)
