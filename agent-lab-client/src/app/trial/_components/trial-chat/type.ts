import type { AgentGuestSampleModel, AgentTrialSourcesModel } from "~/types";

export type TrialMessageModel = {
  id: number;
  role: "user" | "assistant";
  content: string;
  /** Trạng thái câu trả lời; tin của khách luôn là "done". */
  status: "searching" | "writing" | "done" | "stopped" | "error";
  error: string | null;
  context: AgentTrialSourcesModel | null;
};

export type TrialMessageProps = {
  message: TrialMessageModel;
  assistant: AgentGuestSampleModel;
};
