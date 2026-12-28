import type {
  AgentProviderType,
  AgentScoringAgentConfigModel,
  AgentScoringEvaluationSnapshotModel,
} from "~/types";

export type ScoringRunProps = {
  runId: string;
};

export type AgentSettingsProps = {
  /** null = run có trước khi lưu cấu hình. */
  config: AgentScoringAgentConfigModel | null;
  /** null khi chấm bộ đề dựng sẵn. */
  evaluation: AgentScoringEvaluationSnapshotModel | null;
  provider: AgentProviderType;
};
