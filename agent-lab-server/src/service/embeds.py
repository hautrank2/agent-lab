"""Embed widget: nhúng một agent vào website khác bằng một thẻ script.

Chủ agent tạo khoá công khai `pk_…` (collection `embeds`), khai báo website được nhúng,
giới hạn số câu hỏi mỗi phút và lời chào. Khách trên website gọi các route public
(`/api/public/embeds/{key}/…`) không cần đăng nhập; mỗi request public được kiểm tra:

1. khoá tồn tại và đang bật;
2. header `Origin` nằm trong `allowed_origins` (rỗng = chặn mọi nơi);
3. giới hạn request theo IP và theo khoá (`service/rate_limit.py`, trong RAM);
4. hội thoại phải khớp cả `embed_id` lẫn `visitor_id` của khách.

Hội thoại của khách lưu như hội thoại thường với `owner_id` là chủ agent
(`source: "embed"`), nên hiện luôn ở trang Q&A của chủ. Lượt trả lời dùng chung lõi
`rag/chat.message_events`; với hội thoại embed, lõi bỏ data source và Drive của agent để
khách vô danh không prompt-inject được vào database hay Drive. Khách không chọn được
provider / model, và không nhận prompt, nguồn hay metadata.
"""

import logging
import os
import re
import secrets
from collections.abc import Iterator

from bson import ObjectId

from schemas import (
    AgentEmbedConfigModel,
    AgentEmbedConversationModel,
    AgentEmbedCreateModel,
    AgentEmbedMessageCreateModel,
    AgentEmbedMessageModel,
    AgentEmbedModel,
    AgentEmbedUpdateModel,
)
from schemas.embed import ORIGIN_PATTERN
from service import auth as agent_auth
from service import db as agent_db
from service import profiles as agent_profiles
from service import rate_limit as agent_rate_limit
from service.rag import chat as agent_chat

logger = logging.getLogger(__name__)

KEY_PREFIX = "pk_"
# Tổng số câu hỏi mỗi phút cho một khoá (mọi IP cộng lại) — chặn bị dùng làm proxy LLM miễn phí.
KEY_RATE_PER_MIN = int(os.getenv("AGENT_EMBED_KEY_RATE_PER_MIN", "60"))
# Đọc cấu hình / lịch sử: nhẹ hơn nên cho nhiều hơn, vẫn chặn quét liên tục.
READ_RATE_PER_MIN = 60
# Hội thoại của khách dài quá thì bắt đầu hội thoại mới (giữ prompt và chi phí trong giới hạn).
MAX_CONVERSATION_MESSAGES = 60
PUBLIC_ERROR = "The assistant could not answer right now. Please try again later."


# ======================= Quản lý khoá (chủ agent) =======================


def _clean_origins(origins: list[str]) -> list[str]:
    """Chuẩn hoá origin (thường, bỏ `/` cuối, bỏ trùng) và kiểm tra định dạng."""
    cleaned: list[str] = []
    for origin in origins:
        value = origin.strip().rstrip("/").lower()
        if not value:
            continue
        if not re.match(ORIGIN_PATTERN, value):
            raise ValueError(
                f"Invalid website origin: {origin} — use https://example.com (no path)"
            )
        if value not in cleaned:
            cleaned.append(value)
    return cleaned


def _model(embed: dict) -> AgentEmbedModel:
    n = agent_db.get_db().conversations.count_documents({"embed_id": embed["_id"]})
    return AgentEmbedModel(
        id=str(embed["_id"]),
        agent_id=str(embed["agent_id"]),
        key=embed["key"],
        name=embed["name"],
        allowed_origins=embed.get("allowed_origins", []),
        enabled=embed.get("enabled", True),
        rate_limit_per_min=embed["rate_limit_per_min"],
        title=embed.get("title", ""),
        greeting=embed.get("greeting", ""),
        n_conversations=n,
        created_at=embed["created_at"],
        updated_at=embed["updated_at"],
    )


def _owned_agent(agent_id: str) -> dict:
    agent = agent_profiles.get_agent_record(agent_id)
    agent_auth.require_owner(agent, "agent")
    return agent


