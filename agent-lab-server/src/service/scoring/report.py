"""Báo cáo Excel / Markdown của một run: tổng quan, điểm theo nhóm, câu sai kèm lý do."""

import re
from collections import Counter
from io import BytesIO
from typing import NamedTuple

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.worksheet import Worksheet

from schemas import (
    AgentScoringDatasetKindEnum as DatasetKind,
    AgentScoringModeEnum,
    AgentScoringReportFormatEnum,
)
from service import db as agent_db
from service.scoring import datasets as scoring_datasets
from service.scoring import metrics as scoring_metrics
from service.scoring import runs as scoring_runs
from service.scoring import shopping as scoring_shopping

MAX_CELL_CHARS = 32_000  # Excel chỉ nhận 32.767 ký tự mỗi ô
GRADED = ("passed", "failed")
FAIL_LABELS = {
    "wrong_result": "Different result",
    "sql_error": "SQL error",
    "timeout": "Timed out",
    "no_sql": "No SQL in answer",
    "no_products": "No product recommended",
    "wrong_product": "Requirements not met",
    "different_shops": "Not from one shop",
    "over_budget": "Over budget",
    "wrong_answer": "Wrong answer",
}
SHOP_GROUP_HEADER = ["Scored", "Passed", "Success %", "Rule score %", "Avg LLM ms"]
SQL_GROUP_HEADER = ["Scored", "Passed", "EX %", "Soft F1 %", "R-VES", "Avg LLM ms"]
SOURCE_SQL_GROUP_HEADER = ["Scored", "Passed", "EX %", "Soft F1 %", "Avg LLM ms"]
ANSWER_GROUP_HEADER = ["Scored", "Passed", "Correct %", "Avg LLM ms"]


class _Report(NamedTuple):
    title: str
    kind: DatasetKind
    group_name: str  # "Database", "Task" hoặc "Group"
    group_header: list[str]
    overview: list[tuple[str, object]]
    system_prompt: str  # rỗng khi chấm riêng model, hoặc run cũ chưa lưu cấu hình
    notes: list[str]
    by_group: list[list]
    by_difficulty: list[list]
    fail_reasons: list[list]
    rows: list[tuple[dict, dict]]  # (testcase, kết quả), theo số câu


def _explain(result: dict) -> str:
    """Vì sao sai, chỉ suy ra từ số liệu đã lưu: lỗi SQL, hoặc lệch số cột / số dòng / giá trị."""
    if result["status"] == "error":
        return f"Not scored: {result.get('error') or 'infrastructure error'}"
    if result["status"] != "failed":
        return ""
    if result.get("checks"):
        return "; ".join(
            f"{f'item {check['item']}, ' if check['item'] else ''}{check['requirement']} "
            f"→ {check['actual']}"
            for check in result["checks"]
            if not check["ok"]
        )
    if result.get("judge_reason"):
        return result["judge_reason"]
    if result["fail_reason"] != "wrong_result":
        label = FAIL_LABELS[result["fail_reason"]]
        return f"{label}: {result['error']}" if result.get("error") else label
    pred, gold = result["pred"], result["gold"]
    parts = []
    if len(pred["columns"]) != len(gold["columns"]):
        parts.append(f"Column count {len(pred['columns'])}, gold has {len(gold['columns'])}")
    if pred["n_rows"] != gold["n_rows"]:
        parts.append(f"Row count {pred['n_rows']}, gold has {gold['n_rows']}")
    return "; ".join(parts) or "Same number of rows and columns, different values"


def _group(label: str, results: list[dict]) -> list:
    """Một dòng điểm của một nhóm câu đã chấm."""
    n = len(results)
    passed = sum(r["status"] == "passed" for r in results)
    if results[0].get("rule_score") is not None:
        scores = [round(100 * sum(r["rule_score"] for r in results) / n, 1)]
    elif results[0].get("soft_f1") is not None:
        scores = [round(100 * sum(r["soft_f1"] for r in results) / n, 1)]
        if "rves_reward" in results[0]:
            rewards = [r["rves_reward"] or 0 for r in results]
            scores.append(round(scoring_metrics.rves_score(rewards), 1))
    else:
        scores = []
    return [
        label,
        n,
        passed,
        round(100 * passed / n, 1),
        *scores,
        round(sum(r["llm_ms"] for r in results) / n),
    ]


