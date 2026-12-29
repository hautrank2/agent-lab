import { failReasonLabel } from "../format";
import { StatusBadge } from "../status-badge";
import type { CompareTableProps } from "./type";

/** Mỗi dòng một câu hỏi, mỗi cột một agent; bấm kết quả để xem agent đã làm gì. */
export const CompareTable = ({ runs, rows, onOpen }: CompareTableProps) => (
  <div className="studio-scoring-compare-table relative max-h-[70dvh] overflow-auto">
    <table className="w-full min-w-[41rem] text-left text-sm">
      <caption className="sr-only">Result of each agent on each question</caption>
      <thead className="sticky top-0 z-10 bg-muted text-xs [&_th]:shadow-[inset_0_-1px_0_var(--border)] text-muted-foreground">
        <tr>
          <th scope="col" className="px-4 py-3 font-medium">#</th>
          <th scope="col" className="px-3 py-3 font-medium">Question</th>
          <th scope="col" className="px-3 py-3 font-medium">Task</th>
          {runs.map((run) => (
            <th key={run.id} scope="col" className="max-w-44 px-3 py-3 font-medium break-words">
              {run.agent_name ?? run.model}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {rows.map((row) => (
          <tr key={row.id} className="studio-scoring-compare-row align-top hover:bg-muted/30">
            <td className="px-4 py-3 font-mono text-xs leading-5 text-muted-foreground tabular-nums">
              {row.question_id}
            </td>
            <td className="max-w-md min-w-52 px-3 py-3">
              <p className="line-clamp-2 leading-5" title={row.question}>
                {row.question}
              </p>
            </td>
            <td className="px-3 py-3 font-mono text-xs leading-5">{row.db_id}</td>
            {row.results.map((result, index) => (
              <td key={result.id} className="px-3 py-3">
                <button
                  type="button"
                  aria-label={`Open question ${row.question_id}, ${runs[index].agent_name ?? runs[index].model}`}
                  onClick={() => onOpen(row.id, result.id)}
                  className="grid cursor-pointer justify-items-start gap-1 rounded-md text-left hover:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <StatusBadge status={result.status} />
                  {result.fail_reason && (
                    <span className="text-xs text-muted-foreground">
                      {failReasonLabel[result.fail_reason]}
                    </span>
                  )}
                </button>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    {rows.length === 0 && (
      <p className="px-4 py-12 text-center text-sm text-muted-foreground">
        No questions to show.
      </p>
    )}
  </div>
);
