import { Play } from "lucide-react";
import Link from "next/link";

import { Button } from "~/components/ui/button";
import { formatMs } from "~/lib/format";

import { failReasonLabel, groupLabel } from "../format";
import { StatusBadge } from "../status-badge";
import type { CaseTableProps } from "./type";

export const CaseTable = ({
  kind,
  rows,
  filteredIds,
  selection,
  onOpen,
  rowHref,
}: CaseTableProps) => {
  const nSelected = filteredIds.filter((id) => selection?.selected.has(id)).length;
  const allSelected = nSelected > 0 && nSelected === filteredIds.length;

  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    for (const id of filteredIds) {
      if (allSelected) next.delete(id);
      else next.add(id);
    }
    selection.onSelect([...next]);
  };

  return (
    <div className="studio-scoring-cases relative min-h-0 max-h-[70dvh] overflow-auto lg:max-h-none">
      <table className="w-full min-w-[52rem] text-left text-sm">
        <caption className="sr-only">Test cases and their latest result</caption>
        <thead className="sticky top-0 z-10 bg-muted text-xs [&_th]:shadow-[inset_0_-1px_0_var(--border)] text-muted-foreground">
          <tr>
            {selection && (
              <th scope="col" className="w-10 py-3 pl-4">
                <input
                  type="checkbox"
                  className="studio-scoring-select-all block size-4 accent-primary"
                  aria-label={`Select all ${filteredIds.length} test cases`}
                  title={`Select all ${filteredIds.length} test cases`}
                  disabled={filteredIds.length === 0}
                  checked={allSelected}
                  ref={(node) => {
                    if (node) node.indeterminate = nSelected > 0 && !allSelected;
                  }}
                  onChange={toggleAll}
                />
              </th>
            )}
            <th scope="col" className="px-4 py-3 font-medium">#</th>
            <th scope="col" className="px-3 py-3 font-medium">Question</th>
            <th scope="col" className="px-3 py-3 font-medium">{groupLabel[kind].one}</th>
            <th scope="col" className="px-3 py-3 font-medium">Result</th>
            <th scope="col" className="px-4 py-3 text-right font-medium">Time</th>
            {selection && (
              <th scope="col" className="px-4 py-3">
                <span className="sr-only">Run</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/50">
          {rows.map((row) => (
            <tr key={row.id} data-question-id={row.question_id} className="studio-scoring-case-row relative hover:bg-muted/30">
              {selection && (
                <td className="py-3 pl-4 align-top">
                  <input
                    type="checkbox"
                    className="studio-scoring-case-select mt-0.5 size-4 accent-primary"
                    aria-label={`Select question ${row.question_id}`}
                    checked={selection.selected.has(row.id)}
                    onChange={() => selection.onToggle(row.id)}
                  />
                </td>
              )}
              <td className="studio-scoring-case-number px-4 py-3 align-top font-mono text-xs leading-5 text-muted-foreground tabular-nums">
                {rowHref ? (
                  // after:inset-0 phủ link lên cả dòng; nút câu hỏi nằm trên lớp phủ này.
                  <Link
                    href={rowHref(row)}
                    prefetch={false}
                    aria-label={`Open question ${row.question_id}`}
                    className="studio-scoring-case-link after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {row.question_id}
                  </Link>
                ) : (
                  row.question_id
                )}
              </td>
              <td className="max-w-xl px-3 py-3 align-top">
                <button
                  type="button"
                  onClick={() => onOpen(row)}
                  className="studio-scoring-case-question relative z-1 line-clamp-2 cursor-pointer text-left leading-5 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {row.question}
                </button>
              </td>
              <td className="studio-scoring-case-database px-3 py-3 align-top">
                <p className="font-mono text-xs leading-5">{row.db_id}</p>
                {row.difficulty && (
                  <p className="text-xs text-muted-foreground">{row.difficulty}</p>
                )}
              </td>
              <td className="studio-scoring-case-result px-3 py-3 align-top">
                <StatusBadge status={row.status} />
                {row.result?.fail_reason && (
                  <p className="studio-scoring-case-fail-reason mt-1 text-xs text-muted-foreground">
                    {failReasonLabel[row.result.fail_reason]}
                  </p>
                )}
              </td>
              <td className="studio-scoring-case-time whitespace-nowrap px-4 py-3 text-right align-top text-xs leading-5 text-muted-foreground tabular-nums">
                {row.result?.llm_ms ? formatMs(row.result.llm_ms) : "—"}
              </td>
              {selection && (
                <td className="px-4 py-3 text-right align-top">
                  <Button className="studio-scoring-case-run"
                    size="sm"
                    variant="secondary"
                    disabled={selection.disabled}
                    aria-label={`Run question ${row.question_id}`}
                    onClick={() => selection.onRun([row.id])}
                  >
                    <Play /> Run
                  </Button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="studio-scoring-cases-empty px-4 py-12 text-center text-sm text-muted-foreground">
          No test cases match these filters.
        </p>
      )}
    </div>
  );
};