def _load(run_id: str) -> _Report:
    run = scoring_runs.own_run(run_id)
    db = agent_db.get_db()
    dataset = scoring_datasets.get_dataset_record(run["dataset_id"])
    results = list(db.scoring_results.find({"run_id": run["_id"]}))
    cases = scoring_datasets.find_cases([r["case_id"] for r in results])
    rows = sorted(
        ((cases[r["case_id"]], r) for r in results), key=lambda row: row[0]["question_id"]
    )
    graded = [(c, r) for c, r in rows if r["status"] in GRADED]
    if not graded:
        raise ValueError("This run has no scored test case yet")

    totals, metrics = run["totals"], run["metrics"]
    is_agent = run["mode"] == AgentScoringModeEnum.agent.value
    kind, evaluation = DatasetKind(dataset["kind"]), run.get("evaluation")
    is_shopping = kind == DatasetKind.shopping
    if kind == DatasetKind.answer:
        scores = [("Correct %", round(metrics["ex"], 1))]
        group_header = ANSWER_GROUP_HEADER
    elif is_shopping:
        group_header = SHOP_GROUP_HEADER
        scores = [
            ("Success %", round(metrics["ex"], 1)),
            ("Rule score %", round(metrics["rule_score"], 1)),
        ]
    else:
        scores = [
            ("EX %", round(metrics["ex"], 1)),
            ("Soft F1 %", round(metrics["soft_f1"], 1)),
        ]
        group_header = SOURCE_SQL_GROUP_HEADER
        if metrics["r_ves"] is not None:
            scores.append(("R-VES", round(metrics["r_ves"], 1)))
            group_header = SQL_GROUP_HEADER
    overview: list[tuple[str, object]] = [
        ("Model", f"{run['provider']} / {run['model']}"),
        ("Mode", f"Agent: {run['agent_name']}" if is_agent else "Model only (baseline)"),
        (
            ("Source", f"{evaluation['source_name']} ({dataset['engine']})")
            if evaluation
            else ("Dataset", f"{dataset['name']} ({dataset['key']})")
        ),
        ("Started (UTC)", run["created_at"].strftime("%Y-%m-%d %H:%M")),
        ("Status", run["status"]),
        ("Test cases in run", totals["total"]),
        ("Scored", len(graded)),
        ("Passed", totals["passed"]),
        ("Failed", totals["failed"]),
        ("Infrastructure errors", totals["error"]),
        *scores,
        ("Average LLM ms", _group("", [r for _, r in graded])[-1]),
        ("Input tokens", metrics["input_tokens"]),
        ("Output tokens", metrics["output_tokens"]),
        ("Cost USD", "unknown" if metrics["cost_usd"] is None else round(metrics["cost_usd"], 4)),
    ]
    config = run.get("agent_config")
    if config:
        overview[2:2] = [("Temperature", config["temperature"]), ("Effort", config["effort"])]
    if evaluation and evaluation["judge_provider"]:
        judge = f"{evaluation['judge_provider']} / {evaluation['judge_model']}"
        overview.insert(3, ("Judge", judge))
    if (is_agent and kind != DatasetKind.answer) or is_shopping:
        calls = [call for _, r in graded for call in r["tool_calls"]]
        overview += [
            ("Database queries by agent", len(calls)),
            ("Queries that failed", sum(not call["ok"] for call in calls)),
        ]

    notes = []
    if is_agent and not config:
        notes.append("This run is older than recorded agent settings, so its prompt is unknown.")
    if len(graded) < totals["total"]:
        notes.append(
            f"Incomplete: {totals['total'] - len(graded)} of {totals['total']} test cases "
            "are not scored and are left out of every score."
        )
    if not evaluation and totals["total"] < dataset["n_cases"]:
        notes.append(
            f"This run covers {totals['total']} of the {dataset['n_cases']} test cases, so its "
            "scores cannot be compared with published scores for the full dataset."
        )
    if kind == DatasetKind.answer:
        notes += [
            "Correct: share of test cases the judge model accepted. A judge can be wrong, so "
            "check some verdicts by hand before trusting the score.",
            "Tokens and cost cover the agent only, not the judge.",
        ]
    elif is_shopping:
        notes += [
            "Success: share of test cases where every item meets every requirement, plus one "
            "shop or the budget when the question asks for it.",
            "Rule score: average share of requirements met.",
            "The catalog has 500,000 of the 2.7 million products and titles are compared with "
            "Gemini embeddings, so scores cannot be compared with the ShoppingBench paper.",
        ]
    else:
        notes += [
            "EX: share of test cases whose rows equal the gold rows, ignoring row order.",
            "Soft F1 matches rows by position, so a passed test case can still score low.",
        ]
        if metrics["r_ves"] is not None:
            notes.append(
                "R-VES rewards faster SQL. It is noisy for queries that take a few milliseconds."
            )

    def by(field: str) -> list[list]:
        names = sorted({c[field] for c, _ in graded})
        return [_group(name, [r for c, r in graded if c[field] == name]) for name in names]

    reasons = Counter(r["fail_reason"] for _, r in graded if r["fail_reason"])
    return _Report(
        title=f"{dataset['name']} report: {run['model']}",
        overview=overview,
        system_prompt=config["system_prompt"] if config else "",
        notes=notes,
        kind=kind,
        group_name="Task" if is_shopping else "Group" if evaluation else "Database",
        group_header=group_header,
        by_group=by("db_id"),
        by_difficulty=by("difficulty") if any(c["difficulty"] for c, _ in graded) else [],
        fail_reasons=[[FAIL_LABELS[k], n] for k, n in reasons.most_common()],
        rows=rows,
    )


