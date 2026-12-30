import type { AgentScoringStatsModel, AgentScoringStatsResultModel } from "~/types";

import type { StatsEntryModel, StatsScopeType, StatsSummaryModel } from "./type";

const average = (values: number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

export const agentName = ({ agent_name }: AgentScoringStatsModel) =>
  agent_name ?? "Model only";

export const summarize = (results: AgentScoringStatsResultModel[]): StatsSummaryModel => {
  const passed = results.filter((result) => result.passed).length;
  const rule = average(results.flatMap(({ rule_score }) => rule_score ?? []));
  return {
    n: results.length,
    passed,
    success: results.length ? (100 * passed) / results.length : null,
    ruleScore: rule === null ? null : 100 * rule,
    averageMs: average(results.flatMap(({ llm_ms }) => llm_ms ?? [])),
    averageTokens: average(results.map(({ tokens }) => tokens)),
    averageCost: average(results.flatMap(({ cost_usd }) => cost_usd ?? [])),
  };
};

/** Id các câu mà mọi agent đang chọn đều đã được chấm. */
export const sharedCases = (agents: AgentScoringStatsModel[]): Set<string> => {
  const [first, ...others] = agents.map(
    ({ results }) => new Set(results.map(({ case_id }) => case_id)),
  );
  return new Set([...(first ?? [])].filter((id) => others.every((ids) => ids.has(id))));
};

export const statsEntries = (
  agents: AgentScoringStatsModel[],
  shared: Set<string>,
  scope: StatsScopeType,
): StatsEntryModel[] => {
  const names = agents.map(agentName);
  return agents.map((agent, index) => {
    // Cùng agent chạy hai model thì tên phải kèm model mới phân biệt được.
    const repeated = names.filter((name) => name === names[index]).length > 1;
    const name = repeated ? `${names[index]} (${agent.model})` : names[index];
    const results =
      scope === "all"
        ? agent.results
        : agent.results.filter(({ case_id }) => shared.has(case_id));
    return { agent, name, results, summary: summarize(results) };
  });
};
