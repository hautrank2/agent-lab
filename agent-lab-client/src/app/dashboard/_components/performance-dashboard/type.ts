import type { AgentPerformanceRowModel } from "~/types";

export type DashboardDimensionType = "by_model" | "by_knowledge_type" | "by_source_type";

export type PerformanceTableProps = {
  rows: AgentPerformanceRowModel[];
  dimension: DashboardDimensionType;
};
