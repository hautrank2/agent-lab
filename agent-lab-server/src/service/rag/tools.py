"""Tool cho agent có data source: khai báo tool, mô tả schema cho LLM, chạy lời gọi tool.

Mỗi loại truy vấn một tool, tham số `source_id` chọn database:
- query_sql    PostgreSQL / MySQL — một câu SELECT
- query_mongo  MongoDB — collection + aggregation pipeline
- query_dataset  dataset Hugging Face — split + WHERE / ORDER BY, trả kèm tổng số dòng khớp
Catalog sản phẩm (PostgreSQL) dùng bộ tool riêng thay cho query_sql, xem `shopping_tools.py`.
Tool người dùng tự tạo trên data source được thêm vào sau, xem `custom_tools.py`.
Schema các bảng (đọc sẵn lúc lưu data source) được ghép vào system prompt để LLM viết
truy vấn đúng tên bảng / cột mà không phải gọi thêm tool khám phá.
"""

import json
import time
import uuid

from schemas import (
    AgentDataSourceTypeEnum,
    AgentLlmToolDto,
    AgentToolCallModel,
    AgentToolOutcomeDto,
)
from service import connectors as agent_connectors
from service.connectors import sql as connector_sql
from service.rag import custom_tools as agent_custom_tools
from service.rag import shopping_tools as agent_shopping

MAX_RESULT_CHARS = 15000  # kết quả gửi lại LLM; bảng hiện trên UI vẫn đủ row_limit dòng
_SQL_TYPES = (
    AgentDataSourceTypeEnum.postgres.value,
    AgentDataSourceTypeEnum.mysql.value,
)
# Loại data source → tool của nó; loại không có trong đây dùng query_sql.
_TOOL_BY_TYPE = {
    AgentDataSourceTypeEnum.mongodb.value: "query_mongo",
    AgentDataSourceTypeEnum.huggingface.value: "query_dataset",
}
QUERY_TOOLS = ("query_sql", *_TOOL_BY_TYPE.values())


def build_tools(sources: list[dict]) -> list[AgentLlmToolDto]:
    """Tool theo loại database mà agent có, rồi các tool tự tạo trên những database đó."""
    shops = [s for s in sources if agent_shopping.is_shop(s)]
    tools = agent_shopping.build_tools(shops)
    sql_ids = [str(s["_id"]) for s in sources if s["type"] in _SQL_TYPES and s not in shops]
    mongo = [s for s in sources if s["type"] == AgentDataSourceTypeEnum.mongodb.value]
    datasets = [
        s for s in sources if s["type"] == AgentDataSourceTypeEnum.huggingface.value
    ]
    if sql_ids:
        tools.append(
            AgentLlmToolDto(
                name="query_sql",
                description=(
                    "Run ONE read-only SQL SELECT on a PostgreSQL / MySQL data source listed in "
                    "the system prompt and get the rows back. Use the exact table and column names "
                    "from the schema. Prefer COUNT / SUM / GROUP BY over listing rows when the "
                    "question asks for numbers. Results are capped, so filter and aggregate."
                ),
                input_schema={
                    "type": "object",
                    "properties": {
                        "source_id": {"type": "string", "enum": sql_ids},
                        "sql": {
                            "type": "string",
                            "description": "A single SELECT statement",
                        },
                    },
                    "required": ["source_id", "sql"],
                },
            )
        )
    if mongo:
        tools.append(
            AgentLlmToolDto(
                name="query_mongo",
                description=(
                    "Run a read-only MongoDB aggregation pipeline on one collection of a MongoDB "
                    "data source listed in the system prompt and get the documents back. Use "
                    "$match / $project / $group / $count / $sort / $lookup. Write ObjectIds as "
                    '{"$oid": "<24 hex>"} and dates as {"$date": "2026-01-31T00:00:00Z"}. Prefer '
                    "$count / $group over listing documents when the question asks for numbers."
                ),
                input_schema={
                    "type": "object",
                    "properties": {
                        "source_id": {
                            "type": "string",
                            "enum": [str(s["_id"]) for s in mongo],
                        },
                        "collection": {"type": "string"},
                        "pipeline": {
                            "type": "array",
                            "items": {"type": "object"},
                            "description": 'Aggregation stages, e.g. [{"$match": {"status": "new"}}, {"$count": "n"}]',
                        },
                    },
                    "required": ["source_id", "collection", "pipeline"],
                },
            )
        )
    if datasets:
        tools.append(
            AgentLlmToolDto(
                name="query_dataset",
                description=(
                    "Filter, sort and page rows of one split of a Hugging Face dataset listed in "
                    "the system prompt. There is no GROUP BY or COUNT: the result's `total` is the "
                    "exact number of matching rows, so use it to answer 'how many'. `where` and "
                    "`orderby` use DuckDB SQL syntax; quote column names in double quotes and "
                    "strings in single quotes, e.g. \"Experience Years\" >= 5 AND "
                    "\"CV\" ILIKE '%kafka%'. ILIKE is a plain substring match, not semantic. "
                    "Only a page of rows comes back; use `offset` for the next page."
                ),
                input_schema={
                    "type": "object",
                    "properties": {
                        "source_id": {
                            "type": "string",
                            "enum": [str(s["_id"]) for s in datasets],
                        },
                        "split": {"type": "string"},
                        "where": {
                            "type": "string",
                            "description": "Condition without the WHERE keyword; empty = all rows",
                        },
                        "orderby": {
                            "type": "string",
                            "description": 'Without ORDER BY, e.g. "Experience Years" DESC',
                        },
                        "offset": {"type": "integer", "minimum": 0},
                    },
                    "required": ["source_id", "split"],
                },
            )
        )
    return tools + agent_custom_tools.build_tools(sources)


