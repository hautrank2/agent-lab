import type { AgentScoringFailReasonType } from "~/types";

export const failReasonLabel: Record<AgentScoringFailReasonType, string> = {
  wrong_result: "Different result",
  sql_error: "SQL error",
  timeout: "Timed out",
  no_sql: "No SQL in answer",
};

export const formatPercent = (value: number | null): string =>
  value === null ? "—" : `${value.toFixed(1)}%`;

/** Chi phí một câu thường dưới 1 cent nên giữ 4 số lẻ. */
export const formatUsd = (value: number | null): string =>
  value === null ? "—" : `$${value.toFixed(value < 1 ? 4 : 2)}`;

export const formatTokens = (value: number): string => value.toLocaleString("en-US");
