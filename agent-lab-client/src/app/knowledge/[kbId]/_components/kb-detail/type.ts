import type { AgentDocumentModel, AgentKnowledgeBaseModel } from "~/types";

export type KbDetailProps = {
  kbId: string;
};

export type UseKbDetailProps = KbDetailProps & {};

export type DocumentRowProps = {
  doc: AgentDocumentModel;
  kb: AgentKnowledgeBaseModel;
  busy: boolean;
  onView: () => void;
  onViewProcessing: () => void;
  onReindex: () => void;
  onSync: () => void;
  onDelete: () => void;
};