def _owned_embed(embed_id: str) -> dict:
    embed = agent_db.find_or_404(
        agent_db.get_db().embeds, agent_db.oid(embed_id, "Embed"), "Embed"
    )
    agent_auth.require_owner(embed, "embed")
    return embed


def list_embeds(agent_id: str) -> list[AgentEmbedModel]:
    """Các khoá embed của một agent (chỉ chủ agent)."""
    agent = _owned_agent(agent_id)
    embeds = agent_db.get_db().embeds.find({"agent_id": agent["_id"]}).sort("created_at", 1)
    return [_model(e) for e in embeds]


def create_embed(agent_id: str, body: AgentEmbedCreateModel) -> AgentEmbedModel:
    """Tạo khoá công khai mới cho agent."""
    agent = _owned_agent(agent_id)
    now = agent_db.now()
    record = {
        "agent_id": agent["_id"],
        "owner_id": agent["owner_id"],
        "key": KEY_PREFIX + secrets.token_urlsafe(18),
        "name": body.name.strip(),
        "allowed_origins": _clean_origins(body.allowed_origins),
        "enabled": body.enabled,
        "rate_limit_per_min": body.rate_limit_per_min,
        "title": body.title.strip(),
        "greeting": body.greeting.strip(),
        "created_at": now,
        "updated_at": now,
    }
    record["_id"] = agent_db.get_db().embeds.insert_one(record).inserted_id
    return _model(record)


def update_embed(embed_id: str, body: AgentEmbedUpdateModel) -> AgentEmbedModel:
    """Đổi website, bật / tắt, giới hạn, tiêu đề hoặc lời chào."""
    embed = _owned_embed(embed_id)
    changes = body.model_dump(exclude_none=True)
    if "allowed_origins" in changes:
        changes["allowed_origins"] = _clean_origins(changes["allowed_origins"])
    for field in ("name", "title", "greeting"):
        if field in changes:
            changes[field] = changes[field].strip()
    db = agent_db.get_db()
    db.embeds.update_one(
        {"_id": embed["_id"]}, {"$set": {**changes, "updated_at": agent_db.now()}}
    )
    return _model(db.embeds.find_one({"_id": embed["_id"]}))


def delete_embed(embed_id: str) -> None:
    """Xoá khoá; widget dùng khoá này ngừng hoạt động. Hội thoại cũ của khách vẫn giữ."""
    embed = _owned_embed(embed_id)
    agent_db.get_db().embeds.delete_one({"_id": embed["_id"]})


# ======================= Route public (khách) =======================


def _open(key: str, origin: str, ip: str, read: bool) -> dict:
    """
    Kiểm tra khoá, website gọi và giới hạn request; trả bản ghi embed.

    Raises:
        NotFoundError: khoá không tồn tại / đã tắt
        PermissionError: website không nằm trong danh sách cho phép
        RateLimitError: vượt giới hạn
    """
    embed = agent_db.get_db().embeds.find_one({"key": key})
    if embed is None or not embed.get("enabled", True):
        raise agent_db.NotFoundError("Chat widget not found or disabled")
    if origin.rstrip("/").lower() not in embed.get("allowed_origins", []):
        raise PermissionError("This website is not allowed to use this chat widget")
    if read:
        agent_rate_limit.hit(f"embed-read:{ip}", READ_RATE_PER_MIN)
    else:
        agent_rate_limit.hit(f"embed:{embed['_id']}:{ip}", embed["rate_limit_per_min"])
        agent_rate_limit.hit(f"embed:{embed['_id']}", KEY_RATE_PER_MIN)
    return embed


def public_config(key: str, origin: str, ip: str) -> AgentEmbedConfigModel:
    """Tên, màu, lời chào và câu hỏi gợi ý cho widget."""
    embed = _open(key, origin, ip, read=True)
    agent = agent_db.find_or_404(agent_db.get_db().agents, embed["agent_id"], "Agent")
    return AgentEmbedConfigModel(
        title=embed.get("title") or agent["name"],
        greeting=embed.get("greeting", ""),
        color=agent.get("color", "sky"),
        icon=agent.get("icon", ""),
        description=agent.get("description", ""),
        suggestions=agent.get("suggestions", []),
    )


