import type { AgentScoringDatasetKindType, AgentScoringTestcaseInputModel } from "~/types";

export type TestcaseFormProps = {
  kind: AgentScoringDatasetKindType;
  /** Có thì đang sửa một câu, không thì thêm câu mới. */
  initial?: AgentScoringTestcaseInputModel;
  onSubmit: (values: AgentScoringTestcaseInputModel) => Promise<void>;
  onClose: () => void;
};
