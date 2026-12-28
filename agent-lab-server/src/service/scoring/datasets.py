"""Các bộ câu hỏi để chấm và testcase của từng bộ, gồm hai loại:

- bộ đề dựng sẵn, dùng chung: collections `scoring_datasets`, `scoring_cases`
- testcase tự nhập cho một nguồn của Studio, riêng từng người: xem `evaluations.py`

Thêm bộ dựng sẵn mới: viết module đọc testcase như `bird.py` rồi khai báo ở `DATASETS`. Bộ đề tự có
trong database ở lần gọi đầu; testcase chỉ nạp khi có người mở bộ đó.
"""

import threading
from collections.abc import Callable
from typing import NamedTuple

from bson import ObjectId
from pymongo import ASCENDING, DESCENDING
from pymongo.database import Database
from pymongo.errors import OperationFailure

from schemas import (
    AgentScoringCaseDto,
    AgentScoringCaseListModel,
    AgentScoringCaseModel,
    AgentScoringDatasetKindEnum as DatasetKind,
    AgentScoringDatasetModel,
    AgentScoringEvaluationCreateModel,
    AgentScoringEvaluationUpdateModel,
    AgentScoringTestcaseInputModel,
)
from service import db as agent_db
from service.scoring import bird as scoring_bird
from service.scoring import evaluations as scoring_evaluations
from service.scoring import executor as scoring_executor
from service.scoring import shopping as scoring_shopping


class _DatasetSpec(NamedTuple):
    key: str  # không đổi sau khi đã có lần chạy: bản phát hành mới là một bộ mới
    kind: str
    name: str
    description: str
    engine: str
    source_url: str
    n_cases: int
    load: Callable[[], list[AgentScoringCaseDto]]


DATASETS = [
    _DatasetSpec(
        key=scoring_bird.DATASET_KEY,
        kind=DatasetKind.sql.value,
        name="BIRD Mini-Dev",
        description="Text-to-SQL questions over 11 real databases. Release 2026-10-28.",
        engine="PostgreSQL",
        source_url="https://huggingface.co/datasets/birdsql/bird_mini_dev",
        n_cases=500,
        load=scoring_bird.load_cases,
    ),
    _DatasetSpec(
        key=scoring_shopping.DATASET_KEY,
        kind=DatasetKind.shopping.value,
        name="ShoppingBench",
        description="Find products, one shop for a whole list, or a basket within a voucher "
        "budget, in a catalog of 500,000 real products.",
        engine="PostgreSQL",
        source_url="https://github.com/yjwjy/ShoppingBench",
        n_cases=scoring_shopping.N_CASES,
        load=scoring_shopping.load_cases,
    ),
]

_lock = threading.Lock()
_ready = False


def get_db() -> Database:
    """Database đã có index, bản ghi bộ đề và dữ liệu cũ đã chuyển sang `dataset_id`."""
    global _ready
    db = agent_db.get_db()
    with _lock:
        if _ready:
            return db
        try:
            db.scoring_cases.drop_index("dataset_version_1_question_id_1")
        except OperationFailure:
            pass  # database mới, không có index của bản cũ
        db.scoring_datasets.create_index([("key", ASCENDING)], unique=True)
        for spec in DATASETS:
            fields = {k: v for k, v in spec._asdict().items() if k not in ("key", "load")}
            db.scoring_datasets.update_one(
                {"key": spec.key},
                {"$set": fields, "$setOnInsert": {"created_at": agent_db.now()}},
                upsert=True,
            )
        # Bản đầu chỉ có BIRD và ghi `dataset_version` thay cho `dataset_id`.
        bird_id = db.scoring_datasets.find_one({"key": scoring_bird.DATASET_KEY})["_id"]
        db.scoring_cases.update_many(
            {"dataset_version": scoring_bird.DATASET_KEY},
            {"$set": {"dataset_id": bird_id}, "$unset": {"dataset_version": ""}},
        )
        db.scoring_runs.update_many(
            {"dataset_id": {"$exists": False}}, {"$set": {"dataset_id": bird_id}}
        )
        db.scoring_cases.create_index(
            [("dataset_id", ASCENDING), ("question_id", ASCENDING)], unique=True
        )
        db.scoring_runs.create_index([("owner_id", ASCENDING), ("created_at", DESCENDING)])
        db.scoring_results.create_index([("run_id", ASCENDING)])
        db.scoring_results.create_index([("owner_id", ASCENDING), ("case_id", ASCENDING)])
        db.evaluations.create_index([("owner_id", ASCENDING), ("source_id", ASCENDING)])
        db.testcases.create_index([("evaluation_id", ASCENDING), ("number", ASCENDING)])
        _ready = True
    return db


def _load_missing_cases(db: Database, dataset: dict) -> None:
    """Nạp testcase còn thiếu của một bộ vào MongoDB."""
    spec = next((s for s in DATASETS if s.key == dataset["key"]), None)
    if spec is None:
        return
    with _lock:
        saved = set(db.scoring_cases.distinct("question_id", {"dataset_id": dataset["_id"]}))
        if len(saved) >= spec.n_cases:
            return
        try:
            cases = spec.load()
        except OSError as e:
            raise ValueError(f"Cannot download the {spec.name} test cases: {e}") from e
        db.scoring_cases.insert_many([
            {"dataset_id": dataset["_id"], **case._asdict()}
            for case in cases
            if case.question_id not in saved
        ])


