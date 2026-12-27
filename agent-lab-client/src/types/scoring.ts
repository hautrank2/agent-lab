import type { AgentProviderType, AgentToolCallModel } from "./agent";

/** Type của trang Scoring, khớp `agent-lab-server/src/schemas/scoring.py`. */

/** Cách chấm: so kết quả SQL, hoặc so sản phẩm agent chốt với yêu cầu của khách. */
export type AgentScoringDatasetKindType = "sql" | "shopping";

export type AgentScoringModeType = "baseline" | "agent";

export type AgentScoringRunStatusType =
  | "queued"
  | "running"
  | "paused"
  | "done"
  | "stopped"
  | "error";

/** `failed` = model trả lời sai; `error` = lỗi hạ tầng, không tính vào điểm. */
export type AgentScoringResultStatusType =
  | "pending"
  | "running"
  | "passed"
  | "failed"
  | "error";

export type AgentScoringFailReasonType =
  | "wrong_result"
  | "sql_error"
  | "timeout"
  | "no_sql"
  | "no_products"
  | "wrong_product"
  | "different_shops"
  | "over_budget";

export type AgentScoringCaseModel = {
  id: string;
  question_id: number;
  db_id: string;
  difficulty: string;
  question: string;
};

/** Một bộ đề, vd BIRD Mini-Dev. */
export type AgentScoringDatasetModel = {
  id: string;
  key: string;
  kind: AgentScoringDatasetKindType;
  name: string;
  description: string;
  engine: string;
  source_url: string;
  n_cases: number;
};

export type AgentScoringCaseListModel = {
  dataset: AgentScoringDatasetModel;
  /** Khác null = database của bộ đề chưa chạy, chưa chấm được. */
  database_error: string | null;
  cases: AgentScoringCaseModel[];
};

export type AgentScoringResultModel = {
  id: string;
  run_id: string;
  case_id: string;
  status: AgentScoringResultStatusType;
  fail_reason: AgentScoringFailReasonType | null;
  soft_f1: number | null;
  rves_reward: number | null;
  /** 0–1, chỉ bộ mua sắm. */
  rule_score: number | null;
  llm_ms: number | null;
  finished_at: string | null;
};

export type AgentScoringTableModel = {
  columns: string[];
  /** Chỉ vài dòng đầu; tổng số dòng ở `n_rows`. */
  rows: unknown[][];
  n_rows: number;
};

/** Một điều kiện khi chấm câu mua sắm; `item` null = điều kiện của cả câu. */
export type AgentScoringCheckModel = {
  item: number | null;
  requirement: string;
  actual: string;
  ok: boolean;
};

export type AgentScoringResultDetailModel = AgentScoringResultModel & {
  mode: AgentScoringModeType;
  provider: AgentProviderType;
  model: string;
  agent_name: string | null;
  llm_sql: string;
  answer: string;
  error: string | null;
  pred: AgentScoringTableModel | null;
  gold: AgentScoringTableModel | null;
  pred_ms: number | null;
  gold_ms: number | null;
  checks: AgentScoringCheckModel[];
  usage: { input_tokens: number; output_tokens: number };
  cost_usd: number | null;
  tool_calls: AgentToolCallModel[];
};

export type AgentScoringCaseDetailModel = AgentScoringCaseModel & {
  kind: AgentScoringDatasetKindType;
  evidence: string;
  gold_sql: string;
  /** Yêu cầu của từng món, chỉ bộ mua sắm. */
  requirements: AgentScoringTableModel | null;
  /** Các lần chạy của mình, mới nhất trước. */
  results: AgentScoringResultDetailModel[];
};

export type AgentScoringRunCreateModel = {
  dataset_id: string;
  case_ids: string[];
  mode: AgentScoringModeType;
  provider: AgentProviderType;
  model: string;
  agent_id: string | null;
};

export type AgentScoringRunModel = {
  id: string;
  dataset_id: string;
  dataset_name: string;
  dataset_kind: AgentScoringDatasetKindType;
  mode: AgentScoringModeType;
  provider: AgentProviderType;
  model: string;
  agent_id: string | null;
  agent_name: string | null;
  status: AgentScoringRunStatusType;
  error: string | null;
  totals: { total: number; passed: number; failed: number; error: number };
  /** Tính trên câu đã chấm; null khi chưa chấm câu nào. */
  metrics: {
    ex: number | null;
    soft_f1: number | null;
    r_ves: number | null;
    /** Phần trăm, chỉ bộ mua sắm. */
    rule_score: number | null;
    input_tokens: number;
    output_tokens: number;
    cost_usd: number | null;
  };
  resume_at: string | null;
  created_at: string;
  finished_at: string | null;
};

export type AgentScoringReportFormatType = "xlsx" | "md";

export type AgentScoringRunResultModel = AgentScoringResultModel & {
  case: AgentScoringCaseModel;
};

export type AgentScoringRunDetailModel = {
  run: AgentScoringRunModel;
  results: AgentScoringRunResultModel[];
};
