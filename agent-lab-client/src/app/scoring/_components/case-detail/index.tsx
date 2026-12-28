import { CircleAlert } from "lucide-react";

import { ToolCallList } from "~/app/qa/_components/qa-app/tool-call-list";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime, formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";

import { failReasonLabel, formatPercent, formatTokens, formatUsd } from "../format";
import { ResultTable } from "../result-table";
import { StatusBadge } from "../status-badge";
import { CheckList } from "./check-list";
import { SourceReads } from "./source-reads";
import type { CaseDetailProps } from "./type";

const codeClass =
  "max-h-72 overflow-auto rounded-lg bg-[var(--studio-code)] p-3 font-mono text-xs leading-5 whitespace-pre-wrap break-words";

/** Câu trả lời là văn bản thường, không phải code. */
const answerClass =
  "max-h-72 overflow-auto rounded-lg bg-[var(--studio-code)] p-3 font-sans text-sm leading-6 whitespace-pre-wrap break-words";

/** Nội dung một testcase và các lần chạy trước, dùng chung cho hộp thoại và trang `/testcase/:id`. */
export const CaseDetail = ({ view, className }: CaseDetailProps) => {
  const { detail, error, attempt, setAttemptId } = view;
  const shopping = detail?.kind === "shopping";
  const judged = detail?.kind === "answer";
  const graded = attempt?.status === "passed" || attempt?.status === "failed";

  return (
    <div className={cn("studio-scoring-detail-body grid content-start gap-5", className)}>
      {error && (
        <p role="alert" className="studio-scoring-detail-error flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}
      {!detail && !error && (
        <p className="studio-scoring-detail-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {detail && (
        <>
          <section className="studio-scoring-question grid gap-3">
            <p className="studio-scoring-question-text max-w-3xl leading-7">{detail.question}</p>
            {detail.evidence && (
              <p className="studio-scoring-question-evidence text-sm leading-6 text-muted-foreground">
                <span className="font-medium text-foreground">Evidence:</span>{" "}
                {detail.evidence}
              </p>
            )}
          </section>

          {detail.results.length > 0 && (
            <section className="studio-scoring-attempts grid gap-2">
              <h3 className="text-sm font-semibold">
                Past runs ({detail.results.length})
              </h3>
              <div className="studio-scoring-attempt-list flex gap-2 overflow-x-auto pb-1">
                {detail.results.map((result) => (
                  <button
                    key={result.id}
                    type="button"
                    aria-pressed={result.id === attempt?.id}
                    onClick={() => setAttemptId(result.id)}
                    className={cn(
                      "studio-scoring-attempt grid shrink-0 cursor-pointer gap-1.5 rounded-lg border p-2.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                      result.id === attempt?.id
                        ? "border-primary bg-primary/8"
                        : "border-border/60 hover:bg-muted/40",
                    )}
                  >
                    <StatusBadge status={result.status} />
                    <span className="font-medium">{result.model}</span>
                    <span className="text-muted-foreground">
                      {result.mode === "agent" ? `agent: ${result.agent_name}` : "baseline"}
                      {result.finished_at && ` · ${formatDateTime(result.finished_at)}`}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {attempt?.error && (
            <p className="studio-scoring-attempt-error flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm break-words text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" /> {attempt.error}
            </p>
          )}

          {attempt && graded && (
            <dl className="studio-scoring-metrics flex flex-wrap gap-x-8 gap-y-3 text-sm">
              {[
                [
                  "Verdict",
                  attempt.fail_reason ? failReasonLabel[attempt.fail_reason] : shopping ? "All requirements met" : judged ? "Correct" : "Same result as gold",
                ],
                ...(shopping
                  ? [["Rule score", formatPercent(attempt.rule_score === null ? null : attempt.rule_score * 100)]]
                  : judged
                    ? []
                    : [
                        ["Soft F1", formatPercent(attempt.soft_f1 === null ? null : attempt.soft_f1 * 100)],
                        ...(attempt.rves_reward === null
                          ? []
                          : [["Speed reward", String(attempt.rves_reward)]]),
                      ]),
                ["LLM time", attempt.llm_ms === null ? "—" : formatMs(attempt.llm_ms)],
                [
                  "Tokens in / out",
                  `${formatTokens(attempt.usage.input_tokens)} / ${formatTokens(attempt.usage.output_tokens)}`,
                ],
                ["Cost", formatUsd(attempt.cost_usd)],
                ...((attempt.mode === "agent" && !judged) || shopping
                  ? [[shopping ? "Tool calls" : "Queries by agent", String(attempt.tool_calls.length)]]
                  : []),
              ].map(([label, value]) => (
                <div className="studio-scoring-metric" key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-0.5 font-medium tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          )}

          {judged && (
            <>
              {attempt?.judge_reason && (
                <section className="studio-scoring-judge-reason grid gap-1 text-sm">
                  <h4 className="text-xs font-medium">Why the judge decided this</h4>
                  <p className="max-w-3xl leading-6 break-words">{attempt.judge_reason}</p>
                </section>
              )}
              <section className="studio-scoring-answers grid gap-4 md:grid-cols-2">
                {attempt && graded && (
                  <div className="studio-scoring-answer grid min-w-0 content-start gap-2">
                    <h4 className="text-xs font-medium">Answer from the agent</h4>
                    <pre className={answerClass}>{attempt.answer || "(empty answer)"}</pre>
                  </div>
                )}
                <div className="studio-scoring-expected grid min-w-0 content-start gap-2">
                  <h4 className="text-xs font-medium">Expected answer</h4>
                  <pre className={answerClass}>{detail.expected}</pre>
                </div>
              </section>
              {attempt && <SourceReads attempt={attempt} />}
            </>
          )}

          {shopping && attempt && graded && (
            <>
              <CheckList checks={attempt.checks} />
              <section className="studio-scoring-answer grid gap-2">
                <h4 className="text-xs font-medium">Answer to the customer</h4>
                <pre className={codeClass}>{attempt.answer || "(empty answer)"}</pre>
              </section>
              {attempt.tool_calls.length > 0 && (
                <section className="studio-scoring-tool-calls">
                  <ToolCallList calls={attempt.tool_calls} open={false} />
                </section>
              )}
            </>
          )}

          {detail.requirements && (
            <section className="studio-scoring-requirements">
              <ResultTable
                title="What the customer asked for"
                table={detail.requirements}
                elapsedMs={null}
                emptyText="Not available."
              />
            </section>
          )}

          {!shopping && !judged && (
            <section className="studio-scoring-sql grid gap-4 md:grid-cols-2">
              {attempt && graded && (
                <div className="studio-scoring-sql-model grid min-w-0 content-start gap-2">
                  <h4 className="text-xs font-medium">SQL from the model</h4>
                  <pre className={codeClass}>
                    {attempt.llm_sql || attempt.answer || "(empty answer)"}
                  </pre>
                </div>
          )}
            <div className="studio-scoring-sql-gold grid min-w-0 content-start gap-2">
              <h4 className="text-xs font-medium">Gold SQL</h4>
              <pre className={codeClass}>{detail.gold_sql}</pre>
            </div>
          </section>
          )}

          {!judged && attempt && graded && (
            <section className="studio-scoring-compare grid gap-4 md:grid-cols-2">
              <ResultTable
                title={shopping ? "Recommended products" : "Result from the model"}
                table={attempt.pred}
                elapsedMs={attempt.pred_ms}
                emptyText={shopping ? "Nothing was recommended." : "The query did not return a result."}
              />
              <ResultTable
                title={shopping ? "Products in the answer key" : "Gold result"}
                table={attempt.gold}
                elapsedMs={attempt.gold_ms}
                emptyText="Not available."
              />
            </section>
          )}
        </>
      )}
    </div>
  );
};