def get_dataset_record(dataset_id: str | ObjectId) -> dict:
    """Đọc một bộ dựng sẵn, hoặc bộ của user hiện tại, hoặc báo không tìm thấy."""
    if isinstance(dataset_id, str):
        dataset_id = agent_db.oid(dataset_id, "Dataset")
    built_in = get_db().scoring_datasets.find_one({"_id": dataset_id})
    return built_in or scoring_evaluations.as_dataset(
        scoring_evaluations.own_evaluation(dataset_id)
    )


def find_cases(case_ids: list[ObjectId]) -> dict[ObjectId, dict]:
    """Testcase của cả hai loại bộ theo id, kể cả bản đã ẩn, cùng một dạng."""
    db, query = get_db(), {"_id": {"$in": case_ids}}
    cases = {c["_id"]: c for c in db.scoring_cases.find(query)}
    return cases | {
        c["_id"]: scoring_evaluations.to_case(c) for c in db.testcases.find(query)
    }


def dataset_model(dataset: dict) -> AgentScoringDatasetModel:
    return AgentScoringDatasetModel(id=str(dataset["_id"]), **dataset)


def list_datasets() -> list[AgentScoringDatasetModel]:
    """Bộ của user hiện tại rồi tới bộ dựng sẵn, theo tên."""
    db = get_db()
    own = [scoring_evaluations.as_dataset(e) for e in scoring_evaluations.list_own()]
    built_in = list(db.scoring_datasets.find())
    # ShoppingBench đã gắn vào data source của nó thì không hiện thêm bản dựng sẵn.
    if any(d["kind"] == DatasetKind.shopping.value for d in own):
        built_in = [d for d in built_in if d["key"] != scoring_shopping.DATASET_KEY]
    return [
        dataset_model(d)
        for group in (own, built_in)
        for d in sorted(group, key=lambda d: d["name"].casefold())
    ]


def case_model(case: dict) -> AgentScoringCaseModel:
    """Testcase dạng ngắn cho danh sách, không kèm gold SQL."""
    fields = ("question_id", "db_id", "difficulty", "question")
    return AgentScoringCaseModel(id=str(case["_id"]), **{k: case[k] for k in fields})


def list_cases(dataset_id: str) -> AgentScoringCaseListModel:
    """Testcase của một bộ, kèm lý do nếu database của bộ đó chưa sẵn sàng."""
    dataset = get_dataset_record(dataset_id)
    db = get_db()
    if dataset.get("source_type"):
        evaluation = scoring_evaluations.own_evaluation(dataset["_id"])
        query = {"evaluation_id": dataset["_id"], "archived": False}
        testcases = db.testcases.find(query, {"answers": 0, "voucher": 0}).sort("number", ASCENDING)
        error = None
        try:
            scoring_evaluations.open_source(evaluation)
        except ValueError as e:
            error = str(e)
        return AgentScoringCaseListModel(
            dataset=dataset_model(dataset),
            database_error=error,
            cases=[case_model(scoring_evaluations.to_case(c)) for c in testcases],
        )
    _load_missing_cases(db, dataset)
    records = db.scoring_cases.find(
        {"dataset_id": dataset["_id"]},
        {"question_id": 1, "db_id": 1, "difficulty": 1, "question": 1},
    )
    cases = [case_model(c) for c in records.sort("question_id", ASCENDING)]
    error = None
    if cases:
        try:
            if dataset["kind"] == DatasetKind.shopping.value:
                scoring_shopping.data_source()
            else:
                scoring_executor.connect(cases[0].db_id).close()
        except ValueError as e:
            error = str(e)
    return AgentScoringCaseListModel(
        dataset=dataset_model(dataset), database_error=error, cases=cases
    )


# ======================= Testcase trên nguồn của Studio =======================


def create_evaluation(body: AgentScoringEvaluationCreateModel) -> AgentScoringDatasetModel:
    """Xem `evaluations.create_evaluation`."""
    get_db()
    evaluation = scoring_evaluations.create_evaluation(body)
    return dataset_model(scoring_evaluations.as_dataset(evaluation))


def update_evaluation(
    evaluation_id: str, body: AgentScoringEvaluationUpdateModel
) -> AgentScoringDatasetModel:
    """Xem `evaluations.update_evaluation`."""
    evaluation = scoring_evaluations.update_evaluation(evaluation_id, body)
    return dataset_model(scoring_evaluations.as_dataset(evaluation))


def create_testcase(
    evaluation_id: str, body: AgentScoringTestcaseInputModel
) -> AgentScoringCaseModel:
    """Xem `evaluations.create_testcase`."""
    return case_model(scoring_evaluations.create_testcase(evaluation_id, body))


def update_testcase(
    testcase_id: str, body: AgentScoringTestcaseInputModel
) -> AgentScoringCaseModel:
    """Xem `evaluations.update_testcase`."""
    return case_model(scoring_evaluations.update_testcase(testcase_id, body))
