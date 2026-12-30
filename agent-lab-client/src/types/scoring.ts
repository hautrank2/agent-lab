import type {
  AgentDataSourceToolModel,
  AgentDriveReadModel,
  AgentLlmEffortType,
  AgentProviderType,
  AgentToolCallModel,
} from "./agent";

/** Type của trang Scoring, khớp `agent-lab-server/src/schemas/scoring.py`. */

/**
 * Cách chấm: so kết quả SQL, so sản phẩm agent chốt với yêu cầu của khách, hoặc LLM giám khảo
 * so câu trả lời với đáp án.
 */
export type AgentScoringDatasetKindType = "sql" | "shopping" | "answer";

/** Nguồn của Studio mà agent phải đọc để trả lời. */
export type AgentScoringSourceType = "knowledge_base" | "data_source" | "drive";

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
  | "over_budget"
  | "wrong_answer";

export type AgentScoringCaseModel = {
  id: string;
  question_id: number;
  db_id: string;
  difficulty: string;
  question: string;
};

/** Bộ đề dựng sẵn (vd BIRD Mini-Dev), hoặc testcase tự nhập cho một nguồn của Studio. */
export type AgentScoringDatasetModel = {
  id: string;
  key: string;
  kind: AgentScoringDatasetKindType;
  name: string;
  description: string;
  engine: string;
  source_url: string;
  n_cases: number;
  /** null = bộ dựng sẵn. */
  source_type: AgentScoringSourceType | null;
  source_id: string | null;
  /** Chỉ khi kind = "answer". */
  judge_provider: AgentProviderType | null;
  judge_model: string;
};

export type AgentScoringJudgeModel = {
  judge_provider: AgentProviderType;
  judge_model: string;
};

export type AgentScoringEvaluationCreateModel = Partial<AgentScoringJudgeModel> & {
  source_type: AgentScoringSourceType;
  source_id: string;
  kind: AgentScoringDatasetKindType;
};

export type AgentScoringTestcaseInputModel = {
  question: string;
  /** Đáp án; là câu SQL đúng khi kind = "sql". */
  expected: string;
  group: string;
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

/** Một đoạn tài liệu đã đưa cho agent. */
export type AgentScoringPassageModel = {
  filename: string;
  page: number | null;
  score: number;
  text: string;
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
  judge_reason: string;
  usage: { input_tokens: number; output_tokens: number };
  cost_usd: number | null;
  tool_calls: AgentToolCallModel[];
  drive_reads: AgentDriveReadModel[];
  passages: AgentScoringPassageModel[];
};

export type AgentScoringCaseDetailModel = AgentScoringCaseModel & {
  kind: AgentScoringDatasetKindType;
  evidence: string;
  gold_sql: string;
  /** Đáp án mẫu, chỉ khi kind = "answer". */
  expected: string;
  /** Câu tự nhập và chưa bị thay bằng bản mới. */
  editable: boolean;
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

/** Kết quả mới nhất của một agent trên một câu. */
export type AgentScoringStatsResultModel = {
  case_id: string;
  group: string;
  passed: boolean;
  /** 0–1 */
  rule_score: number | null;
  llm_ms: number | null;
  tokens: number;
  cost_usd: number | null;
};

/** Mọi run của một agent với một model trên một bộ đề. */
export type AgentScoringStatsModel = {
  key: string;
  /** null = đo riêng model. */
  agent_id: string | null;
  agent_name: string | null;
  provider: AgentProviderType;
  model: string;
  n_runs: number;
  last_run_at: string;
  results: AgentScoringStatsResultModel[];
};

export type AgentScoringReportFormatType = "xlsx" | "md";

export type AgentScoringRunResultModel = AgentScoringResultModel & {
  case: AgentScoringCaseModel;
};

/** Cấu hình agent dùng để chấm, chụp lúc tạo run. */
export type AgentScoringAgentConfigModel = {
  system_prompt: string;
  temperature: number;
  effort: AgentLlmEffortType;
  /** null với run có trước khi lưu số này. */
  top_k: number | null;
  min_score: number | null;
};

/** Nguồn và cách chấm, chụp lúc tạo run. */
export type AgentScoringEvaluationSnapshotModel = {
  source_type: AgentScoringSourceType;
  source_id: string;
  source_name: string;
  kind: AgentScoringDatasetKindType;
  judge_provider: AgentProviderType | null;
  judge_model: string;
  /** Tool tự tạo của data source lúc tạo run; null với run có trước tính năng này. */
  tools: AgentDataSourceToolModel[] | null;
};

export type AgentScoringRunDetailModel = {
  run: AgentScoringRunModel;
  /** null khi chấm riêng model, hoặc run có trước khi lưu cấu hình. */
  agent_config: AgentScoringAgentConfigModel | null;
  /** null khi chấm bộ đề dựng sẵn. */
  evaluation: AgentScoringEvaluationSnapshotModel | null;
  results: AgentScoringRunResultModel[];
};
