import type { AgentLabelRefModel, AgentProfileModel } from "~/types";

/** Các label đang có trên danh sách agent, theo tên. */
export const labelsOf = (agents: AgentProfileModel[]): AgentLabelRefModel[] => {
  const byId = new Map(agents.flatMap((a) => a.labels ?? []).map((label) => [label.id, label]));
  return [...byId.values()].sort((a, b) => a.title.localeCompare(b.title));
};

/** Agent có đủ mọi label đã chọn. */
export const withLabels = (agents: AgentProfileModel[], ids: string[]): AgentProfileModel[] =>
  agents.filter((agent) => ids.every((id) => agent.label_ids?.includes(id)));
