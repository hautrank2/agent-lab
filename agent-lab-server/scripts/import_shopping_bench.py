"""Nạp ShoppingBench: sản phẩm vào PostgreSQL (Neon), testcase vào MongoDB.

    .venv\\Scripts\\python scripts/import_shopping_bench.py

Cần `SHOP_PG_URI` (chủ database) và `MONGODB_URI` trong .env. Các bước, chạy lại được bất cứ lúc nào:

1. Tải 3 file testcase (khoảng 1 MB) vào RAM.
2. Đọc catalog 1,47 GB theo luồng để chọn sản phẩm. Kết quả lưu ở storage/shopping-bench
   (vài chục MB) nên lần sau bỏ qua bước này.
3. Đọc catalog lần hai, ghi sản phẩm được chọn vào bảng `products`. Sản phẩm đã có thì bỏ qua.
4. Tạo index và role chỉ đọc cho agent; ghi URI của role đó vào .env (`SHOP_PG_READER_URI`).
5. Kiểm tra mọi đáp án đều có trong bảng, rồi nạp testcase vào collection `shopping_cases`.

Catalog không ghi ra ổ đĩa. Đáp án chỉ nằm ở MongoDB: agent đọc được `products` thì không được
thấy đáp án. Nguồn: https://github.com/yjwjy/ShoppingBench (Apache 2.0), ghim theo commit.
"""

import argparse
import hashlib
import http.client
import json
import os
import secrets
import sys
import time
import zlib
from collections.abc import Iterator
from pathlib import Path
from urllib import parse, request

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

import numpy as np  # noqa: E402
import psycopg  # noqa: E402
from dotenv import load_dotenv  # noqa: E402
from psycopg import sql  # noqa: E402
from psycopg.types.json import Jsonb  # noqa: E402

from service import db as agent_db  # noqa: E402

COMMIT = "204dfba767cf849fe33535e42293e8973fb017ea"
CATALOG_URL = (
    f"https://media.githubusercontent.com/media/yjwjy/ShoppingBench/{COMMIT}"
    "/resources/documents.jsonl.gz"
)
CATALOG_BYTES = 1_471_795_629
CATALOG_SHA256 = "a0ba9a8618ce72a7b383a6de31acf6e5bf138873da0d13ad8a1a6b0271e8e9d1"
CASES_URL = (
    f"https://raw.githubusercontent.com/yjwjy/ShoppingBench/{COMMIT}"
    "/data/synthesize_{kind}_test.jsonl"
)
CASES_SHA256 = {
    "product": "46d044e1129f3f8782ac6fef8409692581ff4ff3834e2d3a0fc5d54e0dc9ae8f",
    "shop": "85f36aecc1ff33246bcb7137e4b0bf828474f5e58f26af4a90a0bb08bdbd02c9",
    "voucher": "2291294181d49517f898027acf9d893f9be0951c00eece4fb21640adca94d1ad",
}
CACHE_DIR = ROOT / "storage" / "shopping-bench"
READER_ROLE = "shop_reader"
BATCH_ROWS = 5_000
MAX_STALLED_RETRIES = 8  # số lần nối lại liên tiếp mà không nhận thêm byte nào

# Nhóm ưu tiên khi chọn sản phẩm, số nhỏ được lấy trước.
TIERS = ("đáp án", "cùng shop với đáp án", "cùng danh mục với đáp án", "còn lại")

COLUMNS = (
    "product_id", "shop_id", "title", "brand", "category", "price", "sold_count",
    "services", "sku_options", "attributes", "short_description", "image_url",
)  # fmt: skip
CREATE_TABLE = """
CREATE TABLE IF NOT EXISTS products (
    product_id        bigint PRIMARY KEY,
    shop_id           bigint,  -- một số sản phẩm gốc không ghi shop
    title             text NOT NULL,
    brand             text NOT NULL,
    category          text NOT NULL,
    price             double precision NOT NULL,
    sold_count        integer NOT NULL,
    services          text[] NOT NULL,
    sku_options       jsonb NOT NULL,
    attributes        jsonb NOT NULL,
    short_description text NOT NULL,
    image_url         text NOT NULL,
    -- Cùng nội dung với chỉ mục gốc của ShoppingBench: tên, phân loại, thuộc tính.
    search            tsvector GENERATED ALWAYS AS (
        setweight(to_tsvector('english', title), 'A')
        || jsonb_to_tsvector('english', sku_options, '["string"]')
        || jsonb_to_tsvector('english', attributes, '["string"]')
    ) STORED
)
"""
CREATE_INDEXES = {
    "products_search_idx": "USING gin (search)",
    "products_shop_idx": "(shop_id)",
    "products_category_idx": "(category, price)",
}


