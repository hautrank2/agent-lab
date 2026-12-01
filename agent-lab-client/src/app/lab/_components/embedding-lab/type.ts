import type { AgentConfigModel, AgentEmbeddingModelType } from "~/types";

export type EmbeddingLabProps = {
  config: AgentConfigModel | null;
  embeddingModel: AgentEmbeddingModelType;
};

export type UseEmbeddingLabProps = Pick<EmbeddingLabProps, "embeddingModel">;

export type VectorHeatmapProps = {
  vector: number[];
};

export type SimilarityPairModel = {
  a: number;
  b: number;
  score: number;
};
