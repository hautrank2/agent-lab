import type {
  AgentDocumentModel,
  AgentIngestionStepModel,
} from "~/types";

export type DocumentProcessingProps = { doc: AgentDocumentModel; };
export type UseDocumentProcessingProps = DocumentProcessingProps;
export type ProcessingSelectionType = {
  runId: string | null;
  stepId: AgentIngestionStepModel["id"];
};
