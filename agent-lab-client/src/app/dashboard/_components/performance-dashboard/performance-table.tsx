import { categoryLabel, formatCount, formatDuration } from "./format";
import type { PerformanceTableProps } from "./type";

export const PerformanceTable = ({ rows, dimension }: PerformanceTableProps) => (
  <div className="studio-dashboard-table overflow-x-auto overflow-y-hidden">
    <table className="w-full min-w-[42rem] text-left text-sm lg:min-w-0">
      <caption className="sr-only">Thời gian xử lý trung bình theo model và loại nguồn</caption>
      <thead className="bg-muted/50 text-muted-foreground">
        <tr className="border-y border-border/50">
          <th scope="col" className="px-5 py-3 font-medium">Model / Provider</th>
          {dimension !== "by_model" && (
            <th scope="col" className="px-4 py-3 font-medium">
              {dimension === "by_knowledge_type" ? "Loại KB (embedding)" : "Loại data source"}
            </th>
          )}
          <th scope="col" className="px-4 py-3 text-right font-medium">Lượt / Mẫu</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Tổng TB</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">LLM + tools TB</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">KB TB</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Source TB</th>
          <th scope="col" className="px-5 py-3 text-right font-medium">Lỗi / Dừng</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/40">
        {rows.map(({ provider, model, category, stats }) => (
          <tr key={`${provider}/${model}/${category}`} className="hover:bg-muted/30">
            <th scope="row" className="max-w-64 px-5 py-4 font-medium">
              <p className="break-words">{model}</p>
              <p className="mt-1 text-xs font-normal text-muted-foreground">{provider}</p>
            </th>
            {dimension !== "by_model" && (
              <td className="px-4 py-4">
                <span className="rounded-md bg-primary/8 px-2 py-1 text-primary">
                  {categoryLabel(category)}
                </span>
              </td>
            )}
            <td className="px-4 py-4 text-right tabular-nums">
              {formatCount(stats.requests)} / {formatCount(stats.samples)}
            </td>
            <td className="px-4 py-4 text-right font-semibold tabular-nums">
              {formatDuration(stats.avg_total_ms)}
            </td>
            <td className="px-4 py-4 text-right tabular-nums">{formatDuration(stats.avg_llm_ms)}</td>
            <td className="px-4 py-4 text-right tabular-nums">
              {formatDuration(stats.avg_retrieval_ms)}
              <p className="mt-1 text-xs text-muted-foreground">{formatCount(stats.retrieval_samples)} mẫu</p>
            </td>
            <td className="px-4 py-4 text-right tabular-nums">
              {formatDuration(stats.avg_source_ms)}
              <p className="mt-1 text-xs text-muted-foreground">
                {formatCount(stats.source_samples)} mẫu · {formatCount(stats.source_errors)} lỗi
              </p>
            </td>
            <td className="px-5 py-4 text-right tabular-nums">
              {formatCount(stats.errors)} / {formatCount(stats.stopped)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
    {rows.length === 0 && (
      <p className="px-6 py-12 text-center text-sm text-muted-foreground">
        Chưa có lượt xử lý phù hợp với bộ lọc này.
      </p>
    )}
  </div>
);
