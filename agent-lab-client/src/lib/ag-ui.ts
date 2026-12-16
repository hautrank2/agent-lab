import { HttpAgent, randomUUID } from "@ag-ui/client";
import type { RunAgentInput } from "@ag-ui/core";

import type {
  AgentChatEventType,
  AgentDriveReadModel,
  AgentLlmOverrideModel,
  AgentMessageModel,
  AgentToolCallModel,
  AgentTurnContextModel,
} from "~/types";

/** Chuyển AG-UI thành update của giao diện QA hiện có. */
export const streamAgUi = async (
  url: string,
  threadId: string,
  content: string,
  onEvent: (event: AgentChatEventType) => void,
  fetchRun: (url: string, init: RequestInit) => Promise<Response>,
  signal?: AbortSignal,
  llm?: AgentLlmOverrideModel | null,
): Promise<void> => {
  signal?.throwIfAborted();
  const messages: RunAgentInput["messages"] = [
    { id: randomUUID(), role: "user", content },
  ];
  const agent = new HttpAgent({
    url,
    threadId,
    fetch: fetchRun,
    initialMessages: messages,
  });
  let terminal = false;
  const abort = () => agent.abortRun();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    await agent.runAgent(
      { runId: randomUUID(), forwardedProps: llm ?? {} },
      {
        onTextMessageContentEvent: ({ event }) => {
          onEvent({ event: "delta", data: { text: event.delta } });
        },
        onToolCallStartEvent: ({ event }) => {
          onEvent({
            event: "tool_start",
            data: { tool: event.toolCallName, input: {} },
          });
        },
        onToolCallResultEvent: ({ event }) => {
          if (typeof event.content !== "string") {
            throw new Error("Expected a JSON tool result from Agent Lab");
          }
          const data = JSON.parse(event.content) as
            | AgentDriveReadModel
            | AgentToolCallModel;
          if ("drive_id" in data) {
            onEvent({ event: "drive_result", data });
          } else {
            onEvent({ event: "tool_result", data });
          }
        },
        onCustomEvent: ({ event }) => {
          switch (event.name) {
            case "nimbus.message":
              onEvent({
                event: "message",
                data: event.value as AgentMessageModel,
              });
              break;
            case "nimbus.context":
              onEvent({
                event: "context",
                data: event.value as AgentTurnContextModel,
              });
              break;
            case "nimbus.saved":
              onEvent({
                event: "done",
                data: event.value as { message: AgentMessageModel },
              });
              break;
          }
        },
        onRunFinishedEvent: () => {
          terminal = true;
        },
        onRunErrorEvent: ({ event }) => {
          terminal = true;
          onEvent({ event: "error", data: { detail: event.message } });
        },
      },
    );
    signal?.throwIfAborted();
    if (!terminal) throw new Error("AG-UI stream ended before the run completed");
  } finally {
    signal?.removeEventListener("abort", abort);
  }
};
