import type { AgentScoringRunDetailModel, AgentScoringRunResultModel } from "~/types";

export type ScoringCompareProps = {
  runIds: string[];
};

export type TaskScoreModel = {
  name: string;
  passed: number;
  graded: number;
};

/** Điểm của một run, chỉ tính trên các câu mà mọi run đang so đều có. */
export type RunScoreModel = {
  detail: AgentScoringRunDetailModel;
  total: number;
  passed: number;
  graded: number;
  errors: number;
  /** Phần trăm; null khi chưa chấm câu nào. */
  success: number | null;
  ruleScore: number | null;
  averageMs: number | null;
  /** Trung bình mỗi câu đã chấm của cả run. */
  tokensPerCase: number | null;
  tasks: TaskScoreModel[];
  best: boolean;
};

export type CompareRowModel = {
  id: string;
  question_id: number;
  db_id: string;
  question: string;
  /** Kết quả theo đúng thứ tự các run. */
  results: AgentScoringRunResultModel[];
  /** Có agent đạt, có agent trượt. */
  differs: boolean;
};

export type ScoreCardProps = {
  score: RunScoreModel;
};

export type CompareTableProps = {
  runs: AgentScoringRunDetailModel["run"][];
  rows: CompareRowModel[];
  onOpen: (caseId: string, resultId: string) => void;
};