def read_catalog(label: str) -> Iterator[dict]:
    """
    Đọc từng sản phẩm của catalog theo luồng, tự nối lại đúng chỗ khi rớt mạng.

    Raises:
        OSError: nối lại nhiều lần vẫn không tải tiếp được
        ValueError: nội dung tải về không khớp SHA-256
    """
    unzip = zlib.decompressobj(31)
    digest = hashlib.sha256()
    offset, tail, stalled = 0, b"", 0
    started = shown = time.monotonic()
    while offset < CATALOG_BYTES:
        before = offset
        try:
            req = request.Request(CATALOG_URL, headers={"Range": f"bytes={offset}-"})
            with request.urlopen(req, timeout=60) as response:
                if response.status != 206:
                    raise OSError(f"máy chủ không hỗ trợ tải tiếp ({response.status})")
                while chunk := response.read(1 << 20):
                    offset += len(chunk)
                    digest.update(chunk)
                    lines = (tail + unzip.decompress(chunk)).split(b"\n")
                    tail = lines.pop()
                    for line in lines:
                        yield json.loads(line)["product"]
                    if time.monotonic() - shown > 15:
                        shown = time.monotonic()
                        left = (shown - started) / offset * (CATALOG_BYTES - offset)
                        print(
                            f"  {label}: {offset / CATALOG_BYTES:.0%}, còn khoảng {left / 60:.0f} phút",
                            flush=True,
                        )
        except (OSError, http.client.HTTPException) as e:
            print(f"  Mất kết nối ({e}), đang nối lại…", flush=True)
        stalled = 0 if offset > before else stalled + 1
        if stalled > MAX_STALLED_RETRIES:
            raise OSError("Không tải tiếp được catalog, kiểm tra mạng rồi chạy lại")
        if offset < CATALOG_BYTES:
            time.sleep(min(2**stalled, 30))
    if digest.hexdigest() != CATALOG_SHA256 or not unzip.eof or unzip.unused_data:
        raise ValueError("Catalog tải về không khớp bản đã ghim")
    if tail.strip():
        yield json.loads(tail)["product"]


def to_row(product: dict) -> tuple:
    """Sản phẩm → một dòng của bảng `products`. PostgreSQL không nhận ký tự NUL."""
    p = json.loads(json.dumps(product).replace("\\u0000", ""))
    return (
        int(p["product_id"]),
        int(p["shop_id"]) if p["shop_id"] else None,
        p["title"],
        p["brand"] or "",
        p["category"],
        float(p["price"]),
        int(p["sold_count"]),
        p["service"] or [],
        Jsonb(p["sku_options"] or {}),
        Jsonb(p["attributes"] or {}),
        p["short_description"] or "",
        p["main_image_url"] or "",
    )


def copy_rows(conn: psycopg.Connection, products: list[dict]) -> None:
    """Ghi một lô sản phẩm bằng COPY, xong lô nào chắc lô đó."""
    with conn.transaction(), conn.cursor() as cur:
        names = sql.SQL(", ").join(map(sql.Identifier, COLUMNS))
        with cur.copy(sql.SQL("COPY products ({}) FROM STDIN").format(names)) as copy:
            for product in products:
                copy.write_row(to_row(product))


def load_cases() -> list[dict]:
    """
    Tải 750 testcase, đưa ba loại về cùng một dạng.

    Raises:
        ValueError: file không khớp SHA-256
    """
    cases = []
    for kind, expected in CASES_SHA256.items():
        with request.urlopen(CASES_URL.format(kind=kind), timeout=60) as response:
            raw = response.read()
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError(f"File testcase {kind} không khớp bản đã ghim")
        # Không dùng splitlines(): câu hỏi có thể chứa ký tự xuống dòng Unicode như U+2028.
        lines = [line for line in raw.decode("utf-8").split("\n") if line.strip()]
        for number, line in enumerate(lines, 1):
            case = json.loads(line)
            answers = case["reward"]
            cases.append(
                {
                    "_id": f"{kind}-{number:03d}",
                    "kind": kind,
                    "question": case["query"],
                    "answers": answers if isinstance(answers, list) else [answers],
                    "voucher": case.get("voucher"),
                    "source_commit": COMMIT,
                }
            )
    return cases


