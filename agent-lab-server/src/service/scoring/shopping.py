"""Bộ đề mua sắm ShoppingBench: đọc testcase, catalog để agent tìm hàng, và chấm một câu.

Testcase nằm ở collection `shopping_cases`, sản phẩm ở PostgreSQL, đều do
scripts/import_shopping_bench.py nạp. Luật chấm theo `rewards/orm.py` và `run_evaluate.py` của
ShoppingBench (commit 204dfba7):

- Lấy lần gọi `recommend_products` cuối; món thứ i của agent ứng với món thứ i khách hỏi, phần
  thừa bị bỏ qua.
- Một món đạt khi đúng sản phẩm đáp án, hoặc thoả MỌI yêu cầu: tên cùng loại hàng, giá, dịch vụ,
  phân loại và thuộc tính. Vì vậy sản phẩm khác đáp án vẫn có thể đạt.
- Câu "shop" còn cần mọi món cùng một shop; câu "voucher" còn cần giá cuối trong ngân sách.

Khác bản gốc một điểm: tên được so bằng embedding Gemini thay cho Qwen3-Embedding-0.6B, để server
không phải tải model. Ngưỡng chọn theo số đo ở docs/shop-assist/scoring.md.
"""

import os
from typing import NamedTuple

from bson import ObjectId

from schemas import (
    AgentDataSourceTypeEnum,
    AgentEmbeddingModelEnum,
    AgentScoringCaseDto,
    AgentScoringCheckModel,
    AgentScoringFailReasonEnum as FailReason,
    AgentScoringTableModel,
    AgentShoppingGradeDto,
)
from service import connectors as agent_connectors
from service import db as agent_db
from service.connectors import sql as connector_sql
from service.ingestion import embedding as agent_embedding
from service.rag import shopping_tools as agent_shopping

DATASET_KEY = "shopping-bench-204dfba7"
N_CASES = 750
SYSTEM_PROMPT = "You are a helpful shopping assistant."  # khi đo riêng model, không qua agent
TITLE_SIMILARITY = 0.75
TIMEOUT_S = 15

_PRODUCT_COLUMNS = (
    "product_id", "shop_id", "title", "price", "services", "sku_options", "attributes"
)  # fmt: skip
_SHOWN_COLUMNS = ["product_id", "shop_id", "title", "price", "services"]


class _Requirement(NamedTuple):
    """Một điều kiện ngoài tên của một món."""

    key: tuple  # để chấm: ("price", mode, low, high) | ("service", tên) | ("option", k, v)
    text: str  # để hiện


def load_cases() -> list[AgentScoringCaseDto]:
    """
    Đọc 750 testcase đã import. `db_id` là loại câu hỏi, `difficulty` là số món.

    Raises:
        ValueError: chưa chạy script import, hoặc import chưa đủ
    """
    records = list(agent_db.get_db().shopping_cases.find().sort("_id", 1))
    if len(records) != N_CASES:
        raise ValueError(
            f"Found {len(records)} of {N_CASES} ShoppingBench test cases — run "
            "`python scripts/import_shopping_bench.py` in agent-lab-server"
        )
    return [
        AgentScoringCaseDto(
            question_id=number,
            db_id=record["kind"],
            difficulty=f"{len(record['answers'])} item{'s' if len(record['answers']) > 1 else ''}",
            question=record["question"],
            evidence="",
            gold_sql="",
            prompt="",
            answers=record["answers"],
            voucher=record["voucher"],
        )
        for number, record in enumerate(records, start=1)
    ]


