"""Kiểm tra label và effort của agent (MongoDB giả lập, LLM giả).

Chạy: .venv/Scripts/python.exe scripts/test_agent_labels.py
"""

import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
sys.stdout.reconfigure(encoding="utf-8")
os.environ.update(
    MONGODB_URI="mongomock://", GROQ_API_KEY="test", ANTHROPIC_API_KEY="test",
    AUTH_DEFAULT_USERNAME="tester", AUTH_DEFAULT_PASSWORD="Labels@test1",
)  # fmt: skip

from bson import ObjectId  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

import main as app_main  # noqa: E402
from schemas import AgentLlmEffortEnum, AgentLlmProviderEnum  # noqa: E402
from service import db as agent_db  # noqa: E402
from service import llm as agent_llm  # noqa: E402
from service.rag import chat as agent_chat  # noqa: E402
from service.scoring import worker  # noqa: E402

AGENT = {"name": "Bot", "provider": "groq", "model": "m", "system_prompt": "Be brief."}


class LabelTest(unittest.TestCase):
    def setUp(self) -> None:
        self.http = TestClient(app_main.app)
        login = {"username": "tester", "password": "Labels@test1"}
        token = self.http.post("/api/auth/login", json=login).json()["token"]
        self.http.headers["Authorization"] = f"Bearer {token}"
        db = agent_db.get_db()
        db.agents.delete_many({})
        db.agent_labels.delete_many({})

    def label(self, title: str) -> dict:
        res = self.http.post("/api/agent-labels", json={"title": title})
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()

    def agent(self, **fields: object) -> dict:
        res = self.http.post("/api/agents", json={**AGENT, **fields})
        self.assertEqual(res.status_code, 201, res.text)
        return res.json()

    def names(self, query: str) -> list[str]:
        return sorted(a["name"] for a in self.http.get(f"/api/agents{query}").json())

    def test_readable_id(self) -> None:
        self.assertEqual(self.label(" Used to score ")["id"], "used_to_score")
        self.assertEqual(self.label("Dùng để CHẤM điểm!")["id"], "dung_de_cham_diem")
        same = self.http.post("/api/agent-labels", json={"title": "used-to-score"})
        self.assertEqual(same.status_code, 400)
        self.assertEqual(self.http.post("/api/agent-labels", json={"title": "!!"}).status_code, 400)

    def test_filter_needs_every_label(self) -> None:
        for title in ("A", "B"):
            self.label(title)
        self.agent(name="both", label_ids=["a", "b", "a"])
        self.agent(name="one", label_ids=["a"])
        self.agent(name="none")
        self.assertEqual(self.names(""), ["both", "none", "one"])
        self.assertEqual(self.names("?label=a"), ["both", "one"])
        self.assertEqual(self.names("?label=a&label=b"), ["both"])
        counts = {x["id"]: x["n_agents"] for x in self.http.get("/api/agent-labels").json()}
        self.assertEqual(counts, {"a": 2, "b": 1})

    def test_rename_keeps_id_and_delete_detaches(self) -> None:
        self.label("Used to score")
        agent = self.agent(label_ids=["used_to_score"])
        url = "/api/agent-labels/used_to_score"
        renamed = self.http.patch(url, json={"title": "Scoring"}).json()
        self.assertEqual((renamed["id"], renamed["title"]), ("used_to_score", "Scoring"))
        got = self.http.get(f"/api/agents/{agent['id']}").json()
        self.assertEqual(got["labels"], [{"id": "used_to_score", "title": "Scoring"}])
        self.assertEqual(self.http.delete(url).status_code, 204)
        self.assertEqual(self.http.get(f"/api/agents/{agent['id']}").json()["label_ids"], [])
        self.assertEqual(self.http.delete(url).status_code, 404)

    def test_labels_belong_to_one_user(self) -> None:
        db, other = agent_db.get_db(), ObjectId()
        now = agent_db.now()
        db.agent_labels.insert_one(
            {"owner_id": other, "label_id": "theirs", "title": "Theirs", "created_at": now}
        )
        self.assertEqual(self.http.get("/api/agent-labels").json(), [])
        self.assertEqual(self.http.delete("/api/agent-labels/theirs").status_code, 404)
        body = {**AGENT, "label_ids": ["theirs"]}
        self.assertEqual(self.http.post("/api/agents", json=body).status_code, 400)
        self.label("Theirs")  # cùng id nhưng khác chủ: vẫn tạo được
        self.assertEqual(db.agent_labels.count_documents({"label_id": "theirs"}), 2)

    def test_old_agent_and_patch(self) -> None:
        self.label("A")
        agent = self.agent(label_ids=["a"], effort="high")
        url = f"/api/agents/{agent['id']}"
        self.assertEqual(self.http.patch(url, json={"name": "New"}).json()["label_ids"], ["a"])
        patched = self.http.patch(url, json={"label_ids": [], "effort": "low"}).json()
        self.assertEqual((patched["label_ids"], patched["effort"]), ([], "low"))
        self.assertEqual(self.http.patch(url, json={"effort": "huge"}).status_code, 422)
        agent_db.get_db().agents.update_one(
            {"_id": ObjectId(agent["id"])}, {"$unset": {"label_ids": 1, "effort": 1}}
        )
        old = self.http.get(url).json()
        self.assertEqual((old["label_ids"], old["effort"]), ([], "default"))


