"""Chạy SQL trên container BIRD hoặc data source PostgreSQL và trả giá trị gốc để so sánh.

Không dùng `connectors/sql.py`: connector đó cắt số dòng, cắt chuỗi dài và ẩn cột cho LLM đọc,
so sánh trên kết quả đã cắt sẽ sai. An toàn dựa vào phiên chỉ đọc, timeout, trần số dòng và
quyền của role `bird_ro`; với data source, SQL phải qua `evaluations.check_sql` trước.
"""

import os
import time

import psycopg

from schemas import AgentScoringExecutionDto, AgentScoringFailReasonEnum

DEFAULT_URI = "postgresql://bird_ro:bird_ro@127.0.0.1:55433"
TIMEOUT_S = 30  # như script gốc của BIRD
MAX_ROWS = 1_000_000  # JOIN thiếu điều kiện có thể trả vô hạn dòng, làm hết RAM


def uri() -> str:
    """URI của container BIRD (role chỉ đọc), đổi được bằng SCORING_PG_URI."""
    return os.getenv("SCORING_PG_URI", "").strip() or DEFAULT_URI


def connect(db_id: str) -> psycopg.Connection:
    """
    Kết nối một database BIRD bằng role chỉ đọc.

    Raises:
        ValueError: container chưa chạy hoặc sai cấu hình
    """
    try:
        return psycopg.connect(
            uri(),
            dbname=db_id,
            autocommit=True,
            connect_timeout=5,
            options=f"-c statement_timeout={TIMEOUT_S * 1000} "
            "-c default_transaction_read_only=on",
        )
    except psycopg.Error as e:
        raise ValueError(
            "Cannot connect to the BIRD database — run "
            f"`docker compose -f scoring/docker-compose.yml up -d --wait` ({e})"
        ) from e


def connect_source(source: dict) -> psycopg.Connection:
    """
    Kết nối một data source PostgreSQL ở chế độ chỉ đọc.

    Raises:
        ValueError: không kết nối được
    """
    try:
        return psycopg.connect(
            source["uri"].replace("postgres://", "postgresql://", 1),
            **({"dbname": source["database"]} if source.get("database") else {}),
            autocommit=True,
            connect_timeout=10,
            options=f"-c statement_timeout={TIMEOUT_S * 1000} "
            "-c default_transaction_read_only=on",
        )
    except psycopg.Error as e:
        raise ValueError(f"Cannot connect to data source “{source['name']}”: {e}") from e


def execute(conn: psycopg.Connection, sql: str) -> AgentScoringExecutionDto:
    """
    Chạy một câu SQL. SQL sai hoặc quá giờ là kết quả chấm (`fail_reason`), không phải exception.

    Raises:
        ValueError: mất kết nối tới database — lỗi hạ tầng, không tính là model sai
    """
    started = time.perf_counter()
    rows: list[tuple] = []
    reason, error, columns = None, "", []
    try:
        with conn.cursor() as cur:
            # stream() dùng extended protocol: chỉ nhận đúng một câu lệnh, đọc từng dòng.
            for row in cur.stream(sql):
                rows.append(row)
                if len(rows) > MAX_ROWS:
                    raise OverflowError(f"More than {MAX_ROWS:,} rows")
            columns = [d.name for d in cur.description or []]
    except psycopg.errors.QueryCanceled:
        reason, error = AgentScoringFailReasonEnum.timeout, f"Over {TIMEOUT_S}s"
    except (psycopg.Error, OverflowError, ValueError) as e:
        if conn.broken or conn.closed:
            raise ValueError(f"Lost connection to the database: {e}") from e
        reason, error = AgentScoringFailReasonEnum.sql_error, str(e).strip()
    elapsed_ms = (time.perf_counter() - started) * 1000
    return AgentScoringExecutionDto(
        columns, [] if reason else rows, elapsed_ms, reason, error
    )