# ======================= Markdown =======================


def _md_table(header: list[str], rows: list) -> list[str]:
    def line(values: list) -> str:
        cells = (re.sub(r"\s+", " ", str(v)).replace("|", "\\|") for v in values)
        return f"| {' | '.join(cells)} |"

    return [line(header), f"|{' --- |' * len(header)}", *(line(list(r)) for r in rows), ""]


def _markdown(report: _Report) -> bytes:
    lines = [f"# {report.title}", "", "## Overview", ""]
    lines += _md_table(["", ""], report.overview)
    lines += [f"- {note}" for note in report.notes]
    if report.system_prompt:
        lines += ["", "## System prompt", ""]
        lines += [f"> {line}".rstrip() for line in report.system_prompt.splitlines()]
    group_header = report.group_header
    lines += ["", f"## By {report.group_name.lower()}", ""]
    lines += _md_table([report.group_name, *group_header], report.by_group)
    if report.by_difficulty:
        lines += ["## By difficulty", ""]
        lines += _md_table(["Difficulty", *group_header], report.by_difficulty)

    failed = [(c, r) for c, r in report.rows if r["status"] == "failed"]
    lines += [f"## Failed test cases ({len(failed)})", ""]
    if failed:
        lines += _md_table(["Reason", "Test cases"], report.fail_reasons)
    for case, result in failed:
        lines += [f"### {case['question_id']} ({case['db_id']})", "", case["question"], ""]
        if case["evidence"].strip():
            lines += [f"Evidence: {case['evidence']}", ""]
        lines += [f"**Why it failed:** {re.sub(r'\s+', ' ', _explain(result))}", ""]
        if report.kind == DatasetKind.answer:
            lines += ["Agent answer:", "", "````text", result["answer"], "````", ""]
            lines += ["Expected answer:", "", "````text", case["expected"], "````", ""]
            continue
        if report.kind == DatasetKind.shopping:
            products = [[row[0], row[2], row[3]] for row in result["pred"]["rows"]]
            lines += ["Recommended:", ""]
            lines += _md_table(["product_id", "title", "price"], products)
            expected = scoring_shopping.requirements_table(case["answers"])
            lines += ["Expected:", "", *_md_table(expected.columns, expected.rows)]
            continue
        if result["llm_sql"]:
            lines += ["Model SQL:", "", "```sql", result["llm_sql"], "```", ""]
        lines += ["Gold SQL:", "", "```sql", case["gold_sql"], "```", ""]
    return "\n".join(lines).encode()


# ======================= Excel =======================


def _write(sheet: Worksheet, row: int, values: list, *, bold: bool = False) -> None:
    for column, value in enumerate(values, start=1):
        cell = sheet.cell(row, column)
        if isinstance(value, str):
            cell.value = ILLEGAL_CHARACTERS_RE.sub("", value)[:MAX_CELL_CHARS]
            cell.data_type = "s"  # chữ do LLM viết, bắt đầu bằng "=" cũng không thành công thức
        else:
            cell.value = value
        cell.alignment = Alignment(vertical="top", wrap_text=True)
        if bold:
            cell.font = Font(bold=True)
            cell.fill = PatternFill("solid", fgColor="DCE6EF")


