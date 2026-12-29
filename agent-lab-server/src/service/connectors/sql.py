"""Data source SQL: PostgreSQL (psycopg) và MySQL / MariaDB (PyMySQL). Truy vấn là một câu SELECT.

Câu SQL của LLM được phân tích bằng `sqlglot` trước khi chạy:
- đúng một câu, và là câu đọc (SELECT / UNION / WITH … SELECT);
- không có INSERT / UPDATE / DELETE / DDL / SELECT INTO / FOR UPDATE, không gọi hàm nguy hiểm
  (pg_sleep, pg_read_file, dblink, LOAD_FILE…);
- chỉ đọc bảng đã cho phép, không nhắc tới cột bị ẩn;
- server tự đặt LIMIT = row_limit + 1.
Kết nối còn được đặt ở chế độ chỉ đọc + giới hạn thời gian ngay trong session của database.
"""

import re
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from typing import TYPE_CHECKING
from urllib import parse

import sqlglot
from sqlglot import exp

from schemas import (
    AgentDataSourceFieldModel,
    AgentDataSourceProbeDto,
    AgentDataSourceQueryDto,
    AgentDataSourceTableSchemaModel,
    AgentDataSourceTypeEnum,
    AgentSqlRowsDto,
)
from service import connectors as agent_connectors
from service.connectors import templates as connector_templates

if TYPE_CHECKING:
    import psycopg
    import pymysql

_DIALECTS = {
    AgentDataSourceTypeEnum.postgres: "postgres",
    AgentDataSourceTypeEnum.mysql: "mysql",
}
_MYSQL_SYSTEM_DBS = {"information_schema", "mysql", "performance_schema", "sys"}
_WRITE_NODES = tuple(
    getattr(exp, name)
    for name in (
        "Insert",
        "Update",
        "Delete",
        "Create",
        "Drop",
        "Alter",
        "AlterTable",
        "Command",
        "Merge",
        "Into",
        "Lock",
        "TruncateTable",
        "Grant",
        "Set",
        "Copy",
    )
    if hasattr(exp, name)
)
_BLOCKED_FUNCS = {
    "pg_sleep",
    "pg_read_file",
    "pg_read_binary_file",
    "pg_ls_dir",
    "pg_stat_file",
    "lo_import",
    "lo_export",
    "dblink",
    "dblink_exec",
    "pg_terminate_backend",
    "pg_cancel_backend",
    "set_config",
    "query_to_xml",
    "sleep",
    "benchmark",
    "load_file",
    "get_lock",
    "sys_exec",
}


class SqlUnavailableError(ValueError):
    """Database không trả lời (mất kết nối, quá thời gian), không phải do truy vấn sai."""


def _postgres_uri(uri: str) -> str:
    """
    URI cho psycopg. Neon mặc định đưa host "-pooler", loại này từ chối các tuỳ chọn chỉ đọc và
    giới hạn thời gian đặt lúc kết nối, nên đổi sang host trực tiếp của cùng database.
    """
    uri = uri.replace("postgres://", "postgresql://", 1)
    return re.sub(r"-pooler(\.[\w.-]+\.neon\.tech)", r"\1", uri, count=1)


def _connect(
    type_: AgentDataSourceTypeEnum, uri: str, database: str, timeout_s: int
) -> "psycopg.Connection | pymysql.connections.Connection":
    """
    Kết nối ở chế độ chỉ đọc, có giới hạn thời gian mỗi câu lệnh.

    Raises:
        ValueError: không kết nối được (PostgreSQL: SqlUnavailableError)
    """
    if type_ == AgentDataSourceTypeEnum.postgres:
        import psycopg

        try:
            return psycopg.connect(
                _postgres_uri(uri),
                **({"dbname": database} if database else {}),
                connect_timeout=max(timeout_s, 3),
                autocommit=True,
                options=f"-c statement_timeout={timeout_s * 1000} "
                "-c default_transaction_read_only=on",
            )
        except psycopg.Error as e:
            raise SqlUnavailableError(f"PostgreSQL: {e}".strip()) from e

    import pymysql

    parts = parse.urlsplit(uri)
    try:
        conn = pymysql.connect(
            host=parts.hostname or "localhost",
            port=parts.port or 3306,
            user=parse.unquote(parts.username or ""),
            password=parse.unquote(parts.password or ""),
            database=database or parse.unquote(parts.path.lstrip("/")) or None,
            connect_timeout=max(timeout_s, 3),
            read_timeout=timeout_s + 2,
            charset="utf8mb4",
            autocommit=True,
        )
        with conn.cursor() as cur:
            cur.execute("SET SESSION TRANSACTION READ ONLY")
            try:
                cur.execute(
                    f"SET SESSION MAX_EXECUTION_TIME = {timeout_s * 1000}"
                )  # MySQL
            except pymysql.Error:
                cur.execute(f"SET SESSION max_statement_time = {timeout_s}")  # MariaDB
    except pymysql.Error as e:
        raise ValueError(f"MySQL: {e}") from e
    return conn


