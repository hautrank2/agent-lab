import { ChevronRight, CircleAlert, HardDrive } from "lucide-react";
import { formatMs } from "~/lib/format";
import type { DriveReadListProps } from "./type";

/** Các lần agent đọc Drive: file / thư mục nào, phần nào. Không hiện nội dung file. */
export const DriveReadList = ({ reads, open }: DriveReadListProps) => (
  <details className="studio-qa-drive-reads group/reads" open={open}>
    <summary className="w-fit cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
      <ChevronRight className="mr-1 inline size-3.5 align-[-2px] transition-transform group-open/reads:rotate-90" />
      {reads.length} drive read{reads.length === 1 ? "" : "s"} ·{" "}
      {[...new Set(reads.map((read) => read.drive_name))].join(", ")}
    </summary>
    <ol className="mt-2 divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 text-xs">
      {reads.map((read, index) => (
        <li
          key={read.id}
          data-drive-read-id={read.id}
          className="grid gap-1 px-3 py-1.5 text-muted-foreground"
        >
          <div className="flex items-center gap-2">
            <span className="w-4 shrink-0 text-right font-mono tabular-nums">
              {index + 1}
            </span>
            {read.ok ? (
              <HardDrive className="size-3.5 shrink-0" />
            ) : (
              <CircleAlert className="size-3.5 shrink-0 text-destructive" />
            )}
            <a
              href={read.url}
              target="_blank"
              rel="noreferrer"
              className="min-w-0 truncate text-foreground/80 hover:underline"
            >
              {read.name || read.path || read.url}
            </a>
            <span className="ml-auto shrink-0 tabular-nums">
              {read.ok ? read.detail : "failed"} · {formatMs(read.elapsed_ms)}
            </span>
          </div>
          {read.error && <p className="wrap-anywhere pl-6 text-destructive">{read.error}</p>}
          {read.items.length > 0 && (
            <p className="wrap-anywhere pl-6 font-mono">{read.items.join(", ")}</p>
          )}
        </li>
      ))}
    </ol>
  </details>
);
