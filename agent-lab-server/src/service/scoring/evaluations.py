"""Chấm agent trên nguồn đang có của Studio: cách chấm và testcase tự nhập.

Collections, đều thuộc về người tạo:
- evaluations  một nguồn (knowledge base, data source hoặc drive) + cách chấm + LLM giám khảo
- testcases    câu hỏi và đáp án của một evaluation

Câu đã chấm không bao giờ bị sửa: sửa thì tạo bản mới cùng số rồi ẩn bản cũ (`archived`), để
điểm cũ vẫn đúng với câu hỏi cũ.

Đọc testcase bằng `to_case`: trả cùng dạng với bản ghi `scoring_cases` của bộ đề dựng sẵn, để
worker, trang kết quả và báo cáo không cần phân biệt hai loại.
"""

import csv
import io
import os

from bson import ObjectId
from pymongo import DESCENDING

from schemas import (
    AgentDataSourceTypeEnum,
    AgentDriveProviderEnum,
    AgentLlmProviderEnum,
    AgentScoringDatasetKindEnum as DatasetKind,
    AgentScoringEvaluationCreateModel,
    AgentScoringEvaluationUpdateModel,
    AgentScoringSourceTypeEnum as SourceType,
    AgentScoringTestcaseImportModel,
    AgentScoringTestcaseInputModel,
)
from service import auth as agent_auth
from service import connectors as agent_connectors
from service import data_sources as agent_data_sources
from service import db as agent_db
from service import drives as agent_drives
from service import llm as agent_llm
from service.connectors import sql as connector_sql
from service.rag import shopping_tools as agent_shopping
from service.scoring import executor as scoring_executor
from service.scoring import shopping as scoring_shopping

MAX_TESTCASES = 2000
MAX_CSV_BYTES = 5 * 1024 * 1024
DEFAULT_GROUP = "General"
SOURCES = {
    SourceType.knowledge_base.value: ("knowledge_bases", "Knowledge base"),
    SourceType.data_source.value: ("data_sources", "Data source"),
    SourceType.drive.value: ("drives", "Drive"),
}
_ENGINES = {
    AgentDataSourceTypeEnum.postgres.value: "PostgreSQL",
    AgentDataSourceTypeEnum.mysql.value: "MySQL",
    AgentDataSourceTypeEnum.mongodb.value: "MongoDB",
    AgentDataSourceTypeEnum.huggingface.value: "Hugging Face",
}


# ======================= Nguồn =======================


def find_source(evaluation: dict) -> dict | None:
    """Bản ghi nguồn hiện tại; None nếu đã bị xoá."""
    collection, _ = SOURCES[evaluation["source_type"]]
    return agent_db.get_db()[collection].find_one({"_id": evaluation["source_id"]})


def open_source(evaluation: dict) -> dict:
    """
    Nguồn sẵn sàng để chấm.

    Raises:
        ValueError: nguồn đã xoá, tính năng đang tắt, chưa có tài liệu, chưa đăng nhập…
    """
    type_, kind = evaluation["source_type"], evaluation["kind"]
    source = find_source(evaluation)
    if source is None:
        raise ValueError(f"{SOURCES[type_][1]} “{evaluation['source_name']}” was deleted")
    try:
        if type_ == SourceType.data_source.value:
            agent_data_sources.require_enabled()
        elif type_ == SourceType.drive.value:
            agent_drives.require_enabled()
    except PermissionError as e:
        raise ValueError(str(e)) from e
    if type_ == SourceType.knowledge_base.value:
        if agent_db.get_db().chunks.count_documents({"kb_id": source["_id"]}, limit=1) == 0:
            raise ValueError(f"Knowledge base “{source['name']}” has no ready document")
    elif type_ == SourceType.drive.value and not source.get("refresh_token"):
        raise ValueError(
            f"Drive “{source['name']}” is not signed in — sign in on the Drives page"
        )
    if kind == DatasetKind.answer.value:
        agent_llm.resolve(
            AgentLlmProviderEnum(evaluation["judge_provider"]), evaluation["judge_model"]
        )
    else:
        scoring_executor.connect_source(source).close()
    if kind == DatasetKind.shopping.value and not os.getenv("GEMINI_API_KEY", "").strip():
        raise ValueError("GEMINI_API_KEY is not set — it is needed to compare product titles")
    return source


