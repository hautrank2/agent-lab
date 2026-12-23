"""Kiểm tra database BIRD đang nối tới (Docker local, SSH tunnel hoặc máy ảo) có dùng để chấm được không.

Chạy: .venv/Scripts/python.exe scripts/test_scoring_db.py [--host <IP máy ảo>]
Đọc SCORING_PG_URI trong .env như server. Không gọi LLM, không giữ lại thay đổi nào.
`--host` kiểm tra thêm từ bên ngoài: SSH mở, cổng Postgres đóng. Xem docs/scoring/oracle-vm.md.
"""

import argparse
import socket
import statistics
import sys
import time
from pathlib import Path

import psycopg
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.stdout.reconfigure(encoding="utf-8")
load_dotenv(ROOT / ".env")

from service.scoring import executor  # noqa: E402

# (số bảng, tổng số dòng) của image 3036197201/bird-mini-dev-postgresql:20261009.
EXPECTED = {
    "california_schools": (3, 29_941),
    "card_games": (6, 803_445),
    "codebase_community": (8, 740_646),
    "debit_card_specializing": (5, 423_050),
    "european_football_2": (7, 222_796),
    "financial": (8, 1_079_680),
    "formula_1": (13, 493_257),
    "student_club": (8, 42_511),
    "superhero": (10, 10_614),
    "thrombosis_prediction": (3, 15_252),
    "toxicology": (4, 36_922),
}
FORBIDDEN = {
    "tạo bảng": "CREATE TABLE scoring_probe (i int)",
    "tạo bảng tạm": "CREATE TEMP TABLE scoring_probe (i int)",
    "sửa dữ liệu": "UPDATE superhero SET id = id WHERE false",
    "xóa dữ liệu": "DELETE FROM superhero WHERE false",
    "đọc file của server": "SELECT pg_read_file('PG_VERSION')",
    "chạy lệnh hệ điều hành": "COPY (SELECT 1) TO PROGRAM 'true'",
}
SLOW_MS = 5  # độ trễ mạng lớn hơn mức này làm nhiễu R-VES

failures: list[str] = []


def check(name: str, ok: bool, detail: object = "") -> None:
    print(("PASS" if ok else "FAIL"), name, "" if ok else detail)
    if not ok:
        failures.append(name)


def denied(conn: psycopg.Connection, sql: str) -> bool:
    """SQL bị chặn bởi quyền của role, kể cả khi LLM tự tắt chế độ chỉ đọc. Luôn rollback."""
    try:
        with conn.transaction(force_rollback=True):
            conn.execute("SET TRANSACTION READ WRITE")
            conn.execute(sql)
    except psycopg.errors.InsufficientPrivilege:
        return True
    except psycopg.Error as e:
        print(f"     {type(e).__name__}: {e}")
    return False


def is_open(host: str, port: int) -> bool:
    try:
        with socket.create_connection((host, port), timeout=5):
            return True
    except OSError:
        return False


parser = argparse.ArgumentParser()
parser.add_argument("--host", help="IP public của máy ảo")
host = parser.parse_args().host
started = time.time()

try:
    executor.connect("superhero").close()
except ValueError as e:
    print(f"FAIL kết nối: {e}")
    print("Dùng máy ảo thì kiểm tra cửa sổ SSH tunnel còn mở và VM đang chạy.")
    sys.exit(1)

for db_id, expected in EXPECTED.items():
    try:
        with executor.connect(db_id) as conn:
            tables = [r[0] for r in conn.execute(
                "SELECT quote_ident(tablename) FROM pg_tables WHERE schemaname = 'public'"
            )]
            rows = sum(conn.execute(f"SELECT count(*) FROM {t}").fetchone()[0] for t in tables)
            check(f"{db_id}: đủ bảng và dòng", (len(tables), rows) == expected, (len(tables), rows))
            check(
                f"{db_id}: chỉ đọc",
                denied(conn, FORBIDDEN["tạo bảng"]) and denied(conn, FORBIDDEN["tạo bảng tạm"]),
            )
            analyzed = conn.execute(
                "SELECT count(*) FROM pg_stats WHERE schemaname = 'public'"
            ).fetchone()[0]
            check(f"{db_id}: đã ANALYZE", analyzed > 0)
    except (ValueError, psycopg.Error) as e:
        check(f"{db_id}: đọc được", False, e)

with executor.connect("superhero") as conn:
    version = conn.info.server_version // 10_000
    check("PostgreSQL 14 như đề BIRD", version == 14, version)
    role = conn.execute(
        "SELECT rolsuper OR rolcreatedb OR rolcreaterole FROM pg_roles WHERE rolname = current_user"
    ).fetchone()
    check("role không có quyền quản trị", role == (False,))
    for name, sql in FORBIDDEN.items():
        check(f"chặn {name}", denied(conn, sql))

    samples = []
    for _ in range(20):
        t = time.perf_counter()
        conn.execute("SELECT 1").fetchone()
        samples.append((time.perf_counter() - t) * 1000)
    latency = statistics.median(samples)
    noisy = " — R-VES sẽ nhiễu, EX và Soft F1 không sao" if latency > SLOW_MS else ""
    print(f"INFO độ trễ mỗi truy vấn: {latency:.1f} ms{noisy}")

if host:
    check(f"{host}: SSH mở (cổng 22)", is_open(host, 22))
    for port in (5432, 55433):
        check(f"{host}: cổng {port} đóng", not is_open(host, port), "đang mở ra ngoài, đóng ngay")
else:
    print("SKIP cổng mở ra Internet: thêm --host <IP máy ảo> để kiểm tra")

print(f"{'FAILED: ' + ', '.join(failures) if failures else 'All passed'} ({time.time() - started:.0f}s)")
sys.exit(bool(failures))
