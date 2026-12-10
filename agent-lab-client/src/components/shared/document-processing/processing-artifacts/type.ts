import type { AgentDocumentModel, AgentIngestionStepModel } from "~/types";

export type ProcessingArtifactsProps = {
  doc: AgentDocumentModel;
  step: AgentIngestionStepModel;
};
export type UseProcessingArtifactsProps = ProcessingArtifactsProps;
