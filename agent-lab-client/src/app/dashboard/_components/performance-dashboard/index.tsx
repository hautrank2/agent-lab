"use client";

import {
  Activity, Bot, ChartNoAxesCombined, CircleAlert, Clock3,
  Database, Download, Library, RefreshCw, Timer, Zap,
} from "lucide-react";
import Link from "next/link";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";

import { formatCount, formatDuration } from "./format";
import { usePerformanceDashboard } from "./hook";
import { PerformanceTable } from "./performance-table";

export const PerformanceDashboard = () => {
  const {
    days, model, dimension, setDimension, data, models, loading, error,
    changeDays, changeModel, refresh, exportCsv, rankedModels, maxLatency,
  } = usePerformanceDashboard();
  const summary = data?.summary;
  const cards = [
    { label: "Thời gian xử lý TB", value: formatDuration(summary?.avg_total_ms),
      detail: `${formatCount(summary?.samples)} lượt có đủ thời gian`, icon: Timer },
    { label: "Tổng lượt xử lý", value: formatCount(summary?.requests),
      detail: `${formatCount(summary?.completed)} hoàn tất · ${formatCount(summary?.errors)} lỗi · ${formatCount(summary?.stopped)} dừng`, icon: Activity },
    { label: "Tổng knowledge base", value: formatCount(data?.knowledge_bases),
      detail: "Kho tài liệu trong hệ thống", icon: Library },
    { label: "Tổng data source", value: formatCount(data?.data_sources),
      detail: "Nguồn dữ liệu trong hệ thống", icon: Database },
  ];

  return (
    <>
      <PageHeading
        title="Hiệu suất Agent"
        description="Theo dõi thời gian xử lý và so sánh hiệu suất model trên từng loại nguồn dữ liệu."
      >
        <Button variant="outline" onClick={exportCsv} disabled={loading || !data}>
          <Download className="size-4" /> Xuất CSV
        </Button>
        <Button variant="outline" onClick={refresh} disabled={loading}>
          <RefreshCw className={cn("size-4", loading && "animate-spin")} /> Làm mới
        </Button>
      </PageHeading>

      <section className="studio-dashboard-filters flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border/50 bg-card/50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-2 text-sm font-medium">
            <Clock3 className="size-4 text-muted-foreground" /> Khoảng thời gian
          </span>
          <Select value={days} onValueChange={changeDays}>
            <SelectTrigger aria-label="Khoảng thời gian"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="7">7 ngày qua</SelectItem>
              <SelectItem value="30">30 ngày qua</SelectItem>
              <SelectItem value="90">90 ngày qua</SelectItem>
              <SelectItem value="0">Toàn bộ thời gian</SelectItem>
            </SelectContent>
          </Select>
          <Select value={model || "all"} onValueChange={changeModel}>
            <SelectTrigger aria-label="Lọc model" className="max-w-80"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tất cả model</SelectItem>
              {model && !models.includes(model) && <SelectItem value={model}>{model}</SelectItem>}
              {models.map((name) => <SelectItem key={name} value={name}>{name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground" role="status">
          {loading ? "Đang cập nhật…" : data
            ? `Cập nhật ${new Date(data.generated_at).toLocaleTimeString("vi-VN")} · Dữ liệu Q&A`
            : "Chưa tải được dữ liệu"}
        </p>
      </section>

      {error && (
        <div role="alert" className="studio-dashboard-error flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          <CircleAlert className="size-5 shrink-0" />
          <span className="flex-1">Không thể tải dashboard: {error}</span>
          <Button variant="outline" onClick={refresh} disabled={loading}>Thử lại</Button>
        </div>
      )}

      <div className={cn("grid min-w-0 grid-cols-1 gap-6", loading && "opacity-60")} aria-busy={loading}>
        <section aria-label="Tổng quan hiệu suất" className="studio-dashboard-stats grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map(({ label, value, detail, icon: Icon }) => (
            <div key={label} className={cn(cardVariants(), "studio-dashboard-stat p-5")}>
              <div className="mb-5 flex items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">{label}</p>
                <span className="rounded-xl bg-primary/10 p-2 text-primary"><Icon className="size-4" /></span>
              </div>
              <p className="studio-display text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
            </div>
          ))}
        </section>

        <section className="studio-dashboard-comparison grid gap-4 lg:grid-cols-3">
          <div className={cn(cardVariants(), "studio-dashboard-ranking min-w-0 p-5 lg:col-span-2")}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-semibold"><ChartNoAxesCombined className="size-4 text-primary" /> So sánh model</h2>
              <span className="text-xs text-muted-foreground">Thời gian TB · thấp hơn là nhanh hơn</span>
            </div>
            <div className="mt-6 grid gap-5">
              {rankedModels.map((row, index) => (
                <div key={`${row.provider}/${row.model}`} className="grid gap-2">
                  <div className="flex items-center justify-between gap-4 text-sm">
                    <span className="min-w-0 truncate font-medium" title={`${row.provider}/${row.model}`}>
                      {row.model} <span className="ml-1 text-xs font-normal text-muted-foreground">{row.provider}</span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">{formatDuration(row.stats.avg_total_ms)}</span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${row.model}: ${formatDuration(row.stats.avg_total_ms)}`}>
                    <div className={cn("h-full rounded-full", index === 0 ? "bg-primary" : "bg-primary/45")}
                      style={{ width: `${Math.max(1, ((row.stats.avg_total_ms ?? 0) / maxLatency) * 100)}%` }} />
                  </div>
                  <p className="text-xs text-muted-foreground">{formatCount(row.stats.samples)} mẫu thời gian</p>
                </div>
              ))}
              {rankedModels.length === 0 && (
                <div className="grid justify-items-center gap-3 py-8 text-center">
                  <Bot className="size-8 text-muted-foreground/60" />
                  <p className="text-sm text-muted-foreground">Chưa có lượt Q&A hoàn tất với đủ số đo.</p>
                  <Button asChild variant="outline" size="sm"><Link href="/qa">Mở Q&A</Link></Button>
                </div>
              )}
            </div>
          </div>

          <div className={cn(cardVariants(), "studio-dashboard-breakdown grid min-w-0 content-start gap-5 p-5")}>
            <h2 className="flex items-center gap-2 font-semibold"><Zap className="size-4 text-primary" /> Thời gian theo tác vụ</h2>
            {[
              { label: "LLM + vòng gọi tools", value: summary?.avg_llm_ms, count: summary?.samples },
              { label: "Truy xuất knowledge base", value: summary?.avg_retrieval_ms, count: summary?.retrieval_samples },
              { label: "Truy vấn data source", value: summary?.avg_source_ms, count: summary?.source_samples },
            ].map((item) => (
              <div key={item.label} className="flex items-center justify-between gap-3 border-b border-border/40 pb-4 last:border-0 last:pb-0">
                <div><p className="text-sm">{item.label}</p><p className="mt-1 text-xs text-muted-foreground">{formatCount(item.count)} mẫu hợp lệ</p></div>
                <span className="shrink-0 text-lg font-semibold tabular-nums">{formatDuration(item.value)}</span>
              </div>
            ))}
            <p className="text-xs leading-5 text-muted-foreground">
              {formatCount(data?.agents)} agent trong hệ thống. Tổng kho và nguồn là số lượng hiện tại, không phụ thuộc bộ lọc.
            </p>
          </div>
        </section>

        <section className={cn(cardVariants(), "studio-dashboard-details min-w-0 overflow-hidden")}>
          <div className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div><h2 className="font-semibold">Chi tiết hiệu suất</h2><p className="mt-1 text-sm text-muted-foreground">Trung bình từ các mẫu thực tế của từng nhóm.</p></div>
            <div className="studio-dashboard-dimensions flex flex-wrap gap-1 rounded-lg bg-muted/60 p-1" role="group" aria-label="Nhóm dữ liệu">
              {([
                ["by_model", "Theo model"],
                ["by_knowledge_type", "Knowledge base"],
                ["by_source_type", "Data source"],
              ] as const).map(([key, label]) => (
                <Button key={key} size="sm" variant={dimension === key ? "secondary" : "ghost"}
                  aria-pressed={dimension === key} onClick={() => setDimension(key)}>{label}</Button>
              ))}
            </div>
          </div>
          <PerformanceTable rows={data?.[dimension] ?? []} dimension={dimension} />
        </section>
      </div>

      <aside className="studio-dashboard-methodology rounded-xl border border-border/50 bg-muted/20 p-4 text-xs leading-6 text-muted-foreground">
        <p className="text-sm font-medium text-foreground">Cách đọc số liệu</p>
        <p>Tổng TB = truy xuất KB + LLM (đã bao gồm vòng gọi tools). Source TB là thời gian mỗi truy vấn thành công, không cộng thêm vào Tổng TB. Các giá trị trung bình chỉ dùng mẫu hợp lệ; lượt lỗi và dừng được đếm riêng.</p>
        <p>Loại knowledge base được phân theo model embedding; khi truy xuất nhiều loại cùng lúc, hiển thị tổ hợp vì hệ thống đo chung thời gian truy xuất. Một lượt có thể truy vấn nhiều loại data source, nên không cộng số lượt giữa các nhóm.</p>
        <p>Phạm vi: lịch sử Q&A đã lưu; Ask API không lưu lịch sử nên chưa có trong thống kê. Dấu “—” nghĩa là chưa có mẫu. Khoảng thời gian tính lùi từ lúc cập nhật.</p>
      </aside>
    </>
  );
};
