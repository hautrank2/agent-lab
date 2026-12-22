"""Endpoint public — không cần token: guest playground, embed widget và webhook sync kho.

Router này include ở api/__init__.py **không** kèm `require_session`. Mỗi endpoint tự
kiểm tra quyền: guest playground không đọc database (xem service/guest.py), khoá embed + header Origin + giới hạn request (xem service/embeds.py),
hoặc secret webhook (xem service/url_documents.py). Prefix /api → /api/public/...
"""

from pathlib import Path

from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse, StreamingResponse

from api import common
from schemas import (
    AgentEmbedConfigModel,
    AgentEmbedConversationModel,
    AgentEmbedMessageCreateModel,
    AgentGuestAskRequestModel,
    AgentGuestChunkRequestModel,
    AgentGuestChunksModel,
    AgentGuestPlaygroundModel,
    AgentSyncHookResultModel,
    AgentTrialMessageModel,
)
from schemas.embed import VISITOR_PATTERN
from service import embeds as agent_embeds
from service import guest as agent_guest
from service import rate_limit as agent_rate_limit
from service import url_documents as agent_url_documents

WIDGET_FILE = Path(__file__).resolve().parents[1] / "static" / "widget.js"

router = APIRouter(prefix="/public", tags=["public"], responses=common.ERROR_RESPONSES)


def _caller(request: Request) -> tuple[str, str]:
    """(Origin, IP khách) của request — dùng ở mọi endpoint public."""
    ip = agent_rate_limit.client_ip(
        request.client.host if request.client else "",
        request.headers.get("x-forwarded-for", ""),
    )
    return request.headers.get("origin", ""), ip


# ======================= Guest playground =======================


@router.get("/playground", response_model=AgentGuestPlaygroundModel)
def guest_playground_endpoint(request: Request) -> AgentGuestPlaygroundModel:
    """Tài liệu mẫu và giới hạn của các trang khách (`/trial`, `/explore/challenge`)."""
    _, ip = _caller(request)
    return common.run(agent_guest.playground, ip)


@router.post("/playground/chunks", response_model=AgentGuestChunksModel)
def guest_chunks_endpoint(
    body: AgentGuestChunkRequestModel, request: Request
) -> AgentGuestChunksModel:
    """Chia chunk thử một đoạn văn bản (tối đa 4000 ký tự), không lưu."""
    _, ip = _caller(request)
    return common.run(agent_guest.chunks, ip, body)


@router.post(
    "/playground/ask",
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "SSE: retrieval → delta… → done (on LLM failure: error)",
        }
    },
)
def guest_ask_endpoint(
    body: AgentGuestAskRequestModel, request: Request
) -> StreamingResponse:
    """Xếp hạng các chunk theo câu hỏi rồi stream câu trả lời có trích nguồn; không lưu."""
    _, ip = _caller(request)
    return StreamingResponse(
        common.managed_stream(common.run(agent_guest.ask, ip, body)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post(
    "/trial/messages",
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "SSE: sources → delta… → done (on LLM failure: error)",
        }
    },
)
def trial_message_endpoint(
    body: AgentTrialMessageModel, request: Request
) -> StreamingResponse:
    """Chat thử `/trial`: lịch sử do client gửi kèm, server không lưu hội thoại."""
    _, ip = _caller(request)
    return StreamingResponse(
        common.managed_stream(common.run(agent_guest.chat, ip, body)),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# ======================= Embed widget =======================


@router.get("/widget.js", response_class=FileResponse)
def widget_script_endpoint() -> FileResponse:
    """Script widget chat: `<script src=".../api/public/widget.js" data-key="pk_…">`."""
    return FileResponse(
        WIDGET_FILE,
        media_type="text/javascript; charset=utf-8",
        headers={"Cache-Control": "public, max-age=300"},
    )


@router.get("/embeds/{key}/config", response_model=AgentEmbedConfigModel)
def embed_config_endpoint(key: str, request: Request) -> AgentEmbedConfigModel:
    """Tiêu đề, màu, lời chào và câu hỏi gợi ý của widget."""
    origin, ip = _caller(request)
    return common.run(agent_embeds.public_config, key, origin, ip)


@router.post(
    "/embeds/{key}/messages",
    responses={
        200: {
            "content": {"text/event-stream": {}},
            "description": "SSE: conversation → delta… → done (on LLM failure: error, then done)",
        }
    },
)
def embed_message_endpoint(
    key: str, body: AgentEmbedMessageCreateModel, request: Request
) -> StreamingResponse:
    """
    Khách gửi câu hỏi (tối đa 1000 ký tự) và nhận câu trả lời stream. Bỏ trống
    `conversation_id` để bắt đầu hội thoại mới; id mới nằm trong event `conversation`.
    """
    origin, ip = _caller(request)
    return StreamingResponse(
        common.managed_stream(
            common.run(agent_embeds.public_message, key, origin, ip, body)
        ),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.get(
    "/embeds/{key}/conversations/{conversation_id}",
    response_model=AgentEmbedConversationModel,
)
def embed_conversation_endpoint(
    key: str,
    conversation_id: str,
    request: Request,
    visitor_id: str = Query(..., pattern=VISITOR_PATTERN),
) -> AgentEmbedConversationModel:
    """Lịch sử hội thoại của khách (chỉ nội dung tin nhắn)."""
    origin, ip = _caller(request)
    return common.run(
        agent_embeds.public_conversation, key, origin, ip, conversation_id, visitor_id
    )


# ======================= Webhook sync =======================


@router.post("/kb-sync/{secret}", response_model=AgentSyncHookResultModel)
def kb_sync_hook_endpoint(secret: str, request: Request) -> AgentSyncHookResultModel:
    """
    Sync mọi tài liệu URL của kho sở hữu secret này — gọi sau mỗi lần deploy website nguồn.
    Tài liệu đổi nội dung được xử lý lại; lỗi từng tài liệu nằm trong `items`.
    """
    _, ip = _caller(request)
    return common.run(agent_url_documents.run_sync_hook, secret, ip)
