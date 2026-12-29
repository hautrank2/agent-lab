import type { AgentProfileModel } from "~/types";

export type AgentOptionModel = {
  agent: AgentProfileModel;
  /** Model sẽ chạy: của agent, hoặc mặc định của provider. */
  model: string;
  /** Lý do không chọn được; null = chọn được. */
  unavailable: string | null;
};

export type AgentPickerProps = {
  options: AgentOptionModel[];
  selected: string[];
  disabled: boolean;
  onToggle: (id: string) => void;
};