def public_conversation(
    key: str, origin: str, ip: str, conversation_id: str, visitor_id: str
) -> AgentEmbedConversationModel:
    """Lịch sử một hội thoại của khách (để widget hiện lại khi tải trang)."""
    embed = _open(key, origin, ip, read=True)
    db = agent_db.get_db()
    conv = db.conversations.find_one({
        "_id": agent_db.oid(conversation_id, "Conversation"),
        "embed_id": embed["_id"],
        "visitor_id": visitor_id,
    })
    if conv is None:
        raise agent_db.NotFoundError("Conversation not found")
    messages = db.messages.find({"conversation_id": conv["_id"]}).sort("created_at", 1)
    return AgentEmbedConversationModel(
        id=str(conv["_id"]),
        messages=[
            AgentEmbedMessageModel(
                id=str(m["_id"]),
                role=m["role"],
                content=m["content"],
                status=m.get("status", "done"),
                created_at=m["created_at"],
            )
            for m in messages
        ],
    )


def public_message(
    key: str, origin: str, ip: str, body: AgentEmbedMessageCreateModel
) -> Iterator[str]:
    """
    Lưu câu hỏi của khách, stream câu trả lời (SSE) và lưu lại.

    Stream: `conversation` {conversation_id} → `delta` {text}… → `done` {message_id};
    LLM lỗi thì `error` {detail} (thông báo chung) trước `done`.

    Raises:
        NotFoundError / PermissionError / RateLimitError: như `_open`, hoặc hội thoại không khớp
        ValueError: hội thoại quá dài, agent chưa cấu hình được LLM
    """
    embed = _open(key, origin, ip, read=False)
    db = agent_db.get_db()
    agent = agent_db.find_or_404(db.agents, embed["agent_id"], "Agent", {"owner_id": 1})
    if not agent.get("owner_id"):
        raise ValueError("This agent has no owner")

    created: ObjectId | None = None
    if body.conversation_id:
        conv = db.conversations.find_one({
            "_id": agent_db.oid(body.conversation_id, "Conversation"),
            "embed_id": embed["_id"],
            "visitor_id": body.visitor_id,
        })
        if conv is None:
            raise agent_db.NotFoundError("Conversation not found")
        if conv.get("n_messages", 0) >= MAX_CONVERSATION_MESSAGES:
            raise ValueError("This conversation is too long — please start a new one")
    else:
        # `create_conversation` của studio đòi người gọi là chủ agent → tự tạo ở đây.
        now = agent_db.now()
        conv = {
            "agent_id": embed["agent_id"],
            "owner_id": agent["owner_id"],
            "embed_id": embed["_id"],
            "visitor_id": body.visitor_id,
            "source": "embed",
            "title": "",
            "n_messages": 0,
            "created_at": now,
            "updated_at": now,
        }
        created = conv["_id"] = db.conversations.insert_one(conv).inserted_id

    # Lõi chat tìm hội thoại theo user hiện tại; hội thoại của khách thuộc chủ agent.
    agent_auth.bind_user(str(agent["owner_id"]))
    try:
        source = agent_chat.message_events(str(conv["_id"]), body.content)
    except Exception as exc:
        if created is not None:
            db.conversations.delete_one({"_id": created})
        if isinstance(exc, ValueError):
            # Lỗi cấu hình (thiếu API key…) không nên lộ cho khách.
            logger.warning("Embed %s cannot answer: %s", embed["_id"], exc)
            raise ValueError(PUBLIC_ERROR) from exc
        raise
    conversation_id = str(conv["_id"])

    def events() -> Iterator[str]:
        try:
            yield agent_chat.sse("conversation", {"conversation_id": conversation_id})
            for event, data in source:
                if event == "delta":
                    yield agent_chat.sse("delta", {"text": data["text"]})
                elif event == "error":
                    # Chi tiết lỗi LLM (key, model…) chỉ ghi log và lưu ở console của chủ.
                    logger.warning("Embed %s answer failed: %s", embed["_id"], data["detail"])
                    yield agent_chat.sse("error", {"detail": PUBLIC_ERROR})
                elif event == "done":
                    yield agent_chat.sse("done", {"message_id": data["message"]["id"]})
        finally:
            source.close()

    return events()
