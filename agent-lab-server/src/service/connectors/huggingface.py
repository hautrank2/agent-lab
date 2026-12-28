"""Data source Hugging Face: một dataset công khai, đọc qua Dataset Viewer API (không cần key).

Cách ánh xạ sang khái niệm data source:
- URI       link dataset: https://huggingface.co/datasets/<owner>/<name> hoặc hf://datasets/<owner>/<name>
- database  config (subset) của dataset
- bảng      split (train / test…)
Không tải dataset về: mỗi lời gọi tool là một request `/rows` hoặc `/filter`.

LLM gửi `where` / `orderby` kiểu SQL (cú pháp DuckDB). Trước khi gửi đi, `sqlglot` kiểm tra:
đúng một điều kiện, không có truy vấn con / LIMIT, không nhắc tới cột bị ẩn hay cột không có.
API không có GROUP BY / COUNT: câu hỏi "bao nhiêu" dùng `total` (số dòng khớp) trả về.
"""

import json
from urllib import error, parse, request

import sqlglot
from sqlglot import exp

from schemas import (
    AgentDataSourceFieldModel,
    AgentDataSourceProbeDto,
    AgentDataSourceQueryDto,
    AgentDataSourceTableSchemaModel,
    AgentDataSourceTypeEnum,
)
from service import connectors as agent_connectors

API_URL = "https://datasets-server.huggingface.co"
HOSTS = ("huggingface.co", "www.huggingface.co", "hf.co")
MAX_LENGTH = 100  # API trả tối đa 100 dòng mỗi request
# Lần lọc đầu tiên trên một dataset có thể chậm vì Hugging Face đang lập chỉ mục.
MIN_TIMEOUT_S = 30


def _repo(uri: str) -> str:
    """Link dataset → `owner/name`.

    Raises:
        ValueError: link không trỏ tới một dataset
    """
    parts = parse.urlsplit(uri.strip())
    path = [p for p in parts.path.split("/") if p]
    if parts.scheme == "hf" and parts.netloc == "datasets":
        repo = path[:2]
    elif parts.netloc.lower() in HOSTS and path[:1] == ["datasets"]:
        repo = path[1:3]
    else:
        raise ValueError(
            "Use a dataset link like https://huggingface.co/datasets/<owner>/<name>"
        )
    if not repo:
        raise ValueError("The link has no dataset name")
    return "/".join(repo)


def _get(path: str, params: dict, timeout: float) -> dict:
    """
    GET một endpoint của Dataset Viewer API.

    Raises:
        ValueError: dataset không có / riêng tư, tham số sai, hoặc không gọi được API
    """
    url = f"{API_URL}/{path}?{parse.urlencode(params)}"
    try:
        with request.urlopen(
            request.Request(url, headers={"User-Agent": "agent-lab"}), timeout=timeout
        ) as response:
            return json.load(response)
    except error.HTTPError as e:
        body = e.read().decode("utf-8", "replace")
        try:
            detail = json.loads(body).get("error") or body
        except (json.JSONDecodeError, AttributeError):
            detail = body
        raise ValueError(f"Hugging Face ({e.code}): {str(detail)[:300]}") from e
    except (OSError, json.JSONDecodeError) as e:
        raise ValueError(f"Cannot reach the Hugging Face API: {e}") from e


def probe(
    type_: AgentDataSourceTypeEnum, uri: str, database: str
) -> AgentDataSourceProbeDto:
    """Kiểm tra dataset tồn tại, liệt kê config (database) và split (bảng) của config đang chọn."""
    data = _get("splits", {"dataset": _repo(uri)}, MIN_TIMEOUT_S)
    splits = data.get("splits") or []
    configs = list(dict.fromkeys(s["config"] for s in splits))
    if not configs:
        raise ValueError("Hugging Face cannot show this dataset (no viewer available)")
    name = database.strip() or configs[0]
    if name not in configs:
        raise ValueError(f"Config {name!r} not found. Configs: {', '.join(configs)}")
    tables = [s["split"] for s in splits if s["config"] == name]
    return AgentDataSourceProbeDto(name, configs, tables)


def inspect(
    type_: AgentDataSourceTypeEnum, uri: str, database: str, tables: list[str]
) -> list[AgentDataSourceTableSchemaModel]:
    """Cột và số dòng của các split được chọn (mọi split của một config dùng chung cột)."""
    repo = _repo(uri)
    config = database.strip() or probe(type_, uri, "").database
    info = _get("info", {"dataset": repo, "config": config}, MIN_TIMEOUT_S)
    dataset_info = info.get("dataset_info") or {}
    sizes = dataset_info.get("splits") or {}
    missing = [t for t in tables if t not in sizes]
    if missing:
        raise ValueError(f"Split not found: {', '.join(missing)}")
    fields = []
    for name, feature in (dataset_info.get("features") or {}).items():
        if name.startswith("__"):  # cột chỉ mục pandas, không mang dữ liệu
            continue
        # Kiểu cột dễ đọc cho LLM. ClassLabel lưu số nên kèm bảng số → nhãn.
        kind = feature.get("_type") if isinstance(feature, dict) else None
        if isinstance(feature, list) or kind in ("Sequence", "List", "LargeList"):
            type_name = "list"
        elif kind == "Value":
            type_name = str(feature.get("dtype", "unknown"))
        elif kind == "ClassLabel":
            names = feature.get("names") or []
            labels = ", ".join(f"{i}={n}" for i, n in enumerate(names[:20]))
            type_name = f"int label ({labels}{', …' if len(names) > 20 else ''})"
        else:
            type_name = str(kind).lower() if kind else "struct"
        fields.append(AgentDataSourceFieldModel(name=name, type=type_name))
    return [
        AgentDataSourceTableSchemaModel(
            name=name, fields=fields, n_rows=sizes[name].get("num_examples")
        )
        for name in tables
    ]


