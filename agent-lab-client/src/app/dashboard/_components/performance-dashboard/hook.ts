import { useEffect, useState } from "react";

import { agentDashboardApi } from "~/lib/agent-api";
import type { AgentDashboardModel } from "~/types";

import type { DashboardDimensionType } from "./type";

export const usePerformanceDashboard = () => {
  const [days, setDays] = useState("30");
  const [model, setModel] = useState("");
  const [dimension, setDimension] = useState<DashboardDimensionType>("by_model");
  const [data, setData] = useState<AgentDashboardModel | null>(null);
  const [models, setModels] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    agentDashboardApi(days, model, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setModels(result.models);
        setError(null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(err instanceof Error ? err.message : "Không thể tải dashboard.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [days, model, revision]);

  const changeDays = (value: string) => {
    setLoading(true);
    setDays(value);
  };

  const changeModel = (value: string) => {
    setLoading(true);
    setModel(value === "all" ? "" : value);
  };

  const refresh = () => {
    setLoading(true);
    setRevision((value) => value + 1);
  };

  const exportCsv = () => {
    if (!data) return;
    const headers = [
      "Provider", "Model", "Loại", "Lượt", "Mẫu thời gian", "Tổng TB (ms)",
      "LLM + tools TB (ms)", "Mẫu KB", "KB TB (ms)", "Mẫu source",
      "Source TB (ms)", "Lỗi lượt", "Dừng", "Lỗi source",
    ];
    const lines = data[dimension].map((row) => [
      row.provider, row.model, row.category, row.stats.requests,
      row.stats.samples, row.stats.avg_total_ms, row.stats.avg_llm_ms,
      row.stats.retrieval_samples, row.stats.avg_retrieval_ms,
      row.stats.source_samples, row.stats.avg_source_ms,
      row.stats.errors, row.stats.stopped, row.stats.source_errors,
    ]);
    const csv = [headers, ...lines].map((line) => line.map((value) =>
      `"${String(value ?? "").replaceAll('"', '""')}"`,
    ).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `agent-performance-${dimension}-${days}days.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const rankedModels = [...(data?.by_model ?? [])]
    .filter((row) => row.stats.avg_total_ms !== null)
    .sort((a, b) => (a.stats.avg_total_ms ?? 0) - (b.stats.avg_total_ms ?? 0));
  const maxLatency = Math.max(1, ...rankedModels.map((row) => row.stats.avg_total_ms ?? 0));

  return {
    days, model, dimension, setDimension, data, models, loading, error,
    changeDays, changeModel, refresh, exportCsv, rankedModels, maxLatency,
  };
};