def _fetch(
    conn: "psycopg.Connection | pymysql.connections.Connection",
    sql: str,
    params: tuple = (),
) -> AgentSqlRowsDto:
    with conn.cursor() as cur:
        # Không có tham số thì truyền None: với () driver coi `%` trong LIKE '%abc%' là placeholder.
        cur.execute(sql, params or None)
        names = [d[0] for d in cur.description or []]
        return AgentSqlRowsDto(names, list(cur.fetchall()))


@contextmanager
def session(source: dict) -> Iterator[Callable[..., AgentSqlRowsDto]]:
    """
    Một kết nối chỉ đọc để tool có sẵn chạy SQL do code viết: `fetch(sql, params)`.
    Không qua `check_sql` nên không được đưa SQL của LLM vào đây.

    Raises:
        SqlUnavailableError: mất kết nối PostgreSQL hoặc quá thời gian
        ValueError: truy vấn lỗi
    """
    import psycopg

    type_ = AgentDataSourceTypeEnum(source["type"])
    conn = _connect(type_, source["uri"], source.get("database", ""), source.get("timeout_s", 5))
    try:
        yield lambda sql, params=(): _fetch(conn, sql, params)
    except ValueError:
        raise
    except psycopg.OperationalError as e:
        raise SqlUnavailableError(f"{type_.value}: {e}") from e
    except Exception as e:
        raise ValueError(f"{type_.value}: {e}") from e
    finally:
        conn.close()


def _current_database(
    type_: AgentDataSourceTypeEnum,
    conn: "psycopg.Connection | pymysql.connections.Connection",
) -> str:
    sql = (
        "SELECT current_database()"
        if type_ == AgentDataSourceTypeEnum.postgres
        else "SELECT DATABASE()"
    )
    return _fetch(conn, sql)[1][0][0] or ""


def probe(
    type_: AgentDataSourceTypeEnum, uri: str, database: str
) -> AgentDataSourceProbeDto:
    """Kết nối thử và liệt kê database cùng bảng có thể đọc."""
    conn = _connect(type_, uri, database, 10)
    try:
        current = _current_database(type_, conn)
        if type_ == AgentDataSourceTypeEnum.postgres:
            databases = [
                r[0]
                for r in _fetch(
                    conn,
                    "SELECT datname FROM pg_database WHERE NOT datistemplate AND datallowconn "
                    "ORDER BY 1",
                )[1]
            ]
            rows = _fetch(
                conn,
                "SELECT table_schema, table_name FROM information_schema.tables "
                "WHERE table_schema NOT IN ('pg_catalog', 'information_schema') "
                "ORDER BY table_schema <> 'public', table_schema, table_name",
            )[1]
            tables = [t if s == "public" else f"{s}.{t}" for s, t in rows]
        else:
            databases = [
                r[0]
                for r in _fetch(conn, "SHOW DATABASES")[1]
                if r[0] not in _MYSQL_SYSTEM_DBS
            ]
            if not current:
                raise ValueError("Add the database name to the URI or pick one")
            tables = [
                r[0]
                for r in _fetch(
                    conn,
                    "SELECT table_name FROM information_schema.tables WHERE table_schema = %s "
                    "ORDER BY table_name",
                    (current,),
                )[1]
            ]
    except ValueError:
        raise
    except Exception as e:
        raise ValueError(f"{type_.value}: {e}") from e
    finally:
        conn.close()
    return AgentDataSourceProbeDto(current, databases, tables)


