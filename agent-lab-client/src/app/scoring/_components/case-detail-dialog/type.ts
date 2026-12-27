import type { AgentScoringCheckModel } from "~/types";

export type CaseDetailDialogProps = {
  caseId: string;
  /** Kết quả mở sẵn; null = lần chạy mới nhất. */
  resultId: string | null;
  onClose: () => void;
};

export type CheckListProps = {
  checks: AgentScoringCheckModel[];
};
