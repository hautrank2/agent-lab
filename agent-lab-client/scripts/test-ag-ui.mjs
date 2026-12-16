/** Test the real Python SSE output through the production AG-UI client adapter. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { streamAgUi } from "../src/lib/ag-ui.ts";

const server = fileURLToPath(new URL("../../agent-lab-server/", import.meta.url));
const fixtures = JSON.parse(execFileSync(
  `${server}/.venv/Scripts/python.exe`,
  ["scripts/test_ag_ui.py", "--fixtures"],
  { cwd: server, encoding: "utf8" },
));

for (const scenario of ["success", "error"]) {
  const events = [];
  const bytes = new TextEncoder().encode(fixtures[scenario]);
  await streamAgUi(
    "http://test/ag-ui", "thread", "Question", (event) => events.push(event),
    async (_url, init) => {
      const input = JSON.parse(init.body);
      assert.equal(input.threadId, "thread");
      assert.equal(input.messages.at(-1).content, "Question");
      assert.deepEqual(input.forwardedProps, { provider: "ollama", model: "test" });
      // Split UTF-8 characters and SSE boundaries across network chunks.
      let offset = 0;
      return new Response(new ReadableStream({
        pull(controller) {
          if (offset >= bytes.length) return controller.close();
          controller.enqueue(bytes.slice(offset, offset + 13));
          offset += 13;
        },
      }), { headers: { "Content-Type": "text/event-stream" } });
    },
    undefined, { provider: "ollama", model: "test" },
  );
  const saved = events.find((event) => event.event === "done").data.message;
  assert.equal(saved.status, scenario === "success" ? "done" : "error");
  assert.equal(
    events.filter((event) => event.event === "delta").map((event) => event.data.text).join(""),
    saved.content,
  );
  if (scenario === "success") {
    assert.equal(events.filter((event) => event.event === "tool_start").length, 2);
    assert.deepEqual(events.find((event) => event.event === "tool_result").data.rows, [{ n: 1 }]);
    assert.equal(events.find((event) => event.event === "drive_result").data.name, "policy.txt");
  } else {
    assert.ok(events.find((event) => event.event === "error"));
  }
}

// A truncated response must not look like a completed answer.
await assert.rejects(streamAgUi(
  "http://test/ag-ui", "thread", "Question", () => {},
  async () => new Response(fixtures.success.split("data: ").slice(0, 3).join("data: "), {
    headers: { "Content-Type": "text/event-stream" },
  }),
));

const controller = new AbortController();
controller.abort();
await assert.rejects(streamAgUi(
  "http://test/ag-ui", "thread", "Question", () => {},
  async () => { throw new Error("Must not fetch an aborted request"); },
  controller.signal,
), { name: "AbortError" });

const active = new AbortController();
await assert.rejects(streamAgUi(
  "http://test/ag-ui", "thread", "Question",
  (event) => { if (event.event === "delta") active.abort(); },
  async (_url, init) => new Response(new ReadableStream({
    start(sink) {
      sink.enqueue(new TextEncoder().encode(fixtures.success.split("data: ").slice(0, 6).join("data: ")));
      init.signal.addEventListener("abort", () => sink.error(init.signal.reason), { once: true });
    },
  }), { headers: { "Content-Type": "text/event-stream" } }),
  active.signal,
), { name: "AbortError" });

console.log("AG-UI Python → HttpAgent → QA updates, UTF-8, tools, errors and truncated streams: OK");
