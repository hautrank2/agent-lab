import type { AgentScoringDatasetModel } from "~/types";

export type SourceActionsProps = {
  dataset: AgentScoringDatasetModel;
  onChanged: () => void;
};
