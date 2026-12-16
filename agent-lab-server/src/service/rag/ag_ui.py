"""AG-UI transport adapter dùng chung lõi RAG và persistence với API SSE cũ."""

import json
import logging
import uuid
from collections.abc import Generator
from itertools import chain

from ag_ui import core
from ag_ui.encoder import EventEncoder

from schemas import AgentMessageCreateModel
from service.rag import chat as agent_chat

logger = logging.getLogger(__name__)


def run(conversation_id: str, body: core.RunAgentInput) -> Generator[str, None, None]:
    """Validate một lượt hỏi và trả stream AG-UI; lịch sử do server quản lý."""
    if body.thread_id != conversation_id:
        raise ValueError("threadId must match the conversation ID in the URL")
    if not body.run_id.strip():
        raise ValueError("runId must not be empty")
    if body.protocol_version not in (None, core.PROTOCOL_VERSION):
        raise ValueError(f"Supported AG-UI protocolVersion: {core.PROTOCOL_VERSION}")
    if body.tools or body.resume or body.context or body.state not in (None, {}):
        raise ValueError("Frontend tools, resume, context and shared state are not supported")
    if not body.messages or body.messages[-1].role != "user":
        raise ValueError("The last message must be a user message")
    content = body.messages[-1].content
    if not isinstance(content, str) or not content.strip():
        raise ValueError("The user message must contain non-empty text")
    props = body.forwarded_props or {}
    if not isinstance(props, dict) or set(props) - {"provider", "model"}:
        raise ValueError("forwardedProps only supports provider and model")
    message = AgentMessageCreateModel.model_validate({"content": content, **props})
    # Chuẩn bị trước khi trả StreamingResponse: lỗi cấu hình vẫn là HTTP JSON.
    source = agent_chat.message_events(
        conversation_id, message.content, message.provider, message.model
    )
    encoder = EventEncoder(accept="text/event-stream")

    def events() -> Generator[str, None, None]:
        text_id: str | None = None
        call_id: str | None = None
        failure: str | None = None
        try:
            first = next(source)
            yield encoder.encode(core.RunStartedEvent(
                thread_id=conversation_id, run_id=body.run_id,
                protocol_version=core.PROTOCOL_VERSION,
            ))
            for event, data in chain([first], source):
                if event in ("message", "context"):
                    yield encoder.encode(core.CustomEvent(name=f"nimbus.{event}", value=data))
                elif event == "delta" and data["text"]:
                    if text_id is None:
                        text_id = uuid.uuid4().hex
                        yield encoder.encode(core.TextMessageStartEvent(
                            message_id=text_id, role="assistant",
                        ))
                    yield encoder.encode(core.TextMessageContentEvent(
                        message_id=text_id, delta=data["text"],
                    ))
                elif event == "tool_start":
                    if text_id is not None:
                        yield encoder.encode(core.TextMessageEndEvent(message_id=text_id))
                        text_id = None
                    call_id = uuid.uuid4().hex
                    yield encoder.encode(core.ToolCallStartEvent(
                        tool_call_id=call_id, tool_call_name=data["tool"],
                    ))
                    yield encoder.encode(core.ToolCallArgsEvent(
                        tool_call_id=call_id,
                        delta=json.dumps(data["input"], ensure_ascii=False),
                    ))
                    yield encoder.encode(core.ToolCallEndEvent(tool_call_id=call_id))
                elif event in ("tool_result", "drive_result"):
                    if call_id is None:
                        raise RuntimeError("Tool result without a preceding tool call")
                    yield encoder.encode(core.ToolCallResultEvent(
                        message_id=uuid.uuid4().hex, tool_call_id=call_id,
                        role="tool", content=json.dumps(data, ensure_ascii=False),
                    ))
                    call_id = None
                elif event == "error":
                    # Lõi RAG lưu câu trả lời lỗi trước khi adapter kết thúc run.
                    failure = data["detail"]
                elif event == "done":
                    if text_id is not None:
                        yield encoder.encode(core.TextMessageEndEvent(message_id=text_id))
                        text_id = None
                    yield encoder.encode(core.CustomEvent(name="nimbus.saved", value=data))
            if failure is not None:
                yield encoder.encode(core.RunErrorEvent(message=failure))
            else:
                yield encoder.encode(core.RunFinishedEvent(
                    thread_id=conversation_id, run_id=body.run_id,
                ))
        except GeneratorExit:
            raise
        except Exception:
            logger.exception("AG-UI run failed")
            if text_id is not None:
                yield encoder.encode(core.TextMessageEndEvent(message_id=text_id))
            yield encoder.encode(core.RunErrorEvent(message="Internal server error"))
        finally:
            # Quan trọng khi Stop/disconnect: lưu phần trả lời đã nhận với status stopped.
            source.close()

    return events()
