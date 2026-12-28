"""Label của agent (collection `agent_labels`), mỗi user một bộ riêng.

`label_id` đọc được ("Used to score" → `used_to_score`), sinh lúc tạo rồi giữ nguyên, nên đổi
title không phải sửa agent. Agent lưu `label_ids: [str]`; label của agent là label của chủ agent.
"""

import re
import unicodedata

from bson import ObjectId
from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError

from schemas import AgentLabelInputModel, AgentLabelModel, AgentLabelRefModel
from service import auth as agent_auth
from service import db as agent_db


def to_label_id(title: str) -> str:
    """
    "Used to score" → `used_to_score`; bỏ dấu tiếng Việt.

    Raises:
        ValueError: title không có chữ hoặc số nào
    """
    plain = unicodedata.normalize("NFKD", title.casefold().replace("đ", "d"))
    plain = "".join(c for c in plain if not unicodedata.combining(c))
    label_id = re.sub(r"[\W_]+", "_", plain).strip("_")
    if not label_id:
        raise ValueError("A label needs at least one letter or number")
    return label_id


def _own_label(label_id: str) -> dict:
    label = agent_db.get_db().agent_labels.find_one(
        {"owner_id": agent_auth.current_user_id(), "label_id": label_id}
    )
    if label is None:
        raise agent_db.NotFoundError("Label not found")
    return label


def _model(label: dict) -> AgentLabelModel:
    n_agents = agent_db.get_db().agents.count_documents(
        {"owner_id": label["owner_id"], "label_ids": label["label_id"]}
    )
    return AgentLabelModel(
        id=label["label_id"],
        title=label["title"],
        n_agents=n_agents,
        created_at=label["created_at"],
    )


def list_labels() -> list[AgentLabelModel]:
    """Label của user hiện tại, theo title."""
    query = {"owner_id": agent_auth.current_user_id()}
    labels = agent_db.get_db().agent_labels.find(query).sort("label_id", ASCENDING)
    return [_model(label) for label in labels]


def create_label(body: AgentLabelInputModel) -> AgentLabelModel:
    """
    Tạo label, id sinh từ title.

    Raises:
        ValueError: title trống, hoặc đã có label cùng id
    """
    title = body.title.strip()
    record = {
        "owner_id": agent_auth.current_user_id(),
        "label_id": to_label_id(title),
        "title": title,
        "created_at": agent_db.now(),
    }
    try:
        agent_db.get_db().agent_labels.insert_one(record)
    except DuplicateKeyError as e:
        raise ValueError(f"Label {record['label_id']} already exists") from e
    return _model(record)


def rename_label(label_id: str, body: AgentLabelInputModel) -> AgentLabelModel:
    """Đổi title; id giữ nguyên nên agent đang gắn không đổi."""
    label = _own_label(label_id)
    title = body.title.strip()
    to_label_id(title)  # cùng luật với lúc tạo
    agent_db.get_db().agent_labels.update_one({"_id": label["_id"]}, {"$set": {"title": title}})
    return _model({**label, "title": title})


def delete_label(label_id: str) -> None:
    """Xoá label và gỡ khỏi mọi agent của user; agent giữ nguyên."""
    label = _own_label(label_id)
    db = agent_db.get_db()
    db.agents.update_many(
        {"owner_id": label["owner_id"], "label_ids": label_id}, {"$pull": {"label_ids": label_id}}
    )
    db.agent_labels.delete_one({"_id": label["_id"]})


def check_ids(label_ids: list[str]) -> list[str]:
    """
    Bỏ trùng và kiểm tra mọi label đều của user hiện tại.

    Raises:
        ValueError: có label không tồn tại
    """
    unique = list(dict.fromkeys(label_ids))
    query = {"owner_id": agent_auth.current_user_id(), "label_id": {"$in": unique}}
    found = set(agent_db.get_db().agent_labels.distinct("label_id", query))
    missing = [i for i in unique if i not in found]
    if missing:
        raise ValueError(f"Label not found: {', '.join(missing)}")
    return unique


def refs_by_owner(agents: list[dict]) -> dict[tuple[ObjectId, str], AgentLabelRefModel]:
    """Label theo (chủ, id) cho một danh sách agent, trong một truy vấn."""
    owners = list({a["owner_id"] for a in agents if a.get("label_ids")})
    if not owners:
        return {}
    return {
        (label["owner_id"], label["label_id"]): AgentLabelRefModel(
            id=label["label_id"], title=label["title"]
        )
        for label in agent_db.get_db().agent_labels.find({"owner_id": {"$in": owners}})
    }
