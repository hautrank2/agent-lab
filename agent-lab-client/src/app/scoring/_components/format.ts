import type {
  AgentScoringDatasetKindType,
  AgentScoringFailReasonType,
  AgentScoringModeType,
  AgentScoringSourceType,
} from "~/types";

export const failReasonLabel: Record<AgentScoringFailReasonType, string> = {
  wrong_result: "Different result",
  sql_error: "SQL error",
  timeout: "Timed out",
  no_sql: "No SQL in answer",
  no_products: "No product recommended",
  wrong_product: "Requirements not met",
  different_shops: "Not from one shop",
  over_budget: "Over budget",
  wrong_answer: "Wrong answer",
};

/** Tên cột nhóm của testcase: `db_id` là database BIRD, hoặc loại câu hỏi mua sắm. */
export const groupLabel: Record<
  AgentScoringDatasetKindType,
  { one: string; all: string }
> = {
  sql: { one: "Database", all: "All databases" },
  shopping: { one: "Task", all: "All tasks" },
  answer: { one: "Group", all: "All groups" },
};

export const modeLabel: Record<
  AgentScoringDatasetKindType,
  Record<AgentScoringModeType, string>
> = {
  sql: { baseline: "Model only", agent: "Agent with database tool" },
  // Không có tool thì không tìm được hàng, nên đo riêng model vẫn kèm tool mua sắm.
  shopping: {
    baseline: "Model with tools",
    agent: "Agent with tools",
  },
  // Testcase tự nhập luôn chấm bằng agent.
  answer: { baseline: "Model only", agent: "Agent" },
};

export const kindLabel: Record<AgentScoringDatasetKindType, string> = {
  sql: "Same query result",
  shopping: "Shopping rules",
  answer: "Judge model",
};

export const sourceTypeLabel: Record<AgentScoringSourceType, string> = {
  knowledge_base: "Knowledge base",
  data_source: "Data source",
  drive: "Drive",
};

export const sourceHref = (type: AgentScoringSourceType, id: string): string =>
  `/${{ knowledge_base: "knowledge", data_source: "data-sources", drive: "drives" }[type]}/${id}`;

export const formatPercent = (value: number | null): string =>
  value === null ? "—" : `${value.toFixed(1)}%`;

/** Chi phí một câu thường dưới 1 cent nên giữ 4 số lẻ. */
export const formatUsd = (value: number | null): string =>
  value === null ? "—" : `$${value.toFixed(value < 1 ? 4 : 2)}`;

export const formatTokens = (value: number): string => value.toLocaleString("en-US");