def _widths(sheet: Worksheet, widths: list[int]) -> None:
    for column, width in enumerate(widths, start=1):
        sheet.column_dimensions[get_column_letter(column)].width = width


def _excel(report: _Report) -> bytes:
    book = Workbook()
    summary = book.active
    summary.title = "Summary"
    _write(summary, 1, [report.title])
    summary["A1"].font = Font(bold=True, size=14)
    summary["A1"].alignment = Alignment(wrap_text=False)
    row = 3
    for label, value in report.overview:
        _write(summary, row, [label, value])
        summary.cell(row, 2).alignment = Alignment(horizontal="left", wrap_text=False)
        row += 1
    if report.system_prompt:
        _write(summary, row, ["System prompt", report.system_prompt])
        row += 1
    row += 1
    for note in report.notes:
        _write(summary, row, [note])
        summary.cell(row, 1).alignment = Alignment(wrap_text=False)
        row += 1
    group_header = report.group_header
    tables = [
        ([report.group_name, *group_header], report.by_group),
        (["Difficulty", *group_header], report.by_difficulty),
        (["Fail reason", "Test cases"], report.fail_reasons),
    ]
    for header, body in tables:
        if not body:
            continue
        row += 1
        _write(summary, row, header, bold=True)
        for values in body:
            row += 1
            _write(summary, row, values)
        row += 1
    _widths(summary, [28, 12, 12, 12, 12, 12, 14])

    sheet = book.create_sheet("Test cases")
    is_shopping = report.kind == DatasetKind.shopping
    if report.kind == DatasetKind.answer:
        columns = ["Agent answer", "Expected answer"]
    elif is_shopping:
        columns = ["Recommended products", "Expected products", "Rule score %"]
    else:
        columns = [
            "Evidence", "Model SQL", "Gold SQL", "Soft F1 %", "Speed reward", "Model SQL ms",
            "Gold SQL ms",
        ]
    header = [
        "#", report.group_name, "Difficulty", "Result", "Why it failed", "Question", *columns,
        "LLM ms", "Input tokens", "Output tokens", "Cost USD", "Agent queries",
    ]
    _write(sheet, 1, header, bold=True)
    for index, (case, result) in enumerate(report.rows, start=2):
        usage = result.get("usage") or {}
        score = result.get("rule_score" if is_shopping else "soft_f1")
        score = None if score is None else round(100 * score, 1)
        if report.kind == DatasetKind.answer:
            values = [result.get("answer", ""), case["expected"]]
        elif is_shopping:
            rows = (result.get("pred") or {}).get("rows", [])
            expected = scoring_shopping.requirements_table(case["answers"]).rows
            values = [
                "\n".join(f"{row[0]}: {row[2]}" for row in rows),
                "\n".join(f"{row[1]}: {row[2]}" for row in expected),
                score,
            ]
        else:
            values = [
                case["evidence"], result.get("llm_sql", ""), case["gold_sql"], score,
                result.get("rves_reward"), result.get("pred_ms"), result.get("gold_ms"),
            ]
        _write(sheet, index, [
            case["question_id"], case["db_id"], case["difficulty"], result["status"],
            _explain(result), case["question"], *values, result.get("llm_ms"),
            usage.get("input_tokens"), usage.get("output_tokens"), result.get("cost_usd"), len(result.get("tool_calls") or []),
        ])
        sheet.row_dimensions[index].height = 90  # SQL dài không đẩy dòng cao quá màn hình
    _widths(sheet, [
        7, 22, 13, 10, 32, 50, *([36, 60, 60] if report.kind == DatasetKind.sql else [60, 60]), *[12] * 9
    ])
    sheet.freeze_panes = "B2"
    sheet.auto_filter.ref = sheet.dimensions

    buffer = BytesIO()
    book.save(buffer)
    return buffer.getvalue()


def build(run_id: str, format_: AgentScoringReportFormatEnum) -> bytes:
    """
    Nội dung file báo cáo của một run thuộc user hiện tại.

    Raises:
        NotFoundError: run không tồn tại hoặc của người khác
        ValueError: run chưa chấm được câu nào
    """
    report = _load(run_id)
    return _excel(report) if format_ == AgentScoringReportFormatEnum.xlsx else _markdown(report)
