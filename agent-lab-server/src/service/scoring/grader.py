"""Chấm một câu trả lời: tách SQL, chạy cạnh gold SQL, tính điểm."""

import re
from collections.abc import Callable

import psycopg

from schemas import (
    AgentScoringExecutionDto,
    AgentScoringFailReasonEnum,
    AgentScoringGradeDto,
)
from service.scoring import executor as scoring_executor
from service.scoring import metrics as scoring_metrics

RVES_REPEATS = 5
_SQL_BLOCK = re.compile(r"```(?:sql|postgresql|postgres)?[ \t]*\r?\n(.*?)```", re.S | re.I)


def extract_sql(answer: str) -> str:
    """Khối ```sql cuối cùng của câu trả lời; không có khối nào thì chỉ nhận nếu cả câu là SQL."""
    blocks = [b.strip() for b in _SQL_BLOCK.findall(answer) if b.strip()]
    if blocks:
        return blocks[-1]
    text = answer.strip()
    return text if re.match(r"(select|with)\b", text, re.I) else ""


def grade(
    conn: psycopg.Connection,
    pred_sql: str,
    gold_sql: str,
    check: Callable[[str], str] = lambda sql: sql,
) -> AgentScoringGradeDto:
    """
    Chấm EX và Soft F1 cho một câu. `check` kiểm tra SQL trước khi chạy và trả câu sẽ chạy,
    ném ValueError khi SQL không được phép.

    Raises:
        ValueError: gold SQL không chạy được hoặc mất kết nối — lỗi của ta, không phải của model
    """
    gold = scoring_executor.execute(conn, check(gold_sql))
    if gold.fail_reason:
        raise ValueError(f"Gold SQL failed: {gold.error}")
    if not pred_sql:
        reason = AgentScoringFailReasonEnum.no_sql
        pred = AgentScoringExecutionDto([], [], 0.0, reason, "The answer has no SQL")
        return AgentScoringGradeDto(0, 0.0, reason, pred, gold)
    try:
        pred_sql = check(pred_sql)
    except ValueError as e:
        reason = AgentScoringFailReasonEnum.sql_error
        pred = AgentScoringExecutionDto([], [], 0.0, reason, str(e))
        return AgentScoringGradeDto(0, 0.0, reason, pred, gold)
    pred = scoring_executor.execute(conn, pred_sql)
    if pred.fail_reason:
        return AgentScoringGradeDto(0, 0.0, pred.fail_reason, pred, gold)
    try:
        ex = scoring_metrics.execution_accuracy(pred.rows, gold.rows)
    except TypeError:  # cột JSON / mảng không hash được; script gốc cũng tính 0
        ex = 0
    try:
        f1 = scoring_metrics.soft_f1(pred.rows, gold.rows)
    except TypeError:
        f1 = 0.0
    reason = None if ex else AgentScoringFailReasonEnum.wrong_result
    return AgentScoringGradeDto(ex, f1, reason, pred, gold)


def measure_rves(conn: psycopg.Connection, pred_sql: str, gold_sql: str) -> float:
    """Mức thưởng R-VES của một câu đã đúng (EX = 1): chạy xen kẽ, 0 nếu có lần bị lỗi / quá giờ."""
    ratios = []
    for _ in range(RVES_REPEATS):
        pred = scoring_executor.execute(conn, pred_sql)
        gold = scoring_executor.execute(conn, gold_sql)
        if pred.fail_reason or gold.fail_reason:
            return 0.0
        ratios.append(gold.elapsed_ms / pred.elapsed_ms)
    return scoring_metrics.rves_reward(ratios)
