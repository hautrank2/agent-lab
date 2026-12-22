import type {
  AgentScoringCaseModel,
  AgentScoringResultModel,
  AgentScoringResultStatusType,
  AgentScoringRunStatusType,
  AgentScoringTableModel,
} from "~/types";

/** Trạng thái một câu: kết quả của nó, hoặc chưa chạy lần nào. */
export type CaseStatusType = AgentScoringResultStatusType | "not_run";

export type CaseRowModel = AgentScoringCaseModel & {
  status: CaseStatusType;
  result: AgentScoringResultModel | null;
};

export type StatusBadgeProps = {
  status: CaseStatusType | AgentScoringRunStatusType;
};

export type ErrorNoticeProps = {
  message: string;
  onRetry?: () => void;
};

export type ResultTableProps = {
  title: string;
  table: AgentScoringTableModel | null;
  elapsedMs: number | null;
  emptyText: string;
};
