import { formatMs } from "~/lib/format";

import type { ResultTableProps } from "./type";

const cellText = (value: unknown): string => {
  if (value === null || value === undefined) return "NULL";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

/** Vài dòng đầu của một kết quả truy vấn, để so hai bên bằng mắt. */
export const ResultTable = ({ title, table, elapsedMs, emptyText }: ResultTableProps) => (
  <section className="studio-scoring-result grid min-w-0 content-start gap-2">
    <h4 className="studio-scoring-result-heading flex items-baseline justify-between gap-2 text-xs font-medium">
      {title}
      <span className="font-normal text-muted-foreground tabular-nums">
        {table && `${table.n_rows.toLocaleString("en-US")} row${table.n_rows === 1 ? "" : "s"}`}
        {table && elapsedMs !== null && ` · ${formatMs(elapsedMs)}`}
      </span>
    </h4>
    {table && table.rows.length > 0 ? (
      <div className="studio-scoring-result-table max-h-60 overflow-auto rounded-lg border border-border/60">
        <table className="w-full text-left text-[11px]">
          <thead className="sticky top-0 bg-muted">
            <tr>
              {table.columns.map((column, index) => (
                <th key={index} className="px-2 py-1 font-mono font-medium whitespace-nowrap">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {table.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((value, index) => (
                  <td
                    key={index}
                    className="max-w-60 truncate px-2 py-1 font-mono"
                    title={cellText(value)}
                  >
                    {cellText(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="studio-scoring-result-empty rounded-lg border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
        {table ? "No rows." : emptyText}
      </p>
    )}
    {table && table.n_rows > table.rows.length && (
      <p className="studio-scoring-result-note text-xs text-muted-foreground">
        Showing the first {table.rows.length} rows.
      </p>
    )}
  </section>
);