def _check_clause(clause: str, keyword: str, known: set[str], hidden: set[str]) -> str:
    """
    Kiểm tra một mệnh đề WHERE / ORDER BY, trả lại chuỗi đã chuẩn hoá khoảng trắng.

    Raises:
        ValueError: sai cú pháp, có truy vấn con / LIMIT, hoặc nhắc tới cột ẩn / cột không có
    """
    clause = clause.strip().rstrip(";").strip()
    if not clause:
        return ""
    try:
        statements = [
            s
            for s in sqlglot.parse(f"SELECT * FROM t {keyword} {clause}", read="duckdb")
            if s
        ]
    except sqlglot.errors.ParseError as e:
        raise ValueError(f"{keyword} syntax error: {e}") from e
    statement = statements[0] if len(statements) == 1 else None
    if not isinstance(statement, exp.Select) or any(
        statement.args.get(arg) for arg in ("limit", "offset", "group", "having", "joins")
    ):
        raise ValueError(f"`{keyword.lower()}` must be one {keyword} clause only")
    if len(list(statement.find_all(exp.Select))) > 1:
        raise ValueError("Subqueries are not allowed")
    for column in statement.find_all(exp.Column):
        if agent_connectors.is_hidden(column.name, hidden):
            raise ValueError(f"Column {column.name!r} is hidden and cannot be used")
        if column.name not in known:
            raise ValueError(
                f"Unknown column {column.name!r}. Quote names with spaces in double quotes. "
                f"Columns: {', '.join(sorted(known))}"
            )
    # Hugging Face trả 422 cho `IN (...)`, mà LLM rất hay viết vậy: đổi thành chuỗi OR.
    if keyword == "WHERE" and statement.find(exp.In):
        condition = statement.args["where"].this.transform(
            lambda node: exp.paren(
                exp.or_(
                    *(
                        exp.EQ(this=node.this.copy(), expression=value.copy())
                        for value in node.expressions
                    )
                )
            )
            if isinstance(node, exp.In) and node.expressions
            else node
        )
        return condition.sql(dialect="duckdb")
    return " ".join(clause.split())


def check(source: dict, tool_input: dict) -> tuple[str, str, str]:
    """
    Trả (split, WHERE, ORDER BY) đã kiểm tra.

    Raises:
        ValueError: split không được phép, mệnh đề sai hoặc nhắc tới cột ẩn
    """
    split = str(tool_input.get("split", "")).strip()
    allowed = {t["name"] for t in agent_connectors.allowed_tables(source)}
    if split not in allowed:
        raise ValueError(f"Split {split!r} is not allowed. Allowed: {', '.join(sorted(allowed))}")
    schema = next(
        (s for s in source.get("table_schemas", []) if s["name"] == split), {}
    )
    known = {f["name"] for f in schema.get("fields", [])}
    hidden = agent_connectors.hidden_set(source["tables"])
    where = _check_clause(str(tool_input.get("where") or ""), "WHERE", known, hidden)
    orderby = _check_clause(str(tool_input.get("orderby") or ""), "ORDER BY", known, hidden)
    return split, where, orderby


def run(
    type_: AgentDataSourceTypeEnum, source: dict, tool_input: dict
) -> AgentDataSourceQueryDto:
    """Lọc / sắp xếp / phân trang một split; trả các dòng và `total` số dòng khớp."""
    split, where, orderby = check(source, tool_input)
    hidden = agent_connectors.hidden_set(source["tables"])
    try:
        offset = max(int(tool_input.get("offset") or 0), 0)
    except (TypeError, ValueError) as e:
        raise ValueError("offset must be a whole number") from e

    params = {
        "dataset": _repo(source["uri"]),
        "config": source.get("database") or "default",
        "split": split,
        "offset": offset,
        "length": min(source.get("row_limit", 50), MAX_LENGTH),
    }
    # /rows không lọc được; có where hoặc orderby thì phải dùng /filter.
    if where:
        params["where"] = where
    if orderby:
        params["orderby"] = orderby
    data = _get(
        "filter" if where or orderby else "rows",
        params,
        max(source.get("timeout_s", 5), MIN_TIMEOUT_S),
    )
    rows = [
        {
            k: v
            for k, v in agent_connectors.to_json(item.get("row", {}), hidden).items()
            if not k.startswith("__")
        }
        for item in data.get("rows", [])
    ]
    total = data.get("num_rows_total", offset + len(rows))
    query = " ".join(
        part
        for part in (
            split,
            where and f"WHERE {where}",
            orderby and f"ORDER BY {orderby}",
            offset and f"OFFSET {offset}",
        )
        if part
    )
    return AgentDataSourceQueryDto(
        query, agent_connectors.columns_of(rows), rows, offset + len(rows) < total, total
    )
