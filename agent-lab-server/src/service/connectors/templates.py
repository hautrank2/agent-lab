"""Câu truy vấn mẫu có tham số `:ten`, dùng cho tool người dùng tự tạo trên data source.

Giá trị do LLM gửi không bao giờ được ghép thẳng vào câu lệnh: mỗi `:ten` được đổi thành một
định danh ngẫu nhiên, câu lệnh được phân tích với định danh đó, rồi định danh mới được thay bằng
giá trị đã escape. Định danh nằm trong chuỗi hay ghi chú thì từ chối, vì ở đó escape vô nghĩa.
MongoDB thay cả giá trị JSON nên không có chuyện ghép chuỗi.
"""

import re
import secrets
from datetime import date

import sqlglot
from sqlglot import exp

NAME = r"[a-z][a-z0-9_]{0,39}"
# Bỏ qua chuỗi 'x', tên "x" / `x` và phép ép kiểu `::`.
_PLACEHOLDER = re.compile(rf"""'(?:[^']|'')*'|"(?:[^"]|"")*"|`[^`]*`|::|:({NAME})\b""")
_WHOLE_VALUE = re.compile(rf":({NAME})")
_OMITTED = object()


def names(text: str) -> set[str]:
    """Tên các tham số trong câu SQL hoặc mệnh đề WHERE / ORDER BY."""
    return {m[1] for m in _PLACEHOLDER.finditer(text) if m[1]}


def json_names(node: object) -> set[str]:
    """Tên các tham số trong pipeline: chỉ tính chuỗi có toàn bộ nội dung là `:ten`."""
    if isinstance(node, dict):
        return set().union(*map(json_names, node.values()))
    if isinstance(node, list):
        return set().union(*map(json_names, node))
    match = _WHOLE_VALUE.fullmatch(node) if isinstance(node, str) else None
    return {match[1]} if match else set()


def mark(text: str) -> tuple[str, dict[str, str]]:
    """Đổi `:ten` thành định danh ngẫu nhiên. Trả câu mới và {định danh: tên tham số}."""
    prefix = f"p{secrets.token_hex(8)}x"
    tokens: dict[str, str] = {}

    def replace(match: re.Match) -> str:
        if not match[1]:
            return match[0]
        token = f"{prefix}{len(tokens)}x"
        tokens[token] = match[1]
        return token

    return _PLACEHOLDER.sub(replace, text), tokens


def unmark(text: str, tokens: dict[str, str]) -> str:
    """Trả lại `:ten`, để thông báo lỗi đọc được."""
    for token, name in tokens.items():
        text = text.replace(token, f":{name}")
    return text


def require_values(sql: str, dialect: str, tokens: dict[str, str]) -> None:
    """
    Raises:
        ValueError: có tham số không đứng ở vị trí một giá trị (trong chuỗi, ghi chú, tên cột…)
    """
    statement = sqlglot.parse_one(sql, read=dialect)
    as_value = [c.name for c in statement.find_all(exp.Column) if len(c.parts) == 1]
    for token, name in tokens.items():
        if sql.count(token) != as_value.count(token):
            raise ValueError(
                f"Parameter :{name} must stand alone as a value, not inside quotes, a comment "
                "or a name. To search for part of a text, join strings, e.g. '%' || :word || '%' (MySQL: CONCAT('%', :word, '%'))"
            )


def render_clause(clause: str, keyword: str, values: dict) -> str:
    """
    Mệnh đề WHERE / ORDER BY (cú pháp DuckDB) với giá trị đã escape.

    Raises:
        ValueError: sai cú pháp, hoặc tham số nằm sai chỗ
    """
    marked, tokens = mark(clause)
    if not tokens:
        return clause
    try:
        require_values(f"SELECT * FROM t {keyword} {marked}", "duckdb", tokens)
    except sqlglot.errors.ParseError as e:
        raise ValueError(unmark(f"{keyword} syntax error: {e}", tokens)) from e

    def literal(value: object) -> str:
        if value is None:
            return "NULL"
        if isinstance(value, bool):
            return str(value).upper()
        if isinstance(value, (int, float)):
            return str(value)
        text = value.isoformat() if isinstance(value, date) else str(value)
        return "'" + text.replace("'", "''") + "'"

    # Thay một lượt: giá trị vừa chèn không được xét lại.
    return re.sub("|".join(tokens), lambda m: literal(values.get(tokens[m[0]])), marked)


def render_pipeline(pipeline: list, values: dict) -> list:
    """
    Pipeline MongoDB với giá trị thật. Tham số bỏ trống thì điều kiện chứa nó cũng được bỏ,
    vì `{"status": null}` nghĩa là "không có status" chứ không phải "status nào cũng được".
    """

    def render(node: object) -> object:
        if isinstance(node, (dict, list)) and not node:
            return node
        if isinstance(node, dict):
            items = {k: render(v) for k, v in node.items()}
            return {k: v for k, v in items.items() if v is not _OMITTED} or _OMITTED
        if isinstance(node, list):
            return [v for v in map(render, node) if v is not _OMITTED] or _OMITTED
        match = _WHOLE_VALUE.fullmatch(node) if isinstance(node, str) else None
        if not match:
            return node
        value = values.get(match[1])
        if value is None:
            return _OMITTED
        if isinstance(value, date):
            return {"$date": f"{value.isoformat()}T00:00:00Z"}
        return value

    result = render(pipeline)
    return [] if result is _OMITTED else result