def inspect(
    type_: AgentDataSourceTypeEnum, uri: str, database: str, tables: list[str]
) -> list[AgentDataSourceTableSchemaModel]:
    """Đọc schema các bảng / collection được chọn."""
    conn = _connect(type_, uri, database, 10)
    try:
        current = _current_database(type_, conn)
        schemas, missing = [], []
        for name in tables:
            # Tên bảng → (schema, bảng). Postgres: "sales.orders", hoặc "orders" (= public).
            prefix, _, table = name.rpartition(".")
            schema = (
                (prefix or "public")
                if type_ == AgentDataSourceTypeEnum.postgres
                else current
            )
            columns = _fetch(
                conn,
                "SELECT column_name, data_type FROM information_schema.columns "
                "WHERE table_schema = %s AND table_name = %s ORDER BY ordinal_position",
                (schema, table),
            )[1]
            if not columns:
                missing.append(name)
                continue
            if type_ == AgentDataSourceTypeEnum.postgres:
                estimate = _fetch(
                    conn,
                    "SELECT c.reltuples::bigint FROM pg_class c "
                    "JOIN pg_namespace n ON n.oid = c.relnamespace "
                    "WHERE n.nspname = %s AND c.relname = %s",
                    (schema, table),
                )[1]
            else:
                estimate = _fetch(
                    conn,
                    "SELECT table_rows FROM information_schema.tables "
                    "WHERE table_schema = %s AND table_name = %s",
                    (schema, table),
                )[1]
            n_rows = estimate[0][0] if estimate and estimate[0][0] is not None else None
            schemas.append(
                AgentDataSourceTableSchemaModel(
                    name=name,
                    fields=[
                        AgentDataSourceFieldModel(name=c, type=str(t))
                        for c, t in columns
                    ],
                    # Postgres trả -1 khi bảng chưa từng được ANALYZE.
                    n_rows=(
                        int(n_rows) if n_rows is not None and int(n_rows) >= 0 else None
                    ),
                )
            )
    except ValueError:
        raise
    except Exception as e:
        raise ValueError(f"{type_.value}: {e}") from e
    finally:
        conn.close()
    if missing:
        raise ValueError(f"Table not found: {', '.join(missing)}")
    return schemas


def check_sql(
    type_: AgentDataSourceTypeEnum,
    sql: str,
    tables: list[dict],
    database: str,
    row_limit: int,
) -> str:
    """
    Kiểm tra câu SQL chỉ đọc và đúng phạm vi, trả câu SQL sẽ chạy (đã đặt LIMIT).

    Raises:
        ValueError: không phải một câu SELECT hợp lệ, hoặc vi phạm phạm vi được phép
    """
    dialect = _DIALECTS[type_]
    try:
        statements = [
            s for s in sqlglot.parse(sql.strip().rstrip(";"), read=dialect) if s
        ]
    except sqlglot.errors.ParseError as e:
        raise ValueError(f"SQL syntax error: {e}") from e
    if len(statements) != 1:
        raise ValueError("Send exactly one SQL statement")
    statement = statements[0]
    if not isinstance(statement, exp.Query):
        raise ValueError("Only SELECT queries are allowed (read-only)")
    for node in statement.walk():
        if isinstance(node, _WRITE_NODES):
            raise ValueError(f"{node.key.upper()} is not allowed (read-only)")
        if isinstance(node, exp.Func):
            name = (
                node.name if isinstance(node, exp.Anonymous) else node.sql_name()
            ).lower()
            if name in _BLOCKED_FUNCS:
                raise ValueError(f"Function {name}() is not allowed")

    # Bảng: chỉ những bảng đã cho phép (tên CTE trong WITH thì không phải bảng thật).
    allowed = {t["name"].lower() for t in tables}
    ctes = {cte.alias_or_name.lower() for cte in statement.find_all(exp.CTE)}
    for table in statement.find_all(exp.Table):
        name, schema = table.name.lower(), table.db.lower()
        if not name or (not schema and name in ctes):
            continue
        ok = f"{schema}.{name}" in allowed or (
            name in allowed and schema in ("", "public", database.lower())
        )
        if not ok:
            raise ValueError(
                f"Table {table.sql(dialect=dialect)!r} is not allowed. "
                f"Allowed: {', '.join(sorted(allowed))}"
            )

    hidden = agent_connectors.hidden_set(tables)
    for column in statement.find_all(exp.Column):
        if agent_connectors.is_hidden(column.name, hidden):
            raise ValueError(f"Column {column.name!r} is hidden and cannot be used")

    # LIMIT: giữ LIMIT nhỏ hơn của câu gốc, còn lại đặt row_limit + 1 (dòng dư = biết bị cắt).
    cap = row_limit + 1
    if isinstance(statement, exp.Select):
        limit = statement.args.get("limit")
        current = limit.expression if limit else None
        if current is not None and not isinstance(current, exp.Literal):
            # LIMIT là tham số hoặc biểu thức: giữ nguyên, bọc thêm một lớp giới hạn.
            statement = exp.select("*").from_(statement.subquery("_q")).limit(cap)
        elif not (
            isinstance(current, exp.Literal)
            and current.is_int
            and int(current.this) <= cap
        ):
            statement = statement.limit(cap)
    else:
        statement = exp.select("*").from_(statement.subquery("_q")).limit(cap)
    return statement.sql(dialect=dialect)


