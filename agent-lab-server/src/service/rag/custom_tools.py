"""Tool người dùng tự tạo trên data source: một câu truy vấn mẫu và các tham số LLM điền.

Lưu ở `tools` của bản ghi data source. Mọi agent dùng data source đó đều có các tool này, bên
cạnh tool truy vấn chung. Câu mẫu đi qua đúng các bước kiểm tra của tool truy vấn chung (chỉ
đọc, bảng được phép, cột ẩn, giới hạn dòng), cả lúc lưu lẫn lúc chạy.

Câu mẫu theo loại data source:
- PostgreSQL / MySQL  `query` là câu SELECT
- MongoDB             `table` là collection, `query` là pipeline JSON
- Hugging Face        `table` là split, `query` là điều kiện WHERE, `order_by` là thứ tự
"""

import json
import math
from datetime import date

from schemas import (
    AgentDataSourceQueryDto,
    AgentDataSourceToolParamTypeEnum as ParamType,
    AgentDataSourceTypeEnum as SourceType,
    AgentLlmToolDto,
)
from service import connectors as agent_connectors
from service.connectors import templates as connector_templates

MAX_TEXT_CHARS = 2000
_JSON_TYPES = {ParamType.date.value: "string"}
_SAMPLES = {
    ParamType.string.value: "x",
    ParamType.integer.value: 1,
    ParamType.number.value: 1.5,
    ParamType.boolean.value: True,
    ParamType.date.value: date(2026, 1, 1),
}


def index(sources: list[dict]) -> dict[str, tuple[dict, dict]]:
    """
    Tên tool gửi cho LLM → (data source, tool). Hai data source có tool trùng tên thì tool sau
    được thêm hậu tố, vì LLM không nhận hai tool cùng tên.
    """
    result: dict[str, tuple[dict, dict]] = {}
    for source in sources:
        for tool in source.get("tools") or []:
            name, n = tool["name"], 2
            while name in result:
                name, n = f"{tool['name']}_{n}", n + 1
            result[name] = (source, tool)
    return result


def build_tools(sources: list[dict]) -> list[AgentLlmToolDto]:
    """Khai báo các tool tự tạo cho LLM."""
    result = []
    for name, (source, tool) in index(sources).items():
        properties = {}
        for param in tool["parameters"]:
            notes = [param["description"]]
            if param["type"] == ParamType.date.value:
                notes.append("Date as YYYY-MM-DD.")
            properties[param["name"]] = {
                "type": _JSON_TYPES.get(param["type"], param["type"]),
                "description": " ".join(filter(None, notes)),
            }
        result.append(
            AgentLlmToolDto(
                name=name,
                description=f"{tool['description']} (Data source: {source['name']})",
                input_schema={
                    "type": "object",
                    "properties": properties,
                    "required": [p["name"] for p in tool["parameters"] if p["required"]],
                },
            )
        )
    return result


def _pipeline(query: str) -> list:
    try:
        pipeline = json.loads(query)
    except json.JSONDecodeError as e:
        raise ValueError(f"The pipeline is not valid JSON: {e}") from e
    if not isinstance(pipeline, list):
        raise ValueError('The pipeline must be a list of stages, e.g. [{"$match": {...}}]')
    return pipeline


def _tool_input(source: dict, tool: dict, values: dict) -> dict:
    """Input cho connector MongoDB / Hugging Face, đã điền giá trị."""
    if source["type"] == SourceType.mongodb.value:
        pipeline = connector_templates.render_pipeline(_pipeline(tool["query"]), values)
        return {"collection": tool["table"], "pipeline": pipeline}
    render = connector_templates.render_clause
    return {
        "split": tool["table"],
        "where": render(tool["query"], "WHERE", values),
        "orderby": render(tool["order_by"], "ORDER BY", values),
    }


def check(source: dict, tool: dict) -> None:
    """
    Kiểm tra câu mẫu lúc lưu, không chạm tới database.

    Raises:
        ValueError: tham số khai báo và dùng không khớp, câu mẫu sai hoặc ngoài phạm vi
    """
    if source["type"] == SourceType.mongodb.value:
        used = connector_templates.json_names(_pipeline(tool["query"]))
    else:
        used = connector_templates.names(tool["query"]) | connector_templates.names(
            tool["order_by"]
        )
    declared = {p["name"] for p in tool["parameters"]}
    if used - declared:
        missing = ", ".join(f":{n}" for n in sorted(used - declared))
        raise ValueError(f"The query uses {missing}, which is not in the parameter list")
    if declared - used:
        unused = ", ".join(f":{n}" for n in sorted(declared - used))
        raise ValueError(f"The query does not use {unused} as a value")
    values = {p["name"]: _SAMPLES[p["type"]] for p in tool["parameters"]}
    if source["type"] in (SourceType.postgres.value, SourceType.mysql.value):
        agent_connectors.check(source, {"sql": tool["query"]}, templated=True)
    else:
        agent_connectors.check(source, _tool_input(source, tool, values))


def _values(tool: dict, arguments: dict) -> dict:
    """
    Đổi tham số LLM gửi sang đúng kiểu; tham số không bắt buộc bị bỏ trống là None.

    Raises:
        ValueError: thiếu tham số, sai kiểu hoặc tham số lạ (LLM đọc lỗi rồi tự sửa)
    """
    known = {p["name"] for p in tool["parameters"]}
    if unknown := sorted(set(arguments) - known):
        raise ValueError(
            f"Unknown parameter: {', '.join(unknown)}. Use: {', '.join(sorted(known)) or 'none'}"
        )
    values: dict = {}
    for param in tool["parameters"]:
        name, type_, raw = param["name"], param["type"], arguments.get(param["name"])
        if raw is None or (raw == "" and type_ != ParamType.string.value):
            if param["required"]:
                raise ValueError(f"Parameter {name} is required")
            values[name] = None
            continue
        try:
            if type_ == ParamType.string.value:
                if isinstance(raw, (dict, list)) or len(str(raw)) > MAX_TEXT_CHARS:
                    raise ValueError
                value: object = str(raw)
            elif type_ == ParamType.boolean.value:
                value = {"true": True, "false": False}[str(raw).lower()]
            elif type_ == ParamType.date.value:
                value = date.fromisoformat(str(raw))
            elif isinstance(raw, bool):
                raise ValueError
            else:
                value = float(raw)
                if not math.isfinite(value):
                    raise ValueError
                if type_ == ParamType.integer.value:
                    if not value.is_integer():
                        raise ValueError
                    # int(raw) trước: float làm tròn số nguyên lớn hơn 2^53.
                    value = int(raw) if isinstance(raw, (int, str)) else int(value)
        except (ValueError, TypeError, KeyError, OverflowError) as e:
            hint = {
                ParamType.string.value: f"a text of up to {MAX_TEXT_CHARS} characters",
                ParamType.date.value: "a date like 2026-01-31",
                ParamType.boolean.value: "true or false",
                ParamType.integer.value: "a whole number",
            }.get(type_, "a number")
            raise ValueError(f"Parameter {name} must be {hint}") from e
        values[name] = value
    return values


def run(source: dict, tool: dict, arguments: dict) -> AgentDataSourceQueryDto:
    """
    Chạy tool với tham số LLM gửi.

    Raises:
        ValueError: tham số sai, câu mẫu không còn hợp lệ, hoặc database báo lỗi
    """
    values = _values(tool, arguments)
    if source["type"] in (SourceType.postgres.value, SourceType.mysql.value):
        return agent_connectors.run(source, {"sql": tool["query"]}, values)
    return agent_connectors.run(source, _tool_input(source, tool, values))