def data_source() -> dict:
    """
    Data source tạm trong RAM trỏ tới catalog, cùng dạng với bản ghi agent vẫn dùng.

    Raises:
        ValueError: thiếu cấu hình, không kết nối được, hoặc chưa import catalog
    """
    uri = os.getenv("SHOP_PG_READER_URI", "").strip()
    if not uri:
        raise ValueError(
            "SHOP_PG_READER_URI is not set — run scripts/import_shopping_bench.py, then restart "
            "the server"
        )
    if not os.getenv("GEMINI_API_KEY", "").strip():
        raise ValueError("GEMINI_API_KEY is not set — it is needed to compare product titles")
    type_ = AgentDataSourceTypeEnum.postgres
    tables = [{"name": agent_shopping.TABLE, "description": "", "hidden_fields": []}]
    schemas = agent_connectors.inspect(type_, uri, "", tables)
    source = {
        "_id": ObjectId(),
        "name": "ShoppingBench catalog",
        "description": "",
        "type": type_.value,
        "uri": uri,
        "database": "",
        "all_tables": False,
        "tables": tables,
        "table_schemas": [s.model_dump() for s in schemas],
        "row_limit": 50,
        "timeout_s": TIMEOUT_S,
    }
    if not agent_shopping.is_shop(source):
        raise ValueError("The ShoppingBench catalog is missing — run scripts/import_shopping_bench.py")
    return source


def requirements_table(answers: list[dict]) -> AgentScoringTableModel:
    """Đáp án của một câu cho người xem: mỗi món một dòng, kèm các điều kiện phải thoả."""
    rows = []
    for number, answer in enumerate(answers, start=1):
        needs = [need.text for need in _requirements(answer)]
        rows.append(
            [number, answer["product_id"], " / ".join(answer["title"]), "; ".join(needs) or "—"]
        )
    return AgentScoringTableModel(
        columns=["item", "product_id", "title", "other requirements"],
        rows=rows,
        n_rows=len(rows),
    )


def _requirements(answer: dict) -> list[_Requirement]:
    result = []
    for price_range in answer.get("price") or []:
        for mode, (low, high) in price_range.items():
            # Đầu không dùng tới là None: {"less than": [None, 100]}.
            if mode == "less than":
                text = f"price at most {high:g}"
            elif mode == "greater than":
                text = f"price at least {low:g}"
            else:
                text = f"price {low:g} to {high:g}"
            result.append(_Requirement(("price", mode, low, high), text))
    for service in answer.get("service") or []:
        result.append(_Requirement(("service", service), f"service: {service}"))
    options = [pair for option in answer.get("sku_options") or [] for pair in option.items()]
    options += [
        (k, v) for attribute in answer.get("attributes") or [] for k, vs in attribute.items() for v in vs
    ]
    return result + [_Requirement(("option", k, v), f"{k}: {v}") for k, v in options]


