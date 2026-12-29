import type { AgentScoringRunModel } from "~/types";

export type RunTableProps = {
  runs: AgentScoringRunModel[];
  /** Id các run đang chọn để so sánh. */
  selected: string[];
  onToggle: (id: string) => void;
};