def scan_catalog(answer_ids: set[int]) -> tuple[np.ndarray, np.ndarray, list[dict]]:
    """
    Đọc cả catalog, trả id và nhóm ưu tiên của mọi sản phẩm, kèm nội dung các sản phẩm đáp án.

    Kết quả được lưu lại; đổi `--limit` không phải đọc lại catalog.
    """
    arrays_file = CACHE_DIR / f"scan-{COMMIT[:8]}.npz"
    answers_file = CACHE_DIR / f"answers-{COMMIT[:8]}.json"
    if not (arrays_file.exists() and answers_file.exists()):
        ids, shops, categories, category_no = [], [], [], {}
        answers = {}
        for product in read_catalog("Lượt 1/2, chọn sản phẩm"):
            product_id = int(product["product_id"])
            ids.append(product_id)
            shops.append(int(product["shop_id"] or 0))  # 0: không ghi shop
            categories.append(
                category_no.setdefault(product["category"], len(category_no))
            )
            if product_id in answer_ids:
                answers.setdefault(product_id, product)
        ids, first = np.unique(np.array(ids, dtype=np.int64), return_index=True)
        shops = np.array(shops, dtype=np.int64)[first]
        categories = np.array(categories, dtype=np.int32)[first]
        is_answer = np.isin(ids, list(answer_ids))
        tiers = np.select(
            [
                is_answer,
                np.isin(shops, shops[is_answer & (shops != 0)]),
                np.isin(categories, categories[is_answer]),
            ],
            [0, 1, 2],
            default=3,
        ).astype(np.int8)
        CACHE_DIR.mkdir(parents=True, exist_ok=True)
        answers_file.write_text(json.dumps(list(answers.values())), encoding="utf-8")
        # Ghi file này sau cùng, qua tên tạm: có nó nghĩa là lượt đọc đã trọn vẹn.
        partial = arrays_file.with_suffix(".tmp.npz")
        np.savez_compressed(partial, ids=ids, tiers=tiers)
        partial.replace(arrays_file)
    with np.load(arrays_file) as saved:
        ids, tiers = saved["ids"], saved["tiers"]
    return ids, tiers, json.loads(answers_file.read_text(encoding="utf-8"))


def select_ids(ids: np.ndarray, tiers: np.ndarray, limit: int) -> np.ndarray:
    """Lấy `limit` sản phẩm theo nhóm ưu tiên; trong một nhóm thì xáo theo id, luôn ra cùng kết quả."""
    shuffled = ids.astype(np.uint64) * np.uint64(0x9E3779B97F4A7C15)
    return np.lexsort((shuffled, tiers))[:limit]