def system_section(sources: list[dict]) -> str:
    """Mô tả các database + schema, nối vào cuối system prompt của agent."""
    custom = ", ".join(agent_custom_tools.index(sources))
    prepared = (
        f"\n\nThese tools run a prepared query on one data source: {custom}. When one of them "
        "fits the question, use it instead of writing your own query."
        if custom
        else ""
    )
    shops = [s for s in sources if agent_shopping.is_shop(s)]
    shop_section = agent_shopping.system_section(shops) if shops else ""
    sources = [s for s in sources if s not in shops]
    if not sources:
        return shop_section + prepared
    lines = [
        "## Databases",
        "You can query these read-only databases and datasets with the tools "
        f"({', '.join(t.name for t in build_tools(sources))}). Use them for questions about "
        "records, counts, lists, totals or rankings; use the <context> passages for policies "
        "and documents. Questions about the structure itself (which tables / collections exist, "
        "their fields) are answered from the schema below, without a query. Base numbers only "
        "on tool results, never guess. If a query fails, read the error, fix the query and try "
        "again. Do not show internal IDs unless asked.",
    ]
    for source in sources:
        # Dataset Hugging Face: "database" là config, bảng là split.
        word = "config" if source["type"] == "huggingface" else "database"
        database = f", {word} {source['database']}" if source.get("database") else ""
        lines.append(
            f"\n### source_id {source['_id']}: {source['name']} ({source['type']}{database})"
        )
        if source.get("description"):
            lines.append(source["description"])
        lines.append(
            f"At most {source.get('row_limit', 50)} rows are returned per query."
        )
        schemas = {s["name"]: s for s in source.get("table_schemas", [])}
        for table in agent_connectors.allowed_tables(source):
            schema = schemas.get(table["name"], {})
            size = (
                f" (~{schema['n_rows']} rows)"
                if schema.get("n_rows") is not None
                else ""
            )
            note = f": {table['description']}" if table.get("description") else ""
            lines.append(f"- {table['name']}{size}{note}")
            fields = ", ".join(
                f"{f['name']} {f['type']}" for f in schema.get("fields", [])
            )
            if fields:
                lines.append(f"  fields: {fields}")
    if shop_section:
        lines.append(f"\n{shop_section}")
    return "\n".join(lines) + prepared


