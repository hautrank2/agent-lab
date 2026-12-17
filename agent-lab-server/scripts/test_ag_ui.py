"""Kiểm tra AG-UI endpoint/persistence bằng MongoDB RAM, không gọi LLM ngoài."""

import json
import sys
from pathlib import Path
from unittest import mock

import mongomock
import anyio
from ag_ui import core
from bson import ObjectId
from fastapi.testclient import TestClient
from pydantic import TypeAdapter

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from main import app
from api import auth as api_auth  # noqa: E402
from service import auth as agent_auth  # noqa: E402


async def _test_session() -> None:
    """Bỏ qua đăng nhập: mọi request chạy dưới một user cố định."""
    agent_auth.bind_user("000000000000000000000001")


app.dependency_overrides[api_auth.require_session] = _test_session
from api import common
from schemas import AgentLlmProviderEnum, AgentLlmTargetDto, AgentPreparedTurnDto
from service import db as agent_db
from service.rag import ag_ui as agent_ag_ui
from service.rag import chat as agent_chat


def check() -> dict[str, str]:
    """Exercise HTTP contract, SDK schemas, history, errors and cancellation."""
    db = mongomock.MongoClient().ag_ui_test
    # Phần sau gọi thẳng service (không qua HTTP): gắn user như dependency đăng nhập.
    agent_auth.bind_user("000000000000000000000001")
    agent_id, conv_id = ObjectId(), ObjectId()
    db.agents.insert_one({"_id": agent_id, "name": "Test agent"})
    now = agent_db.now()
    db.conversations.insert_one({
        "_id": conv_id, "agent_id": agent_id, "title": "", "n_messages": 0,
        "owner_id": ObjectId("000000000000000000000001"),
        "created_at": now, "updated_at": now,
    })
    prepared = AgentPreparedTurnDto(
        AgentLlmTargetDto(AgentLlmProviderEnum.ollama, "", "", "test"),
        None, [{"role": "user", "content": "test"}], 0.2, [], [], [],
    )
    tool = {
        "id": "sql1", "tool": "query_sql", "source_id": "source1",
        "source_name": "Sales", "query": "SELECT 1", "ok": True,
        "columns": ["n"], "rows": [{"n": 1}],
    }
    drive = {
        "id": "drive1", "drive_id": "drive", "drive_name": "Docs",
        "url": "https://example.com/doc", "name": "policy.txt", "ok": True,
    }
    turns = [
        ("delta", {"text": "Đang tra cứu. "}),
        ("tool_start", {"tool": "query_sql", "input": {"sql": "SELECT 1"}}),
        ("tool_result", tool),
        ("tool_start", {"tool": "read_drive", "input": {"url": drive["url"]}}),
        ("tool_result", drive),
        ("delta", {"text": "Có 1 kết quả ✓"}),
    ]
    body = {
        "threadId": str(conv_id), "runId": "test-run", "messages": [
            {"id": "q", "role": "user", "content": "Kiểm tra tài liệu"},
        ], "tools": [], "context": [], "state": {},
        "forwardedProps": {"provider": "ollama", "model": "test"},
    }
    fixtures = {}
    validator = TypeAdapter(core.Event)
    with (
        mock.patch.object(agent_db, "get_db", return_value=db),
        mock.patch.object(agent_chat, "prepare_turn", return_value=prepared) as prepare,
        mock.patch.object(agent_chat.agent_llm, "stream_chat", side_effect=lambda *a: iter(turns)) as llm,
        TestClient(app) as client,
    ):
        path = f"/api/conversations/{conv_id}/ag-ui"
        response = client.post(path, json=body)
        assert response.status_code == 200, response.text
        fixtures["success"] = response.text
        events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
        for event in events:
            validator.validate_python(event)
        assert events[0]["type"] == "RUN_STARTED"
        assert events[-1]["type"] == "RUN_FINISHED"
        assert events[0]["runId"] == body["runId"]
        assert sum(e["type"] == "TOOL_CALL_RESULT" for e in events) == 2
        assert "".join(e["delta"] for e in events if e["type"] == "TEXT_MESSAGE_CONTENT") == "Đang tra cứu. Có 1 kết quả ✓"
        saved = next(e["value"]["message"] for e in events if e.get("name") == "nimbus.saved")
        assert saved["meta"]["tool_calls"][0]["rows"] == [{"n": 1}]
        assert saved["meta"]["drive_reads"][0]["name"] == "policy.txt"
        assert saved["status"] == "done"
        assert prepare.call_args.args[3:] == (AgentLlmProviderEnum.ollama, "test")

        # History is loaded from MongoDB; caller cannot inject a system prompt.
        body["messages"].insert(0, {"id": "s", "role": "system", "content": "untrusted"})
        llm.side_effect = lambda *a: iter([("delta", {"text": "Next"})])
        assert client.post(path, json=body).status_code == 200
        assert prepare.call_args.args[2] == [
            {"role": "user", "content": "Kiểm tra tài liệu"},
            {"role": "assistant", "content": saved["content"]},
        ]

        def broken(*args):
            yield "delta", {"text": "Partial"}
            raise RuntimeError("LLM unavailable")

        llm.side_effect = broken
        response = client.post(path, json=body)
        fixtures["error"] = response.text
        error_events = [json.loads(line[6:]) for line in response.text.splitlines() if line.startswith("data: ")]
        assert error_events[-1]["type"] == "RUN_ERROR"
        assert not any(e["type"] == "RUN_FINISHED" for e in error_events)
        assert next(e["value"]["message"] for e in error_events if e.get("name") == "nimbus.saved")["status"] == "error"

        # Close while streaming and immediately after RUN_STARTED.
        llm.side_effect = lambda *a: iter([("delta", {"text": "Partial"})])
        for stop_at in ("TEXT_MESSAGE_CONTENT", "RUN_STARTED"):
            stream = agent_ag_ui.run(str(conv_id), core.RunAgentInput.model_validate(body))
            for chunk in stream:
                if stop_at in chunk:
                    break
            stream.close()
            latest = list(db.messages.find({"role": "assistant"}))[-1]
            assert latest["status"] == "stopped"
            assert latest["content"] == ("Partial" if stop_at == "TEXT_MESSAGE_CONTENT" else "")

        async def disconnect() -> None:
            stream = common.managed_stream(
                agent_ag_ui.run(str(conv_id), core.RunAgentInput.model_validate(body))
            )
            await anext(stream)
            await stream.aclose()

        anyio.run(disconnect)
        assert list(db.messages.find({"role": "assistant"}))[-1]["status"] == "stopped"

        count = db.messages.count_documents({})
        for patch in (
            {"threadId": "wrong"}, {"messages": []}, {"runId": " "},
            {"forwardedProps": {"base_url": "http://untrusted"}},
            {"state": {"unsupported": True}}, {"protocolVersion": "999"},
            {"messages": [{"id": "q", "role": "user", "content": " "}]},
        ):
            assert client.post(path, json={**body, **patch}).status_code == 400
        assert db.messages.count_documents({}) == count
        assert client.post(path, json={}).status_code == 422
        prepare.side_effect = ValueError("Missing API key")
        assert client.post(path, json=body).status_code == 400
        assert db.messages.count_documents({}) == count
        prepare.side_effect = None

        legacy = client.post(f"/api/conversations/{conv_id}/messages", json={"content": "Legacy"})
        assert legacy.status_code == 200
        assert "event: delta" in legacy.text and "event: done" in legacy.text
    return fixtures


if __name__ == "__main__":
    result = check()
    if "--fixtures" in sys.argv:
        print(json.dumps(result, ensure_ascii=True))
    else:
        print("AG-UI HTTP, SDK events, history, metadata, errors, Stop and legacy SSE: OK")