def database_mb(conn: psycopg.Connection) -> float:
    """Dung lượng database hiện tại, tính cả index."""
    return conn.execute("SELECT pg_database_size(current_database())").fetchone()[0] / 1e6


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Nạp ShoppingBench vào PostgreSQL và MongoDB")
    parser.add_argument("--limit", type=int, default=500_000, help="số sản phẩm tối đa")
    parser.add_argument(
        "--max-mb", type=int, default=950, help="dừng khi database tới mức này (Neon free: 1 GB)"
    )
    parser.add_argument("--reset", action="store_true", help="xoá bảng products rồi nạp lại")
    parser.add_argument("--env-file", type=Path, default=ROOT / ".env")
    args = parser.parse_args()

    load_dotenv(args.env_file)
    uri = os.getenv("SHOP_PG_URI", "").strip()
    if not uri:
        sys.exit(f"Thiếu SHOP_PG_URI trong {args.env_file}")
    # Mở cả hai kết nối trước, để sai cấu hình thì báo ngay thay vì sau nửa tiếng.
    mongo = agent_db.get_db()
    try:
        psycopg.connect(uri, connect_timeout=15).close()
    except psycopg.OperationalError as e:
        sys.exit(f"Không kết nối được SHOP_PG_URI: {e}")

    print("1. Tải testcase")
    cases = load_cases()
    answer_ids = {int(a["product_id"]) for case in cases for a in case["answers"]}
    print(f"  {len(cases)} câu, {len(answer_ids)} sản phẩm đáp án")

    print("2. Chọn sản phẩm")
    ids, tiers, answers = scan_catalog(answer_ids)
    if len(answers) != len(answer_ids):
        sys.exit(f"Catalog thiếu {len(answer_ids) - len(answers)} sản phẩm đáp án")
    if args.limit < len(answers):
        sys.exit(f"--limit phải từ {len(answers)} để giữ đủ đáp án")
    chosen = select_ids(ids, tiers, args.limit)
    print(f"  Chọn {len(chosen):,} trong {len(ids):,} sản phẩm")
    for tier, name in enumerate(TIERS):
        print(f"  - {name}: {(tiers[chosen] == tier).sum():,} / {(tiers == tier).sum():,}")

    print("3. Ghi sản phẩm vào PostgreSQL")
    with psycopg.connect(uri, connect_timeout=15, autocommit=True) as conn:
        if args.reset:
            conn.execute("DROP TABLE IF EXISTS products")
        conn.execute(CREATE_TABLE)
        saved = {row[0] for row in conn.execute("SELECT product_id FROM products")}
        extra = len(saved - set(ids[chosen].tolist()))
        if extra:
            sys.exit(f"Bảng đang có {extra:,} sản phẩm ngoài lựa chọn này, chạy lại với --reset")
        missing = set(ids[chosen].tolist()) - saved
        print(f"  Đã có {len(saved):,}, cần ghi thêm {len(missing):,}")
        # Đáp án vào trước: hết chỗ giữa chừng thì testcase vẫn chạy được.
        batch = [p for p in answers if int(p["product_id"]) in missing]
        if batch:
            copy_rows(conn, batch)
            missing -= {int(p["product_id"]) for p in batch}
        if missing:
            batch, n_batches = [], 0
            for product in read_catalog("Lượt 2/2, ghi sản phẩm"):
                product_id = int(product["product_id"])
                if product_id not in missing:
                    continue
                missing.discard(product_id)
                batch.append(product)
                if len(batch) == BATCH_ROWS or not missing:
                    copy_rows(conn, batch)
                    batch, n_batches = [], n_batches + 1
                    if n_batches % 10 == 0 and database_mb(conn) > args.max_mb:
                        sys.exit(
                            f"Database đã {database_mb(conn):.0f} MB, vượt --max-mb. "
                            "Chạy lại với --reset và --limit nhỏ hơn"
                        )
                if not missing:
                    break

        print("4. Tạo index và role chỉ đọc")
        for name, target in CREATE_INDEXES.items():
            conn.execute(f"CREATE INDEX IF NOT EXISTS {name} ON products {target}")
        conn.execute("VACUUM ANALYZE products")
        role = sql.Identifier(READER_ROLE)
        exists = conn.execute(
            "SELECT 1 FROM pg_roles WHERE rolname = %s", (READER_ROLE,)
        ).fetchone()
        if not exists or not os.getenv("SHOP_PG_READER_URI", "").strip():
            password = secrets.token_urlsafe(24)
            conn.execute(
                sql.SQL("{} ROLE {} LOGIN PASSWORD {}").format(
                    sql.SQL("ALTER" if exists else "CREATE"), role, sql.Literal(password)
                )
            )
            parts = parse.urlsplit(uri)
            host = parts.netloc.rpartition("@")[2]
            reader_uri = parse.urlunsplit(
                parts._replace(netloc=f"{READER_ROLE}:{password}@{host}")
            )
            text = args.env_file.read_text(encoding="utf-8") if args.env_file.exists() else ""
            kept = [x for x in text.splitlines() if not x.startswith("SHOP_PG_READER_URI=")]
            kept.append(f"SHOP_PG_READER_URI={reader_uri}")
            args.env_file.write_text("\n".join(kept) + "\n", encoding="utf-8")
            print(f"  Đã ghi SHOP_PG_READER_URI vào {args.env_file.name}")
        conn.execute(
            sql.SQL("ALTER ROLE {} SET default_transaction_read_only = on").format(role)
        )
        conn.execute(sql.SQL("ALTER ROLE {} SET statement_timeout = '15s'").format(role))
        conn.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(role))
        conn.execute(sql.SQL("GRANT SELECT ON products TO {}").format(role))

        print("5. Nạp testcase vào MongoDB")
        n_found = conn.execute(
            "SELECT count(*) FROM products WHERE product_id = ANY(%s)", (list(answer_ids),)
        ).fetchone()[0]
        if n_found != len(answer_ids):
            sys.exit(f"Bảng products thiếu {len(answer_ids) - n_found} sản phẩm đáp án")
        for case in cases:
            mongo.shopping_cases.replace_one({"_id": case["_id"]}, case, upsert=True)

        n_products = conn.execute("SELECT count(*) FROM products").fetchone()[0]
        print(
            f"Xong: {n_products:,} sản phẩm ({database_mb(conn):.0f} MB), "
            f"{mongo.shopping_cases.count_documents({})} testcase"
        )


if __name__ == "__main__":
    main()
