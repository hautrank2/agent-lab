import Link from "next/link";

import { formatDateTime } from "~/lib/format";

import { formatPercent, formatTokens, formatUsd } from "../format";
import { StatusBadge } from "../status-badge";
import type { RunTableProps } from "./type";

/** Danh sách lần chạy, bấm vào để mở trang `/scoring/:id`. */
export const RunTable = ({ runs }: RunTableProps) => (
  <div className="studio-scoring-history relative min-h-0 max-h-[70dvh] overflow-auto lg:max-h-none">
    <table className="w-full min-w-[60rem] text-left text-sm">
      <caption className="sr-only">Past scoring runs</caption>
      <thead className="sticky top-0 z-10 bg-muted text-xs [&_th]:shadow-[inset_0_-1px_0_var(--border)] text-muted-foreground">
        <tr>
          <th scope="col" className="px-4 py-3 font-medium">Started</th>
          <th scope="col" className="px-3 py-3 font-medium">Source</th>
          <th scope="col" className="px-3 py-3 font-medium">Model</th>
          <th scope="col" className="px-3 py-3 font-medium">Status</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Passed</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Score</th>
          <th scope="col" className="px-3 py-3 text-right font-medium" title="Soft F1 for SQL, rule score for shopping">Partial</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">R-VES</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Tokens</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Cost</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {runs.map((run) => {
          const { total, passed, failed, error } = run.totals;
          return (
            <tr key={run.id} data-run-id={run.id} className="studio-scoring-run-row relative align-top hover:bg-muted/30">
              <td className="px-4 py-3">
                <Link
                  href={`/scoring/${run.id}`}
                  className="studio-scoring-run-link after:absolute after:inset-0 font-medium whitespace-nowrap hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {formatDateTime(run.created_at)}
                </Link>
              </td>
              <td className="studio-scoring-run-dataset px-3 py-3">{run.dataset_name}</td>
              <td className="studio-scoring-run-model px-3 py-3">
                <p>{run.model}</p>
                <p className="text-xs text-muted-foreground">
                  {run.provider} · {run.mode === "agent" ? `agent: ${run.agent_name}` : "baseline"}
                </p>
              </td>
              <td className="studio-scoring-run-status max-w-60 px-3 py-3 [&_svg]:animate-none">
                {/* Trạng thái chụp lúc tải trang, nên icon Running đứng yên. */}
                <StatusBadge status={run.status} />
                {run.resume_at && (
                  <p className="studio-scoring-run-resume-at mt-1 text-xs text-muted-foreground">
                    Resumes {formatDateTime(run.resume_at)}
                  </p>
                )}
                {run.error && (
                  <p className="studio-scoring-run-error mt-1 text-xs break-words text-muted-foreground">{run.error}</p>
                )}
              </td>
              <td className="studio-scoring-run-passed px-3 py-3 text-right tabular-nums">
                {passed} / {passed + failed}
                <p className="text-xs text-muted-foreground">
                  of {total}
                  {error > 0 && ` · ${error} error${error === 1 ? "" : "s"}`}
                </p>
              </td>
              <td className="studio-scoring-run-ex px-3 py-3 text-right font-semibold tabular-nums">
                {formatPercent(run.metrics.ex)}
              </td>
              <td className="studio-scoring-run-soft-f1 px-3 py-3 text-right tabular-nums">
                {formatPercent(run.metrics.soft_f1 ?? run.metrics.rule_score)}
              </td>
              <td className="studio-scoring-run-r-ves px-3 py-3 text-right tabular-nums">
                {run.metrics.r_ves?.toFixed(1) ?? "—"}
              </td>
              <td className="studio-scoring-run-tokens px-3 py-3 text-right tabular-nums">
                {formatTokens(run.metrics.input_tokens + run.metrics.output_tokens)}
              </td>
              <td className="studio-scoring-run-cost px-4 py-3 text-right tabular-nums">
                {formatUsd(run.metrics.cost_usd)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
