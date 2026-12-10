import type { AgentChunkInfoModel } from "~/types";

export type DocumentReaderProps = {
  docId: string;
};

export type UseDocumentReaderProps = DocumentReaderProps;

/** Một đoạn text liền nhau mà cùng một tập chunk phủ lên (2 chunk = vùng overlap). */
export type ReaderSegmentType = {
  start: number;
  text: string;
  /** Chunk phủ đoạn này; rỗng = không thuộc chunk nào. */
  chunks: number[];
  /** Chunk bắt đầu đúng tại đoạn này — để gắn nhãn #index. */
  startsChunks: number[];
};

/** Một "trang giấy" của trình đọc: trang PDF, sheet XLSX hoặc cả file. */
export type ReaderPageType = {
  key: string;
  label: string | null;
  segments: ReaderSegmentType[];
};

export type ChunkNeighborType = {
  chunk: AgentChunkInfoModel;
  /** Cosine similarity (= tích vô hướng vì vector đã normalize). */
  score: number;
};

export type VectorStatsType = {
  dim: number;
  norm: number;
  min: number;
  max: number;
  mean: number;
};