def grade(source: dict, case: dict, tool_calls: list[dict]) -> AgentShoppingGradeDto:
    """
    Chấm một câu từ các lời gọi tool của agent.

    Raises:
        ValueError: mất kết nối catalog hoặc embedding lỗi — lỗi hạ tầng, không tính là model sai
    """
    answers, voucher = case["answers"], case["voucher"]
    recommended = [c for c in tool_calls if c["tool"] == "recommend_products" and c["ok"]]
    ids = [row["product_id"] for row in recommended[-1]["rows"]] if recommended else []
    gold_ids = [int(answer["product_id"]) for answer in answers]

    # 1. Đọc sản phẩm từ catalog, không tin số liệu trong lời gọi tool
    with connector_sql.session(source) as fetch:
        result = fetch(
            f"SELECT {', '.join(_PRODUCT_COLUMNS)} FROM {agent_shopping.TABLE} "
            "WHERE product_id = ANY(%s)",
            (list({*ids, *gold_ids}),),
        )
    found = {row[0]: dict(zip(_PRODUCT_COLUMNS, row)) for row in result.rows}
    pred = [found[i] for i in ids if i in found]
    gold = [found[i] for i in gold_ids if i in found]

    # 2. So tên một lần cho cả câu: chỉ những món không trùng đáp án mới cần embedding
    pairs = [
        (number, title)
        for number, (product, answer) in enumerate(zip(pred, answers))
        if product["product_id"] != int(answer["product_id"])
        for title in answer["title"]
    ]
    similarities: dict[tuple[int, str], float] = {}
    if pairs:
        texts = [text for number, title in pairs for text in (pred[number]["title"], title)]
        try:
            vectors = agent_embedding.embed_passages(texts, AgentEmbeddingModelEnum.gemini)
        except RuntimeError as e:
            raise ValueError(f"Cannot compare product titles: {e}") from e
        for index, pair in enumerate(pairs):
            similarities[pair] = float(vectors[2 * index] @ vectors[2 * index + 1])

    # 3. Chấm từng món
    checks: list[AgentScoringCheckModel] = []
    item_scores = []
    for number, answer in enumerate(answers):
        item = number + 1
        if number >= len(pred):
            checks.append(AgentScoringCheckModel(
                item=item, requirement="product", actual="not recommended", ok=False
            ))
            item_scores.append(0.0)
            continue
        product = pred[number]
        if product["product_id"] == int(answer["product_id"]):
            checks.append(AgentScoringCheckModel(
                item=item, requirement="product", actual="same product as the answer", ok=True
            ))
            item_scores.append(1.0)
            continue
        results = []
        for title in answer["title"]:
            similarity = similarities[number, title]
            results.append((
                f"similar to “{title}”",
                f"{product['title']} (similarity {similarity:.2f})",
                similarity >= TITLE_SIMILARITY,
            ))
        # Phân loại phải thoả trong CÙNG một sku; thuộc tính là của cả sản phẩm.
        attributes = {(k, v) for k, vs in (product["attributes"] or {}).items() for v in vs}
        skus = [set(sku.items()) for sku in (product["sku_options"] or {}).values()]
        needs = _requirements(answer)
        options = [need.key[1:] for need in needs if need.key[0] == "option"]
        best = max(
            ({pair for pair in options if pair in sku | attributes} for sku in [set(), *skus]),
            key=lambda matched: sum(pair in matched for pair in options),
        )
        for key, text in needs:
            if key[0] == "price":
                _, mode, low, high = key
                price = product["price"]
                ok = (mode == "less than" or price >= low) and (
                    mode == "greater than" or price <= high
                )
                actual = f"{price:g}"
            elif key[0] == "service":
                ok, actual = key[1] in product["services"], ", ".join(product["services"]) or "none"
            else:
                ok = key[1:] in best
                actual = "matches" if ok else "no variant has all requested options"
            results.append((text, actual, ok))
        checks += [
            AgentScoringCheckModel(item=item, requirement=text, actual=actual, ok=ok)
            for text, actual, ok in results
        ]
        item_scores.append(sum(ok for *_, ok in results) / len(results))

    # 4. Điều kiện của cả câu
    chosen = pred[: len(answers)]
    complete = len(chosen) == len(answers)
    reason = None
    if not pred:
        reason = FailReason.no_products
    elif min(item_scores) < 1:
        reason = FailReason.wrong_product
    if case["db_id"] == "shop":
        shops = {p["shop_id"] for p in chosen}
        ok = complete and len(shops) == 1
        checks.append(AgentScoringCheckModel(
            requirement="all items from one shop", actual=f"{len(shops)} shop(s)", ok=ok
        ))
        if not ok:
            reason = reason or FailReason.different_shops
    if voucher:
        args = {
            "budget": voucher["budget"],
            "voucher_scope": voucher["voucher_type"],
            "threshold": voucher["threshold"],
            "discount_type": voucher["discount_type"],
            "discount_value": (
                voucher["face_value"]
                if voucher["discount_type"] == "fixed"
                else voucher["discount"] * 100
            ),
            "discount_cap": voucher["cap"],
        }
        price = agent_shopping.voucher_price(chosen, args) if complete else None
        # Đủ tiền mà không cần voucher cũng đạt, như bản gốc; voucher không bao giờ làm giá tăng.
        ok = price is not None and price["within_budget"]
        checks.append(AgentScoringCheckModel(
            requirement=f"final price at most {voucher['budget']:g}",
            actual=f"{price['final_price']:g}" if price else "items missing",
            ok=ok,
        ))
        if not ok:
            reason = reason or FailReason.over_budget

    def table(products: list[dict]) -> AgentScoringTableModel:
        rows = [agent_connectors.to_json([p[c] for c in _SHOWN_COLUMNS], set()) for p in products]
        return AgentScoringTableModel(columns=_SHOWN_COLUMNS, rows=rows, n_rows=len(rows))

    return AgentShoppingGradeDto(
        passed=reason is None,
        rule_score=sum(item_scores) / len(item_scores),
        fail_reason=reason,
        checks=checks,
        pred=table(pred),
        gold=table(gold),
    )
