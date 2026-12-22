"""Bộ đề BIRD Mini-Dev bản 2026-10-28 (giấy phép CC BY-SA 4.0), không commit vào git.

Ghim theo SHA-256 trong manifest của BIRD: tác giả đổi đáp án thì tải về sẽ báo lỗi, thay vì
lặng lẽ làm điểm giữa các lần chạy không còn so được với nhau.
"""

import hashlib
import json
import os
from pathlib import Path
from urllib import request

from schemas import AgentScoringCaseDto

DATASET_KEY = "bird-mini-dev-pg-2026-10"
_BASE_URL = "https://huggingface.co/datasets/birdsql/bird_mini_dev/resolve/main"
_CASES_FILE = "data/mini_dev_postgresql.jsonl"
_CASES_SHA256 = "ff8b561724d8e643bc906434e9e612cc43a782a385764f1c288ffe82c73cbc2c"
_PROMPTS_FILE = "baseline_inference/mini_dev_postgresql.jsonl"


def data_dir() -> Path:
    """Thư mục chứa bộ đề, đổi được bằng SCORING_DATA_DIR."""
    root = Path(__file__).resolve().parents[3]
    return Path(os.getenv("SCORING_DATA_DIR", "").strip() or root / "storage" / "scoring")


def load_cases() -> list[AgentScoringCaseDto]:
    """
    Đọc 500 testcase, tải về ở lần dùng đầu.

    Raises:
        ValueError: file không khớp SHA-256, hoặc prompt không khớp testcase
        OSError: không tải được
    """
    files = {}
    for name in (_CASES_FILE, _PROMPTS_FILE):
        path = data_dir() / name
        if not path.exists():
            with request.urlopen(f"{_BASE_URL}/{name}", timeout=60) as response:
                raw = response.read()
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)
        files[name] = path.read_bytes()
    if hashlib.sha256(files[_CASES_FILE]).hexdigest() != _CASES_SHA256:
        raise ValueError(
            f"{data_dir() / _CASES_FILE} does not match the pinned BIRD release"
        )

    cases, prompts = (
        [json.loads(line) for line in files[name].decode("utf-8").splitlines() if line]
        for name in (_CASES_FILE, _PROMPTS_FILE)
    )
    by_id = {p["question_id"]: p for p in prompts}
    result = []
    for case in cases:
        prompt = by_id.get(case["question_id"])
        # File prompt không có hash trong manifest: so đáp án để chắc là cùng một bản.
        if prompt is None or prompt["SQL"] != case["SQL"]:
            raise ValueError(f"Prompt of question {case['question_id']} is out of date")
        result.append(
            AgentScoringCaseDto(
                question_id=case["question_id"],
                db_id=case["db_id"],
                difficulty=case["difficulty"],
                question=case["question"],
                evidence=case["evidence"],
                gold_sql=case["SQL"],
                prompt=prompt["prompt"],
            )
        )
    return result
