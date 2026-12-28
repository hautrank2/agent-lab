import type { AgentScoringDatasetKindType, AgentScoringSourceType } from "~/types";

export type SourceDialogProps = {
  onClose: () => void;
};

export type SourceOptionModel = {
  id: string;
  name: string;
  /** Cách chấm nguồn này hỗ trợ, cách nên dùng đứng đầu. */
  kinds: AgentScoringDatasetKindType[];
};

export type SourcesByTypeModel = Record<AgentScoringSourceType, SourceOptionModel[]>;
