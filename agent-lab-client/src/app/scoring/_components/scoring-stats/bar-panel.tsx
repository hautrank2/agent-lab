import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import type { BarPanelProps } from "./type";

/**
 * Một chỉ số, mỗi agent một thanh. Mọi thanh cùng màu vì tên agent đã ghi ngay trên thanh.
 */
export const BarPanel = ({ title, note, rows, max }: BarPanelProps) => {
  const top = max ?? Math.max(...rows.map(({ value }) => value ?? 0));
  return (
    <section
      aria-label={title}
      className={cn(
        cardVariants(),
        "studio-scoring-bar-panel grid min-w-0 content-start gap-4 p-5",
      )}
    >
      <div className="grid gap-0.5">
        <h3 className="font-semibold first-letter:uppercase">{title}</h3>
        <p className="text-xs text-muted-foreground">{note}</p>
      </div>
      <ul className="grid gap-3">
        {rows.map((row) => (
          <li
            key={row.key}
            className="group grid gap-1.5 text-sm"
            title={[`${row.name} · ${row.model}`, row.text, row.detail].filter(Boolean).join("\n")}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 truncate">{row.name}</span>
              <span className="shrink-0 font-semibold tabular-nums">
                {row.text}
                {row.detail && (
                  <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                    {row.detail}
                  </span>
                )}
              </span>
            </div>
            <div className="h-2.5 bg-muted" aria-hidden>
              <div
                className="h-full rounded-r-[4px] bg-primary transition-opacity group-hover:opacity-75"
                style={{ width: `${top > 0 ? (100 * (row.value ?? 0)) / top : 0}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