class EffortTest(unittest.TestCase):
    def openai_kwargs(self, effort: str) -> dict:
        target = agent_llm.resolve(AgentLlmProviderEnum.groq, "m")
        target = target._replace(effort=AgentLlmEffortEnum(effort))
        with mock.patch("openai.OpenAI") as client:
            create = client.return_value.chat.completions.create
            create.return_value = iter(())
            list(agent_llm.stream_chat(target, [{"role": "user", "content": "hi"}], 0.2))
        return create.call_args.kwargs

    def claude_effort(self, effort: str) -> str:
        target = agent_llm.resolve(AgentLlmProviderEnum.anthropic)
        target = target._replace(effort=AgentLlmEffortEnum(effort))
        with mock.patch("anthropic.Anthropic") as client:
            stream = client.return_value.beta.messages.stream
            opened = stream.return_value.__enter__.return_value
            opened.text_stream = []
            opened.get_final_message.return_value = SimpleNamespace(
                usage=SimpleNamespace(input_tokens=1, output_tokens=1), stop_reason="end_turn"
            )
            list(agent_llm.stream_chat(target, [{"role": "user", "content": "hi"}], 0.2))
        return stream.call_args.kwargs["output_config"]["effort"]

    def test_sent_to_provider(self) -> None:
        self.assertNotIn("reasoning_effort", self.openai_kwargs("default"))
        self.assertEqual(self.openai_kwargs("high")["reasoning_effort"], "high")
        self.assertEqual(self.claude_effort("default"), "medium")
        self.assertEqual(self.claude_effort("high"), "high")

    def test_chat_uses_agent_effort(self) -> None:
        agent = {**AGENT, "_id": ObjectId(), "effort": "high", "temperature": 0.2,
                 "knowledge_base_ids": [], "history_turns": 0, "top_k": 5, "min_score": 0}  # fmt: skip
        turn = agent_chat.prepare_turn(agent, "hi", [], None, "")
        self.assertEqual(turn.target.effort, AgentLlmEffortEnum.high)
        turn = agent_chat.prepare_turn(agent, "hi", [], AgentLlmProviderEnum.groq, "other")
        self.assertEqual(turn.target.effort, AgentLlmEffortEnum.default)

    def test_scoring_uses_effort_only_with_agent_llm(self) -> None:
        agent = {**AGENT, "effort": "high", "temperature": 0.2}
        case = {"question": "Q", "evidence": "", "prompt": "Q", "db_id": "x"}
        efforts = []

        def fake_stream(target, *args, **kwargs):
            efforts.append(target.effort.value)
            raise RuntimeError("stop here")

        with (
            mock.patch.object(worker.agent_llm, "stream_chat", fake_stream),
            mock.patch.object(worker.agent_tools, "system_section", return_value=""),
            mock.patch.object(worker.agent_shopping, "is_shop", return_value=True),
        ):
            for model in ("m", "other"):
                run = {"provider": "groq", "model": model}
                target = agent_llm.resolve(AgentLlmProviderEnum.groq, model)
                config = worker.agent_config(agent, target)
                with self.assertRaisesRegex(RuntimeError, "stop here"):
                    worker._score_case(run, config, case, None, {"_id": "s", "type": "postgres"})
        self.assertEqual(efforts, ["high", "default"])


if __name__ == "__main__":
    unittest.main()
