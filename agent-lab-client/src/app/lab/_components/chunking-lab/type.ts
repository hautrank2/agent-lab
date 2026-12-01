import type { AgentChunkInfoModel, AgentConfigModel } from "~/types";

export type ChunkingLabProps = {
  config: AgentConfigModel | null;
};

export type UseChunkingLabProps = ChunkingLabProps & {};

/** Chunk kèm độ dài phần lặp lại từ chunk trước (để tô màu overlap). */
export type ChunkPreviewItemModel = AgentChunkInfoModel & {
  overlapChars: number;
};

export type ChunkStatsModel = {
  count: number;
  avg: number;
  min: number;
  max: number;
};
