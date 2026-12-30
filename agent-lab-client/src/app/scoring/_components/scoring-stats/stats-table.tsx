import { formatDateTime, formatMs } from "~/lib/format";

import { formatPercent, formatTokens, formatUsd } from "../format";
import { MAX_COMPARED } from "./hook";
import { agentName, summarize } from "./summary";
import type { StatsTableProps } from "./type";

/** Mỗi dòng một agent + model, gộp mọi run; tick để đưa vào phần so sánh. */
export const StatsTable = ({ agents, selected, onToggle }: StatsTableProps) => (
  <div className="studio-scoring-stats-table relative max-h-96 overflow-auto">
    <table className="w-full min-w-[56rem] text-left text-sm">
      <caption className="sr-only">Results of every agent over all its runs</caption>
      <thead className="sticky top-0 z-10 bg-muted text-xs text-muted-foreground [&_th]:shadow-[inset_0_-1px_0_var(--border)]">
        <tr>
          <th scope="col" className="w-10 py-3 pl-4">
            <span className="sr-only">Compare</span>
          </th>
          <th scope="col" className="px-4 py-3 font-medium">Agent</th>
          <th scope="col" className="px-3 py-3 font-medium">Last run</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Runs</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Questions</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Success</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Rule score</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Time / question</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Tokens / question</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Est. cost / question</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {agents.map((agent) => {
          const total = summarize(agent.results);
          const checked = selected.includes(agent.key);
          const name = agentName(agent);
          return (
            <tr key={agent.key} className="studio-scoring-stats-row align-top hover:bg-muted/30">
              <td className="py-3 pl-4">
                <input
                  type="checkbox"
                  className="mt-0.5 block size-4 accent-primary"
                  aria-label={`Compare ${name}, ${agent.model}`}
                  checked={checked}
                  disabled={!checked && selected.length >= MAX_COMPARED}
                  onChange={() => onToggle(agent.key)}
                />
              </td>
              <td className="max-w-64 min-w-48 px-4 py-3">
                <p className="font-medium break-words">{name}</p>
                <p className="text-xs break-words text-muted-foreground">
                  {agent.provider} · {agent.model}
                </p>
              </td>
              <td className="px-3 py-3 whitespace-nowrap">{formatDateTime(agent.last_run_at)}</td>
              <td className="px-3 py-3 text-right tabular-nums">{agent.n_runs}</td>
              <td className="px-3 py-3 text-right tabular-nums">{total.n}</td>
              <td className="px-3 py-3 text-right font-semibold tabular-nums">
                {formatPercent(total.success)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {formatPercent(total.ruleScore)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {total.averageMs === null ? "—" : formatMs(total.averageMs)}
              </td>
              <td className="px-3 py-3 text-right tabular-nums">
                {total.averageTokens === null
                  ? "—"
                  : formatTokens(Math.round(total.averageTokens))}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatUsd(total.averageCost)}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
