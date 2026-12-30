import type { AgentScoringStatsModel, AgentScoringStatsResultModel } from "~/types";

export type StatsScopeType = "shared" | "all";

/** Điểm tính trên một nhóm câu; null khi không có số liệu. */
export type StatsSummaryModel = {
  n: number;
  passed: number;
  /** Phần trăm. */
  success: number | null;
  /** Phần trăm. */
  ruleScore: number | null;
  averageMs: number | null;
  averageTokens: number | null;
  averageCost: number | null;
};

export type StatsEntryModel = {
  agent: AgentScoringStatsModel;
  name: string;
  /** Các câu dùng để so, theo phạm vi đang chọn. */
  results: AgentScoringStatsResultModel[];
  summary: StatsSummaryModel;
};

export type StatsTableProps = {
  agents: AgentScoringStatsModel[];
  selected: string[];
  onToggle: (key: string) => void;
};

export type BarRowModel = {
  key: string;
  name: string;
  model: string;
  value: number | null;
  text: string;
  /** Cỡ mẫu hoặc cách tính, hiện khi rê chuột và cạnh số. */
  detail?: string;
};

export type BarPanelProps = {
  title: string;
  note: string;
  rows: BarRowModel[];
  /** Giá trị ứng với thanh đầy; không có thì lấy số lớn nhất. */
  max?: number;
};

export type HeadToHeadProps = {
  left: StatsEntryModel;
  right: StatsEntryModel;
};
