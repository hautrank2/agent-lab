"""Chuyển file gốc của mọi tài liệu sang storage hiện tại (AGENT_STORAGE_BACKEND).

Dùng khi đổi backend (vd local → Cloudflare R2), khi tài liệu cũ còn lưu
đường dẫn tuyệt đối `storage_path`, hoặc khi key đổi dạng (vd "<kb_id>/..." →
"knowledge_base/<kb_id>/...").

    .venv\\Scripts\\python scripts/migrate_storage.py           # chạy thử, không ghi gì
    .venv\\Scripts\\python scripts/migrate_storage.py --apply   # upload + cập nhật DB

Với mỗi tài liệu:
1. Bỏ qua nếu `storage_key` đã đúng dạng hiện tại và file có trong storage.
2. Tìm file nguồn: key cũ trong storage hiện tại → `storage_path` cũ → thư mục local.
3. Kiểm tra sha256 khớp `content_hash` đã lưu lúc upload — sai thì không chuyển.
4. Ghi vào storage hiện tại, đọc lại và kiểm tra sha256 lần nữa.
5. Ghi `storage_key`, bỏ `storage_path` trong MongoDB; xoá bản ở key cũ trong storage.

File local KHÔNG bị xoá — kiểm tra xong trên giao diện rồi tự xoá thư mục cũ.
"""
import hashlib
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(ROOT / ".env")

from service import db as agent_db  # noqa: E402
from service import storage as agent_storage  # noqa: E402
from service.storage import local as storage_local  # noqa: E402


def main() -> None:
    apply = "--apply" in sys.argv[1:]
    backend = agent_storage.backend_name()
    print(f"Storage backend: {backend} · mode: {'APPLY' if apply else 'dry run'}\n")

    db = agent_db.get_db()
    counts = {"ok": 0, "skipped": 0, "missing": 0, "mismatch": 0}
    for doc in db.documents.find().sort("created_at", 1):
        key = agent_storage.make_key(doc["kb_id"], doc["_id"], doc["ext"])
        old_key = doc.get("storage_key")
        label = f"{doc['filename']} ({key})"

        if old_key == key and agent_storage.exists(key):
            print(f"= {label}: already in {backend}")
            counts["skipped"] += 1
            continue

        # Tìm file nguồn: key cũ trong storage hiện tại (vd "<kb_id>/..." trước khi
        # có thư mục knowledge_base/), đường dẫn tuyệt đối cũ, rồi thư mục local.
        raw: bytes | None = None
        source = ""
        if old_key and old_key != key:
            try:
                raw = agent_storage.read(old_key)
                source = agent_storage.location(old_key)
            except FileNotFoundError:
                raw = None
        if raw is None:
            candidates = [Path(p) for p in [doc.get("storage_path")] if p]
            candidates += [storage_local.root() / k for k in (key, old_key) if k]
            path = next((p for p in candidates if p.is_file()), None)
            if path is None:
                tried = ", ".join(map(str, candidates))
                print(f"! {label}: source file not found ({tried})")
                counts["missing"] += 1
                continue
            raw = path.read_bytes()
            source = str(path)

        if hashlib.sha256(raw).hexdigest() != doc["content_hash"]:
            print(f"! {label}: sha256 does not match content_hash — not migrated")
            counts["mismatch"] += 1
            continue

        if not apply:
            print(f"> {label}: would copy {len(raw):,} bytes from {source}")
            counts["ok"] += 1
            continue

        agent_storage.save(key, raw)
        if hashlib.sha256(agent_storage.read(key)).hexdigest() != doc["content_hash"]:
            print(f"! {label}: read-back check failed — DB not updated")
            counts["mismatch"] += 1
            continue
        db.documents.update_one(
            {"_id": doc["_id"]},
            {"$set": {"storage_key": key}, "$unset": {"storage_path": ""}},
        )
        # Đã chép và kiểm tra xong ở key mới → bỏ bản ở key cũ trong storage hiện tại.
        if old_key and old_key != key and source == agent_storage.location(old_key):
            agent_storage.delete(old_key)
        print(f"+ {label}: {len(raw):,} bytes → {agent_storage.location(key)}")
        counts["ok"] += 1

    verb = "migrated" if apply else "to migrate"
    print(
        f"\n{counts['ok']} {verb} · {counts['skipped']} already done · "
        f"{counts['missing']} missing · {counts['mismatch']} hash mismatch"
    )
    if not apply and counts["ok"]:
        print("Run again with --apply to upload and update MongoDB.")


if __name__ == "__main__":
    main()
