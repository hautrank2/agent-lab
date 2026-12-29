import type { AgentScoringRunDetailModel, AgentScoringRunStatusType } from "~/types";

import type { CompareRowModel, RunScoreModel } from "./type";

export const isActive = (status: AgentScoringRunStatusType) =>
  ["queued", "running", "paused"].includes(status);

const average = (values: number[]): number | null =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/** Các câu mà mọi run đều có, theo thứ tự chạy của run đầu tiên. */
export const compareRows = (details: AgentScoringRunDetailModel[]): CompareRowModel[] => {
  const [first, ...others] = details;
  const byCase = others.map(
    ({ results }) => new Map(results.map((result) => [result.case_id, result])),
  );
  return (first?.results ?? []).flatMap((result) => {
    const results = [result, ...byCase.flatMap((map) => map.get(result.case_id) ?? [])];
    if (results.length < details.length) return [];
    const statuses = results.map(({ status }) => status);
    return {
      ...result.case,
      results,
      differs: statuses.includes("passed") && statuses.includes("failed"),
    };
  });
};

export const compareScores = (
  details: AgentScoringRunDetailModel[],
  rows: CompareRowModel[],
): RunScoreModel[] => {
  const scores = details.map((detail, index): RunScoreModel => {
    const results = rows.map((row) => row.results[index]);
    const graded = results.filter(({ status }) => status === "passed" || status === "failed");
    const nPassed = (items: typeof results) =>
      items.filter(({ status }) => status === "passed").length;
    const { totals, metrics } = detail.run;
    const runGraded = totals.passed + totals.failed;
    const rule = average(graded.flatMap(({ rule_score }) => rule_score ?? []));
    return {
      detail,
      total: results.length,
      passed: nPassed(graded),
      graded: graded.length,
      errors: results.filter(({ status }) => status === "error").length,
      success: graded.length ? (100 * nPassed(graded)) / graded.length : null,
      ruleScore: rule === null ? null : 100 * rule,
      averageMs: average(graded.flatMap(({ llm_ms }) => llm_ms ?? [])),
      tokensPerCase: runGraded
        ? (metrics.input_tokens + metrics.output_tokens) / runGraded
        : null,
      tasks: [...new Set(rows.map((row) => row.db_id))].sort().map((name) => {
        const inTask = graded.filter((result) => result.case.db_id === name);
        return { name, passed: nPassed(inTask), graded: inTask.length };
      }),
      best: false,
    };
  });

  // Chỉ gọi là tốt nhất khi mọi agent đã chấm xong hết các câu và không bằng điểm nhau.
  const finished = scores.every(({ graded, total }) => total > 0 && graded === total);
  const top = Math.max(...scores.map(({ passed }) => passed));
  const leaders = scores.filter(({ passed }) => passed === top);
  return scores.map((score) => ({
    ...score,
    best: finished && scores.length > 1 && leaders.length === 1 && leaders[0] === score,
  }));
};
