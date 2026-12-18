import type { AgentEmbedModel } from "~/types";

export type AgentEmbedsProps = {
  agentId: string;
};

export type UseAgentEmbedsProps = AgentEmbedsProps;

/** Giá trị form của một khoá embed; origin nhập mỗi dòng một website. */
export type EmbedDraftType = {
  name: string;
  origins_text: string;
  rate_limit_per_min: number;
  title: string;
  greeting: string;
};

export type EmbedFormProps = {
  draft: EmbedDraftType;
  isNew: boolean;
  saving: boolean;
  onChange: (patch: Partial<EmbedDraftType>) => void;
  onSubmit: () => void;
  onCancel: () => void;
};

export type EmbedRowProps = {
  embed: AgentEmbedModel;
  snippet: string;
  busy: boolean;
  copied: boolean;
  onCopy: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
};
