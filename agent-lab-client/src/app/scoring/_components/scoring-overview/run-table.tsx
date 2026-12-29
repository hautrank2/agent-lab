import Link from "next/link";

import { formatDateTime } from "~/lib/format";

import { formatPercent, formatTokens, formatUsd } from "../format";
import { MAX_AGENTS } from "../scoring-new/hook";
import { StatusBadge } from "../status-badge";
import type { RunTableProps } from "./type";

/** Danh sách lần chạy, bấm vào để mở trang `/scoring/:id`. */
export const RunTable = ({ runs, selected, onToggle }: RunTableProps) => (
  <div className="studio-scoring-history relative min-h-0 max-h-[70dvh] overflow-auto lg:max-h-none">
    <table className="w-full min-w-[60rem] text-left text-sm">
      <caption className="sr-only">Past scoring runs</caption>
      <thead className="sticky top-0 z-10 bg-muted text-xs [&_th]:shadow-[inset_0_-1px_0_var(--border)] text-muted-foreground">
        <tr>
          <th scope="col" className="w-10 py-3 pl-4">
            <span className="sr-only">Compare</span>
          </th>
          <th scope="col" className="px-4 py-3 font-medium">Agent</th>
          <th scope="col" className="px-3 py-3 font-medium">Started</th>
          <th scope="col" className="px-3 py-3 font-medium">Status</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Passed</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Score</th>
          <th scope="col" className="px-3 py-3 text-right font-medium" title="Share of the shopper's requirements that were met">Rule score</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Tokens</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Est. cost</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {runs.map((run) => {
          const { total, passed, failed, error } = run.totals;
          return (
            <tr key={run.id} data-run-id={run.id} className="studio-scoring-run-row relative align-top hover:bg-muted/30">
              <td className="py-3 pl-4">
                <input
                  type="checkbox"
                  className="studio-scoring-run-select relative z-1 mt-0.5 block size-4 accent-primary"
                  aria-label={`Compare ${run.agent_name ?? run.model}, ${formatDateTime(run.created_at)}`}
                  checked={selected.includes(run.id)}
                  disabled={!selected.includes(run.id) && selected.length >= MAX_AGENTS}
                  onChange={() => onToggle(run.id)}
                />
              </td>
              <td className="studio-scoring-run-agent max-w-72 px-4 py-3">
                <Link
                  href={`/scoring/${run.id}`}
                  className="studio-scoring-run-link after:absolute after:inset-0 font-medium break-words hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {run.agent_name ?? "Model only"}
                </Link>
                <p className="text-xs break-words text-muted-foreground">
                  {run.provider} · {run.model}
                </p>
              </td>
              <td className="studio-scoring-run-started px-3 py-3 whitespace-nowrap">
                {formatDateTime(run.created_at)}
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
              <td className="studio-scoring-run-rule-score px-3 py-3 text-right tabular-nums">
                {formatPercent(run.metrics.rule_score)}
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