def check_sql(source: dict, sql: str) -> str:
    """
    Câu SQL sẽ chạy khi chấm: chỉ đọc, trong phạm vi agent được phép.

    Raises:
        ValueError: SQL sai cú pháp hoặc ngoài phạm vi
    """
    return connector_sql.check_sql(
        AgentDataSourceTypeEnum(source["type"]),
        sql,
        agent_connectors.allowed_tables(source),
        source.get("database", ""),
        # Quá số dòng này executor báo lỗi, nên không bao giờ so hai bảng đã bị cắt.
        scoring_executor.MAX_ROWS,
    )


# ======================= Evaluation =======================


def own_evaluation(evaluation_id: ObjectId) -> dict:
    """Evaluation của user hiện tại, kể cả đã ẩn; của người khác coi như không tồn tại."""
    evaluation = agent_db.get_db().evaluations.find_one(
        {"_id": evaluation_id, "owner_id": agent_auth.current_user_id()}
    )
    if evaluation is None:
        raise agent_db.NotFoundError("Dataset not found")
    return evaluation


def _live_evaluation(evaluation_id: str) -> dict:
    evaluation = own_evaluation(agent_db.oid(evaluation_id, "Dataset"))
    if evaluation["archived"]:
        raise agent_db.NotFoundError("Dataset not found")
    return evaluation


def as_dataset(evaluation: dict) -> dict:
    """Evaluation cùng dạng với bản ghi `scoring_datasets`."""
    source = find_source(evaluation)
    if evaluation["source_type"] == SourceType.knowledge_base.value:
        engine = "Knowledge base"
    elif source is None:
        engine = SOURCES[evaluation["source_type"]][1]
    elif evaluation["source_type"] == SourceType.data_source.value:
        engine = _ENGINES[source["type"]]
    else:
        google = source.get("provider") == AgentDriveProviderEnum.google.value
        engine = "Google Drive" if google else "OneDrive"
    return {
        "_id": evaluation["_id"],
        "key": str(evaluation["_id"]),
        "kind": evaluation["kind"],
        "name": source["name"] if source else evaluation["source_name"],
        "description": (source or {}).get("description", ""),
        "engine": engine,
        "source_url": "",
        "n_cases": agent_db.get_db().testcases.count_documents(
            {"evaluation_id": evaluation["_id"], "archived": False}
        ),
        "source_type": evaluation["source_type"],
        "source_id": str(evaluation["source_id"]),
        "judge_provider": evaluation["judge_provider"],
        "judge_model": evaluation["judge_model"],
    }


def list_own(include_archived: bool = False) -> list[dict]:
    """Evaluation của user hiện tại."""
    query: dict = {"owner_id": agent_auth.current_user_id()}
    if not include_archived:
        query["archived"] = False
    return list(agent_db.get_db().evaluations.find(query))


def _judge_fields(
    kind: DatasetKind, body: AgentScoringEvaluationCreateModel | AgentScoringEvaluationUpdateModel
) -> dict:
    if kind != DatasetKind.answer:
        return {"judge_provider": None, "judge_model": ""}
    if body.judge_provider is None:
        raise ValueError("Pick a judge model")
    if body.judge_provider == AgentLlmProviderEnum.custom:
        raise ValueError("External LLMs cannot be used as the judge yet")
    # Lưu tên model thật: model mặc định của provider đổi thì giám khảo vẫn như cũ.
    target = agent_llm.resolve(body.judge_provider, body.judge_model)
    return {"judge_provider": target.provider.value, "judge_model": target.model}


def create_evaluation(body: AgentScoringEvaluationCreateModel) -> dict:
    """
    Chọn cách chấm cho một nguồn. Catalog ShoppingBench thì nạp luôn 750 testcase đã import.

    Raises:
        ValueError: cách chấm không hợp với nguồn, thiếu giám khảo, hoặc đã có evaluation này
    """
    db = agent_db.get_db()
    collection, what = SOURCES[body.source_type.value]
    source = agent_db.find_or_404(db[collection], agent_db.oid(body.source_id, what), what)
    if body.kind != DatasetKind.answer and (
        body.source_type != SourceType.data_source
        or source["type"] != AgentDataSourceTypeEnum.postgres.value
    ):
        raise ValueError("Only PostgreSQL data sources can be graded without a judge model")
    if body.kind == DatasetKind.shopping and not agent_shopping.is_shop(source):
        raise ValueError("Shopping rules need a data source with the ShoppingBench product table")
    same = {
        "owner_id": agent_auth.current_user_id(),
        "source_type": body.source_type.value,
        "source_id": source["_id"],
        "kind": body.kind.value,
        "archived": False,
    }
    if db.evaluations.find_one(same, {"_id": 1}):
        raise ValueError(f"“{source['name']}” already has test cases graded this way")
    evaluation = {
        "_id": ObjectId(),
        **same,
        "source_name": source["name"],
        **_judge_fields(body.kind, body),
        "created_at": agent_db.now(),
    }
    if body.kind == DatasetKind.shopping:
        _insert(evaluation, [
            {
                "question": case.question,
                "expected": "",
                "group": case.db_id,
                "difficulty": case.difficulty,
                "answers": case.answers,
                "voucher": case.voucher,
            }
            for case in scoring_shopping.load_cases()
        ])
    db.evaluations.insert_one(evaluation)
    return evaluation


