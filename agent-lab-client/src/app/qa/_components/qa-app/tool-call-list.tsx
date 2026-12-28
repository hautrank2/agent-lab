import { ChevronRight, CircleAlert, Database } from "lucide-react";
import { formatMs } from "~/lib/format";
import type { ToolCallListProps } from "./type";

const MAX_ROWS_SHOWN = 20;

const cellText = (value: unknown) => {
  if (value === null || value === undefined) return "—";
  return typeof value === "object" ? JSON.stringify(value) : String(value);
};

/**
 * Các truy vấn data source agent đã chạy (database hoặc dataset Hugging Face):
 * câu truy vấn + bảng kết quả, cùng kiểu với danh sách nguồn.
 */
export const ToolCallList = ({ calls, open }: ToolCallListProps) => (
  <details className="studio-qa-queries group/queries" open={open}>
    <summary className="w-fit cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
      <ChevronRight className="mr-1 inline size-3.5 align-[-2px] transition-transform group-open/queries:rotate-90" />
      {calls.length} {calls.every((call) => call.source_type) ? "database " : ""}
      quer{calls.length === 1 ? "y" : "ies"} ·{" "}
      {[...new Set(calls.map((call) => call.source_name))].join(", ")}
    </summary>
    <ol className="mt-2 divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 text-xs">
      {calls.map((call, index) => (
        <li key={call.id}>
          <details data-tool-call-id={call.id} className="group/query">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground [&::-webkit-details-marker]:hidden">
              <span className="w-4 shrink-0 text-right font-mono tabular-nums">{index + 1}</span>
              {call.ok ? (
                <Database className="size-3.5 shrink-0" />
              ) : (
                <CircleAlert className="size-3.5 shrink-0 text-destructive" />
              )}
              <span className="min-w-0 truncate font-mono text-foreground/80">{call.query}</span>
              <span className="ml-auto shrink-0 tabular-nums">
                {call.ok
                  ? `${call.rows.length}${call.truncated ? "+" : ""} row${call.rows.length === 1 ? "" : "s"}`
                  : "failed"}{" "}
                · {formatMs(call.elapsed_ms)}
              </span>
            </summary>
            <div className="grid gap-2 border-t border-border/60 bg-muted/20 px-3 py-2">
              <p className="text-muted-foreground">
                {call.source_name}
                {call.source_type && <span className="font-mono"> · {call.source_type}</span>}
                <span className="font-mono"> · {call.tool}</span>
              </p>
              <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded bg-[var(--studio-code)] p-2 font-mono text-[11px] leading-5">
                {call.query}
              </pre>
              {call.error && <p className="text-destructive">{call.error}</p>}
              {call.ok && call.rows.length === 0 && <p className="text-muted-foreground">No rows.</p>}
              {call.ok && call.rows.length > 0 && (
                <div className="max-h-72 overflow-auto rounded border border-border/60">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-muted">
                      <tr>
                        {call.columns.map((column) => (
                          <th key={column} className="px-2 py-1 font-mono font-medium whitespace-nowrap">
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {call.rows.slice(0, MAX_ROWS_SHOWN).map((row, rowIndex) => (
                        <tr key={rowIndex}>
                          {call.columns.map((column) => (
                            <td key={column} className="max-w-60 truncate px-2 py-1 font-mono" title={cellText(row[column])}>
                              {cellText(row[column])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {call.ok && (call.rows.length > MAX_ROWS_SHOWN || call.truncated) && (
                <p className="text-muted-foreground">
                  {call.rows.length > MAX_ROWS_SHOWN && `Showing ${MAX_ROWS_SHOWN} of ${call.rows.length} rows. `}
                  {call.truncated &&
                    // Dataset Hugging Face, find_products (và lượt search_cv cũ không có source_type) phân trang.
                    (call.source_type === "huggingface" || call.tool === "find_products" || !call.source_type
                      ? "More rows match; the agent fetches them a page at a time."
                      : "The database had more rows than the row limit.")}
                </p>
              )}
            </div>
          </details>
        </li>
      ))}
    </ol>
  </details>
);