def check_template(
    type_: AgentDataSourceTypeEnum, source: dict, sql: str
) -> tuple[str, dict[str, str]]:
    """
    Kiểm tra câu SQL mẫu có tham số `:ten`. Trả câu SQL với tham số là định danh ngẫu nhiên và
    {định danh: tên tham số}.

    Raises:
        ValueError: SQL sai, ngoài phạm vi, hoặc tham số không đứng ở vị trí một giá trị
    """
    marked, tokens = connector_templates.mark(sql)
    try:
        checked = check_sql(
            type_,
            marked,
            agent_connectors.allowed_tables(source),
            source.get("database", ""),
            source.get("row_limit", 50),
        )
        connector_templates.require_values(checked, _DIALECTS[type_], tokens)
    except ValueError as e:
        raise ValueError(connector_templates.unmark(str(e), tokens)) from e
    return checked, tokens


def _bind(
    type_: AgentDataSourceTypeEnum,
    conn: "psycopg.Connection | pymysql.connections.Connection",
    sql: str,
    tokens: dict[str, str],
    values: dict,
) -> str:
    """Điền giá trị vào câu SQL của `check_template`, driver tự escape theo kết nối."""
    template = sql.replace("%", "%%")
    for token in tokens:
        template = template.replace(token, f"%({token})s")
    params = {token: values[name] for token, name in tokens.items()}
    if type_ == AgentDataSourceTypeEnum.mysql:
        with conn.cursor() as cur:
            return cur.mogrify(template, params)
    import psycopg

    return psycopg.ClientCursor(conn).mogrify(template, params)


def run(
    type_: AgentDataSourceTypeEnum,
    source: dict,
    tool_input: dict,
    values: dict | None = None,
) -> AgentDataSourceQueryDto:
    """
    Kiểm tra và chạy truy vấn chỉ đọc trong phạm vi được phép. `values` là giá trị cho các
    tham số `:ten`; None khi câu SQL không phải câu mẫu.
    """
    sql = str(tool_input.get("sql", "")).strip()
    if not sql:
        raise ValueError("sql is required")
    row_limit = source.get("row_limit", 50)
    database = source.get("database", "")
    tokens: dict[str, str] = {}
    if values is None:
        final_sql = check_sql(
            type_, sql, agent_connectors.allowed_tables(source), database, row_limit
        )
    else:
        final_sql, tokens = check_template(type_, source, sql)

    conn = _connect(type_, source["uri"], database, source.get("timeout_s", 5))
    try:
        if tokens:
            final_sql = _bind(type_, conn, final_sql, tokens, values)
        names, records = _fetch(conn, final_sql)
    except Exception as e:
        raise ValueError(f"{type_.value}: {e}") from e
    finally:
        conn.close()

    # JOIN hay trả nhiều cột trùng tên (id, name…): thêm hậu tố để không mất cột.
    columns: list[str] = []
    for name in names:
        unique, n = name, 2
        while unique in columns:
            unique, n = f"{name}_{n}", n + 1
        columns.append(unique)
    hidden = agent_connectors.hidden_set(source["tables"])
    rows = [
        agent_connectors.to_json(dict(zip(columns, r)), hidden)
        for r in records[:row_limit]
    ]
    visible = [c for c in columns if not agent_connectors.is_hidden(c, hidden)]
    return AgentDataSourceQueryDto(final_sql, visible, rows, len(records) > row_limit)