def update_evaluation(evaluation_id: str, body: AgentScoringEvaluationUpdateModel) -> dict:
    """Đổi giám khảo cho các run sau; run đã tạo giữ giám khảo cũ."""
    evaluation = _live_evaluation(evaluation_id)
    if evaluation["kind"] != DatasetKind.answer.value:
        raise ValueError("These test cases are graded without a judge model")
    fields = _judge_fields(DatasetKind.answer, body)
    agent_db.get_db().evaluations.update_one({"_id": evaluation["_id"]}, {"$set": fields})
    return evaluation | fields


def delete_evaluation(evaluation_id: str) -> None:
    """Bỏ evaluation và testcase của nó. Đã có run thì chỉ ẩn, để lịch sử vẫn mở được."""
    db = agent_db.get_db()
    evaluation = _live_evaluation(evaluation_id)
    cases = {"evaluation_id": evaluation["_id"]}
    if db.scoring_runs.find_one({"dataset_id": evaluation["_id"]}, {"_id": 1}):
        db.testcases.update_many(cases, {"$set": {"archived": True}})
        db.evaluations.update_one({"_id": evaluation["_id"]}, {"$set": {"archived": True}})
    else:
        db.testcases.delete_many(cases)
        db.evaluations.delete_one({"_id": evaluation["_id"]})


# ======================= Testcase =======================


def to_case(testcase: dict) -> dict:
    """Testcase cùng dạng với bản ghi `scoring_cases`."""
    is_sql = testcase["kind"] == DatasetKind.sql.value
    return {
        "_id": testcase["_id"],
        "dataset_id": testcase["evaluation_id"],
        "question_id": testcase["number"],
        "db_id": testcase["group"],
        "difficulty": testcase.get("difficulty", ""),
        "question": testcase["question"],
        "evidence": "",
        "gold_sql": testcase["expected"] if is_sql else "",
        "expected": "" if is_sql else testcase["expected"],
        "prompt": "",
        "answers": testcase.get("answers"),
        "voucher": testcase.get("voucher"),
        "editable": not testcase["archived"] and testcase["kind"] != DatasetKind.shopping.value,
    }


def own_testcase(testcase_id: ObjectId) -> dict | None:
    """Testcase của user hiện tại, kể cả bản đã ẩn."""
    return agent_db.get_db().testcases.find_one(
        {"_id": testcase_id, "owner_id": agent_auth.current_user_id()}
    )


def _editable_testcase(testcase_id: str) -> dict:
    testcase = own_testcase(agent_db.oid(testcase_id, "Test case"))
    if testcase is None or testcase["archived"]:
        raise agent_db.NotFoundError("Test case not found")
    if testcase["kind"] == DatasetKind.shopping.value:
        raise ValueError("ShoppingBench test cases come from the import script")
    return testcase


def _clean(evaluation: dict, body: AgentScoringTestcaseInputModel) -> dict:
    question, expected = body.question.strip(), body.expected.strip()
    if not question:
        raise ValueError("The question is empty")
    if not expected:
        raise ValueError("The expected answer is empty")
    if evaluation["kind"] == DatasetKind.sql.value:
        source = find_source(evaluation)
        if source is None:
            raise ValueError(f"Data source “{evaluation['source_name']}” was deleted")
        check_sql(source, expected)
    return {
        "question": question,
        "expected": expected,
        "group": body.group.strip() or DEFAULT_GROUP,
    }


def _insert(evaluation: dict, items: list[dict]) -> list[ObjectId]:
    db = agent_db.get_db()
    query = {"evaluation_id": evaluation["_id"]}
    n_live = db.testcases.count_documents(query | {"archived": False})
    if n_live + len(items) > MAX_TESTCASES:
        raise ValueError(f"One source can have at most {MAX_TESTCASES} test cases")
    # Tính cả bản đã ẩn: số của câu đã xoá không dùng lại.
    last = db.testcases.find_one(query, {"number": 1}, sort=[("number", DESCENDING)])
    start = last["number"] + 1 if last else 1
    shared = {
        "owner_id": evaluation["owner_id"],
        "evaluation_id": evaluation["_id"],
        "source_type": evaluation["source_type"],
        "source_id": evaluation["source_id"],
        "kind": evaluation["kind"],
        "archived": False,
        "created_at": agent_db.now(),
    }
    records = [
        {**shared, "number": number, **item} for number, item in enumerate(items, start=start)
    ]
    return db.testcases.insert_many(records).inserted_ids


