"use client";

import { CircleStop, Download, Play } from "lucide-react";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime } from "~/lib/format";
import { cn } from "~/lib/utils";

import { CaseBrowser } from "../case-browser";
import { CaseDetailDialog } from "../case-detail-dialog";
import { ErrorNotice } from "../error-notice";
import { formatPercent, formatTokens, formatUsd, modeLabel } from "../format";
import { StatusBadge } from "../status-badge";
import { AgentSettings } from "./agent-settings";
import { useScoringRun } from "./hook";
import type { ScoringRunProps } from "./type";

const back = { href: "/scoring", label: "Runs" };

/** Trang `/scoring/:id`: tiến độ, điểm và kết quả từng câu của một lần chạy. */
export const ScoringRun = ({ runId }: ScoringRunProps) => {
  const s = useScoringRun(runId);
  const [open, setOpen] = useState<{ caseId: string; resultId: string } | null>(null);

  if (!s.detail) {
    return (
      <>
        <PageHeading back={back} title="Test run" />
        {s.loadError ? (
          <ErrorNotice message={s.loadError} onRetry={s.reload} />
        ) : (
          <p className="studio-scoring-loading flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading test run…
          </p>
        )}
      </>
    );
  }

  const { run, results, agent_config: agentConfig, evaluation } = s.detail;
  const { total, passed, failed, error } = run.totals;
  const graded = passed + failed;
  const active = ["queued", "running", "paused"].includes(run.status);
  const resumable = !["queued", "running"].includes(run.status) && graded < total;

  return (
    <>
      <PageHeading
        className="studio-scoring-run-heading"
        back={back}
        title={run.agent_name ?? run.model}
        description={`${run.dataset_name} · ${run.mode === "agent" ? run.model : modeLabel[run.dataset_kind].baseline.toLowerCase()} · ${formatDateTime(run.created_at)}`}
      >
        <div className="studio-scoring-run-actions flex flex-wrap gap-2">
          {active && (
            <Button
              className="studio-scoring-run-stop"
              variant="secondary"
              disabled={s.busy}
              onClick={s.stop}
            >
              <CircleStop /> Stop
            </Button>
          )}
          {resumable && (
            <Button className="studio-scoring-run-resume" disabled={s.busy} onClick={s.resume}>
              <Play /> Resume
            </Button>
          )}
          {graded > 0 &&
            ([["xlsx", "Excel"], ["md", "Markdown"]] as const).map(([format, label]) => (
              <Button
                key={format}
                className="studio-scoring-report-download"
                variant="secondary"
                aria-label={`Download ${label} report`}
                disabled={s.busy}
                onClick={() => s.download(format)}
              >
                <Download /> {label}
              </Button>
            ))}
        </div>
      </PageHeading>

      {s.loadError && <ErrorNotice message={s.loadError} onRetry={s.reload} />}
      {s.actionError && <ErrorNotice message={s.actionError} />}

      <section
        aria-label="Run summary"
        className={cn(cardVariants(), "studio-scoring-run-summary grid gap-5 px-6 py-5")}
      >
        <div className="studio-scoring-progress grid gap-2" role="status">
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <StatusBadge status={run.status} />
            <span className="tabular-nums">
              {graded + error} of {total} test cases finished
            </span>
            {run.resume_at && (
              <span className="studio-scoring-run-resume-at text-muted-foreground">
                Resumes {formatDateTime(run.resume_at)}
              </span>
            )}
          </div>
          {active && (
            <div className="studio-scoring-progress-bar h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-[width]"
                style={{ width: `${(100 * (graded + error)) / total}%` }}
              />
            </div>
          )}
          {run.error && (
            <p className="studio-scoring-run-error text-sm break-words text-muted-foreground">
              {run.error}
            </p>
          )}
        </div>
        <dl className="studio-scoring-run-metrics flex flex-wrap gap-x-10 gap-y-4">
          {[
            ["Passed", passed],
            ["Failed", failed],
            ...(error > 0 ? [["Error", error]] : []),
            ...(run.dataset_kind === "shopping"
              ? [
                  ["Success", formatPercent(run.metrics.ex)],
                  ["Rule score", formatPercent(run.metrics.rule_score)],
                ]
              : run.dataset_kind === "answer"
                ? [["Correct", formatPercent(run.metrics.ex)]]
                : [
                    ["EX", formatPercent(run.metrics.ex)],
                    ["Soft F1", formatPercent(run.metrics.soft_f1)],
                    // Không đo tốc độ SQL trên database của người dùng.
                    ...(evaluation ? [] : [["R-VES", run.metrics.r_ves?.toFixed(1) ?? "—"]]),
                  ]),
            ["Tokens", formatTokens(run.metrics.input_tokens + run.metrics.output_tokens)],
            ["Cost", formatUsd(run.metrics.cost_usd)],
          ].map(([label, value]) => (
            <div key={label} className="studio-scoring-stat">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="studio-display mt-1 text-2xl font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {run.mode === "agent" && (
        <AgentSettings
          config={agentConfig ?? null}
          evaluation={evaluation ?? null}
          provider={run.provider}
        />
      )}

      <CaseBrowser
        kind={run.dataset_kind}
        rows={results.map((result) => ({ ...result.case, status: result.status, result }))}
        onOpen={(row) => row.result && setOpen({ caseId: row.id, resultId: row.result.id })}
      />
      {open && <CaseDetailDialog {...open} onClose={() => setOpen(null)} />}
    </>
  );
};