def execute(sources: list[dict], name: str, tool_input: dict) -> AgentToolOutcomeDto:
    """Chạy một lời gọi tool của LLM. Lỗi (truy vấn sai, bị chặn…) trả về cho LLM tự sửa."""
    by_id = {str(s["_id"]): s for s in sources}
    custom_source, custom_tool = agent_custom_tools.index(sources).get(name, (None, None))
    source = custom_source or by_id.get(str(tool_input.get("source_id", "")))
    call = AgentToolCallModel(
        id=uuid.uuid4().hex[:12],
        tool=name,
        source_id=source and str(source["_id"]) or str(tool_input.get("source_id", "")),
        source_name=source["name"] if source else "?",
        source_type=source["type"] if source else None,
        query=str(
            tool_input.get("sql")
            or json.dumps(tool_input, ensure_ascii=False, default=str)
        ),
        ok=False,
    )
    started = time.perf_counter()
    unavailable = False
    try:
        if source is None:
            raise ValueError(f"Unknown source_id. Use one of: {', '.join(by_id)}")
        is_shop = custom_tool is None and agent_shopping.is_shop(source)
        if custom_tool:
            expected = (name,)
        elif is_shop:
            expected = agent_shopping.TOOL_NAMES
        else:
            expected = (_TOOL_BY_TYPE.get(source["type"], "query_sql"),)
        if name not in expected:
            raise ValueError(
                f"{source['name']} is a {source['type']} source — use {', '.join(expected)}"
            )
        if custom_tool:
            result = agent_custom_tools.run(source, custom_tool, tool_input)
        elif is_shop:
            result = agent_shopping.run(source, name, tool_input)
        else:
            result = agent_connectors.run(source, tool_input)
        call = call.model_copy(
            update={
                "query": result.query,
                "ok": True,
                "columns": result.columns,
                "rows": result.rows,
                "truncated": result.truncated,
            }
        )
        payload = {
            "row_count": len(result.rows),
            **({"total": result.total} if result.total is not None else {}),
            "truncated": result.truncated,
            "columns": result.columns,
            "rows": result.rows,
        }
        if is_shop:
            # Một câu mua sắm gọi tool nhiều lượt: tên cột chỉ ghi một lần cho đỡ tốn token.
            payload["rows"] = [[row.get(c) for c in result.columns] for row in result.rows]
        if result.truncated and custom_tool:
            payload["note"] = (
                f"Only the first {len(result.rows)} rows are shown — there are more. "
                "Narrow the parameters if this tool allows it."
            )
        elif result.truncated and result.total is not None:
            payload["note"] = (
                f"{result.total} rows match; only {len(result.rows)} are shown. Use `total` "
                "for counts and `offset` for the next page."
            )
        elif result.truncated and is_shop:
            payload["note"] = "More products match; use `page` or tighter filters."
        elif result.truncated:
            payload["note"] = (
                f"Only the first {len(result.rows)} rows are shown — there are more. "
                "Use COUNT / $count or tighter filters instead of reading all rows."
            )
        content = json.dumps(payload, ensure_ascii=False, default=str)
        if len(content) > MAX_RESULT_CHARS:
            content = (
                content[:MAX_RESULT_CHARS]
                + ' …(result cut; select fewer columns or rows)"'
            )
        is_error = False
    except ValueError as e:
        call = call.model_copy(update={"error": str(e)})
        content, is_error = json.dumps({"error": str(e)}, ensure_ascii=False), True
        unavailable = isinstance(e, connector_sql.SqlUnavailableError)
    call.elapsed_ms = round((time.perf_counter() - started) * 1000, 1)
    return AgentToolOutcomeDto(
        content=content,
        is_error=is_error,
        call=call.model_dump(mode="json"),
        unavailable=unavailable,
    )
