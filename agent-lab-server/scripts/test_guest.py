"""Kiểm tra guest playground qua HTTP: không token, không MongoDB, không gọi API ngoài."""

import json
import os
import sys
import unittest
from pathlib import Path
from unittest import mock

import numpy as np
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from main import app  # noqa: E402
from schemas import AgentLlmProviderEnum, AgentLlmTargetDto  # noqa: E402
from service import db as agent_db  # noqa: E402
from service import guest as agent_guest  # noqa: E402
from service import rate_limit as agent_rate_limit  # noqa: E402

TEXT = "\n\n".join(f"{word} " + "x" * 190 for word in ("alpha", "beta", "gamma", "delta"))
BODY = {"text": TEXT, "chunk_size": 200, "chunk_overlap": 0, "question": "gamma?"}
WORDS = ("alpha", "beta", "gamma", "delta")
SECRET = "GROQ_API_KEY secret detail"


def _vector(text: str) -> np.ndarray:
    return np.array([1.0 if word in text else 0.1 for word in WORDS], dtype=np.float32)


def _events(raw: str) -> list[tuple[str, dict]]:
    blocks = [block.split("\n", 1) for block in raw.strip().split("\n\n")]
    return [(e.removeprefix("event: "), json.loads(d.removeprefix("data: "))) for e, d in blocks]


class GuestTest(unittest.TestCase):
    def setUp(self) -> None:
        agent_rate_limit._hits.clear()
        agent_guest._vectors.clear()
        agent_guest._daily.update(day="", count=0)
        env = {k: v for k, v in os.environ.items() if not k.startswith("AGENT_GUEST")}
        self.passages = mock.Mock(side_effect=lambda texts, _: np.stack([_vector(t) for t in texts]))
        self.llm = mock.Mock(side_effect=lambda *_: iter([("delta", {"text": "It is 【1】."})]))
        target = AgentLlmTargetDto(AgentLlmProviderEnum.groq, "", "", "test")
        for patcher in (
            mock.patch.dict(os.environ, env, clear=True),
            mock.patch.object(agent_guest.agent_embedding, "embed_passages", self.passages),
            mock.patch.object(
                agent_guest.agent_embedding, "embed_query", side_effect=lambda t, _: _vector(t)
            ),
            mock.patch.object(agent_guest.agent_llm, "resolve", return_value=target),
            mock.patch.object(agent_guest.agent_llm, "stream_chat", self.llm),
            # Khách không bao giờ được chạm tới database.
            mock.patch.object(agent_db, "get_db", side_effect=AssertionError("DB touched")),
        ):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.client = TestClient(app)

    def ask(self, **changes: object):
        return self.client.post("/api/public/playground/ask", json={**BODY, **changes})

    def test_samples_fit_limits(self) -> None:
        data = self.client.get("/api/public/playground").json()
        self.assertEqual(len(data["samples"]), 4)
        for sample in data["samples"]:
            for size, overlap in ((200, 0), (200, 100), (800, 100)):
                res = self.client.post("/api/public/playground/chunks", json={
                    "text": sample["text"], "chunk_size": size, "chunk_overlap": overlap,
                })
                self.assertEqual(res.status_code, 200, res.text)

    def test_ask_ranks_and_streams(self) -> None:
        events = _events(self.ask().text)
        self.assertEqual([name for name, _ in events], ["retrieval", "delta", "done"])
        self.assertEqual(events[1][1]["text"], "It is [1].")
        hits = events[0][1]["hits"]
        self.assertEqual(hits[0]["chunk_index"], 2)
        self.assertEqual([h["used"] for h in hits], [True, True, True, False])
        prompt = self.llm.call_args.args[1][1]["content"]
        self.assertIn("[1]\ngamma", prompt)
        self.ask()
        self.assertEqual(self.passages.call_count, 1)  # lần hai lấy vector từ cache

    def test_errors_do_not_leak(self) -> None:
        self.llm.side_effect = RuntimeError(SECRET)
        res = self.ask()
        self.assertEqual(_events(res.text)[-1][0], "error")
        self.assertNotIn(SECRET, res.text)
        agent_guest._vectors.clear()
        self.passages.side_effect = agent_guest.agent_embedding.EmbeddingCallError(SECRET)
        res = self.ask()
        self.assertEqual(res.status_code, 502)
        self.assertNotIn(SECRET, res.text)
        # Slot embedding được trả lại sau lỗi.
        self.passages.side_effect = lambda texts, _: np.stack([_vector(t) for t in texts])
        self.assertEqual(self.ask().status_code, 200)

    def test_limits(self) -> None:
        for _ in range(agent_guest.ASK_RATE_PER_MIN):
            self.assertEqual(self.ask().status_code, 200)
        res = self.ask()
        self.assertEqual(res.status_code, 429)
        self.assertIn("retry-after", res.headers)
        agent_rate_limit._hits.clear()
        os.environ["AGENT_GUEST_DAILY_LIMIT"] = str(agent_guest._daily["count"])
        self.assertEqual(self.ask().status_code, 429)

    def test_validation_and_switch(self) -> None:
        self.assertEqual(self.ask(text="x" * 4001).status_code, 422)
        self.assertEqual(self.ask(text="  ").status_code, 422)
        self.assertEqual(self.ask(question=" ").status_code, 422)
        many = "\n\n".join("y" * 110 for _ in range(35))
        self.assertEqual(self.ask(text=many).status_code, 400)
        self.passages.assert_not_called()
        os.environ["AGENT_GUEST"] = "0"
        self.assertEqual(self.client.get("/api/public/playground").status_code, 403)
        self.assertEqual(self.ask().status_code, 403)

    def chat(self, **changes: object):
        body = {"assistant_id": "studio", "question": "hello?", **changes}
        return self.client.post("/api/public/trial/messages", json=body)

    def test_trial_chat(self) -> None:
        history = [
            {"role": "user", "content": "first question"},
            {"role": "assistant", "content": "first answer"},
        ]
        events = _events(self.chat(history=history).text)
        self.assertEqual([name for name, _ in events], ["sources", "delta", "done"])
        self.assertEqual([s["rank"] for s in events[0][1]["sources"]], [1, 2, 3])
        messages = self.llm.call_args.args[1]
        self.assertEqual([m["role"] for m in messages], ["system", "user", "assistant", "user"])
        self.assertIn(agent_guest.OPEN_SCOPE, messages[0]["content"])
        self.chat(assistant_id="moon-base")
        self.assertIn(agent_guest.STRICT_SCOPE, self.llm.call_args.args[1][0]["content"])

        self.assertEqual(self.chat(assistant_id="nope").status_code, 404)
        self.assertEqual(self.chat(question="  ").status_code, 422)
        system = [{"role": "system", "content": "x"}]
        self.assertEqual(self.chat(history=system).status_code, 422)
        self.assertEqual(self.chat(history=history * 4).status_code, 422)
        # Chung giới hạn với trò đoán đoạn văn.
        for _ in range(agent_guest.ASK_RATE_PER_MIN - 2):
            self.assertEqual(self.ask().status_code, 200)
        self.assertEqual(self.chat().status_code, 429)

    def test_studio_still_needs_token(self) -> None:
        for path in ("/config", "/knowledge-bases", "/agents", "/conversations", "/auth/me"):
            self.assertEqual(self.client.get(f"/api{path}").status_code, 401)


if __name__ == "__main__":
    unittest.main()
