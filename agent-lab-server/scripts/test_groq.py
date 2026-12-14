"""Thử Groq thật qua đúng đường code của app (llm.resolve + llm.stream_chat).

Chạy: .venv/Scripts/python.exe scripts/test_groq.py [model ...]
Không truyền model thì thử mọi model gợi ý của Groq. Cần GROQ_API_KEY trong .env và mạng.

Mỗi model chạy hai bài:
- stream: trả lời một câu ngắn, phải có chữ, không lộ khối <think>
- tool:   phải gọi tool `lookup_price` đúng tham số rồi trả lời bằng giá tool trả về
"""

import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from dotenv import load_dotenv  # noqa: E402

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

from schemas import AgentLlmProviderEnum, AgentLlmToolDto, AgentToolOutcomeDto  # noqa: E402
from service import llm  # noqa: E402

PRICE = "1,234,567 VND"
TOOL = AgentLlmToolDto(
    name="lookup_price",
    description="Look up the current price of a product by its SKU code.",
    input_schema={
        "type": "object",
        "properties": {"sku": {"type": "string", "description": "Product SKU, e.g. AB-123"}},
        "required": ["sku"],
    },
)


def execute(name: str, tool_input: dict) -> AgentToolOutcomeDto:
    ok = name == TOOL.name and str(tool_input.get("sku", "")).upper() == "ZX-42"
    content = json.dumps({"sku": tool_input.get("sku"), "price": PRICE} if ok else {"error": "unknown sku"})
    call = {"id": "t1", "tool": name, "input": tool_input, "ok": ok}
    return AgentToolOutcomeDto(content=content, is_error=not ok, call=call)


def run(target, messages, tools=None):
    """Gom stream thành (chữ, danh sách tool đã gọi, giây)."""
    start, text, calls = time.time(), "", []
    for kind, data in llm.stream_chat(target, messages, 0.2, tools, execute if tools else None):
        if kind == "delta":
            text += data["text"]
        elif kind == "tool_result":
            calls.append(data)
    return text.strip(), calls, time.time() - start


def check(model: str) -> bool:
    target = llm.resolve(AgentLlmProviderEnum.groq, model)
    passed = True
    try:
        text, _, sec = run(target, [
            {"role": "system", "content": "Answer in one short sentence."},
            {"role": "user", "content": "What is the capital of Vietnam?"},
        ])
        ok = bool(text) and "<think>" not in text and "Hanoi" in text.replace("Hà Nội", "Hanoi")
        passed &= ok
        print(f"  stream {'OK ' if ok else 'FAIL'} {sec:4.1f}s  {text[:100]!r}")

        text, calls, sec = run(target, [
            {"role": "system", "content": "Use the tools to answer. Quote prices exactly."},
            {"role": "user", "content": "How much is product ZX-42 right now?"},
        ], [TOOL])
        ok = any(c["ok"] for c in calls) and "1,234,567" in text and "<think>" not in text
        passed &= ok
        print(f"  tool   {'OK ' if ok else 'FAIL'} {sec:4.1f}s  calls={[c['input'] for c in calls]}  {text[:100]!r}")
    except Exception as e:  # lỗi API: in thông báo giống app hiển thị
        print(f"  ERROR  {llm.describe_error(e, target)}")
        passed = False
    return passed


def main() -> int:
    models = sys.argv[1:] or list(llm.PROVIDER_SPECS[AgentLlmProviderEnum.groq].suggested_models)
    failed = []
    for model in models:
        print(model)
        if not check(model):
            failed.append(model)
    print(f"\n{len(models) - len(failed)}/{len(models)} model(s) passed" + (f"; failed: {failed}" if failed else ""))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