def _addable(evaluation_id: str) -> dict:
    evaluation = _live_evaluation(evaluation_id)
    if evaluation["kind"] == DatasetKind.shopping.value:
        raise ValueError("ShoppingBench test cases come from the import script")
    return evaluation


def create_testcase(evaluation_id: str, body: AgentScoringTestcaseInputModel) -> dict:
    """Thêm một câu."""
    evaluation = _addable(evaluation_id)
    ids = _insert(evaluation, [_clean(evaluation, body)])
    return to_case(agent_db.get_db().testcases.find_one({"_id": ids[0]}))


def import_testcases(evaluation_id: str, data: bytes) -> AgentScoringTestcaseImportModel:
    """
    Thêm nhiều câu từ CSV có cột `question`, `expected` và (không bắt buộc) `group`. Một dòng sai
    thì không thêm câu nào.

    Raises:
        ValueError: file quá lớn, không phải UTF-8, thiếu cột, hoặc có dòng sai
    """
    evaluation = _addable(evaluation_id)
    if len(data) > MAX_CSV_BYTES:
        raise ValueError("The CSV file is larger than 5 MB")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError as e:
        raise ValueError("Save the CSV file as UTF-8 and try again") from e
    header = text.split("\n", 1)[0]
    # Excel ở máy dùng dấu phẩy thập phân xuất CSV bằng dấu chấm phẩy.
    delimiter = ";" if header.count(";") > header.count(",") else ","
    reader = csv.DictReader(io.StringIO(text, newline=""), delimiter=delimiter)
    reader.fieldnames = [(name or "").strip().lower() for name in reader.fieldnames or []]
    missing = [name for name in ("question", "expected") if name not in reader.fieldnames]
    if missing:
        raise ValueError(f"The CSV file has no column named {' or '.join(missing)}")
    items = []
    try:
        for row in reader:
            values = {k: row.get(k) or "" for k in ("question", "expected", "group")}
            if not any(value.strip() for value in values.values()):
                continue
            try:
                items.append(_clean(evaluation, AgentScoringTestcaseInputModel(**values)))
            except ValueError as e:
                too_long = "a value is too long" if hasattr(e, "errors") else str(e)
                raise ValueError(f"Line {reader.line_num}: {too_long}") from e
            if len(items) > MAX_TESTCASES:
                raise ValueError(f"One source can have at most {MAX_TESTCASES} test cases")
    except csv.Error as e:
        raise ValueError(f"Line {reader.line_num}: {e}") from e
    if not items:
        raise ValueError("The CSV file has no test case")
    _insert(evaluation, items)
    return AgentScoringTestcaseImportModel(added=len(items))


def update_testcase(testcase_id: str, body: AgentScoringTestcaseInputModel) -> dict:
    """Sửa một câu. Câu đã nằm trong run nào đó thì thành bản mới, bản cũ được ẩn."""
    db = agent_db.get_db()
    testcase = _editable_testcase(testcase_id)
    evaluation = db.evaluations.find_one({"_id": testcase["evaluation_id"]})
    fields = _clean(evaluation, body)
    if all(testcase[k] == v for k, v in fields.items()):
        return to_case(testcase)
    if db.scoring_results.find_one({"case_id": testcase["_id"]}, {"_id": 1}) is None:
        db.testcases.update_one({"_id": testcase["_id"]}, {"$set": fields})
        return to_case(testcase | fields)
    new = testcase | fields | {"_id": ObjectId(), "created_at": agent_db.now()}
    db.testcases.insert_one(new)
    db.testcases.update_one({"_id": testcase["_id"]}, {"$set": {"archived": True}})
    return to_case(new)


def delete_testcase(testcase_id: str) -> None:
    """Bỏ một câu; đã nằm trong run nào đó thì chỉ ẩn."""
    db = agent_db.get_db()
    testcase = _editable_testcase(testcase_id)
    if db.scoring_results.find_one({"case_id": testcase["_id"]}, {"_id": 1}):
        db.testcases.update_one({"_id": testcase["_id"]}, {"$set": {"archived": True}})
    else:
        db.testcases.delete_one({"_id": testcase["_id"]})
