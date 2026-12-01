import { useEffect, useState } from "react";
import { labChunkPreviewApi } from "~/lib/agent-api";
import type { AgentChunkInfoModel, AgentChunkPreviewModel } from "~/types";
import type {
  ChunkPreviewItemModel,
  ChunkStatsModel,
  UseChunkingLabProps,
} from "./type";

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

const MIN_OVERLAP_MATCH = 5;

/** Độ dài đoạn đầu của `current` trùng với đoạn cuối của `previous` (phần overlap). */
const overlapLength = (previous: string, current: string, limit: number): number => {
  const longest = Math.min(previous.length, current.length, limit);
  for (let size = longest; size >= MIN_OVERLAP_MATCH; size -= 1) {
    if (previous.endsWith(current.slice(0, size))) return size;
  }
  return 0;
};

const withOverlap = (
  chunks: AgentChunkInfoModel[],
  overlap: number
): ChunkPreviewItemModel[] =>
  chunks.map((chunk, i) => {
    const previous = chunks[i - 1];
    // Overlap chỉ có giữa 2 chunk cùng trang (chunk không vắt qua trang PDF).
    const samePage = previous && previous.page === chunk.page;
    return {
      ...chunk,
      overlapChars: samePage ? overlapLength(previous.text, chunk.text, overlap) : 0,
    };
  });

const statsOf = (chunks: AgentChunkInfoModel[]): ChunkStatsModel | null => {
  if (chunks.length === 0) return null;
  const sizes = chunks.map((chunk) => chunk.n_chars);
  return {
    count: chunks.length,
    avg: Math.round(sizes.reduce((sum, n) => sum + n, 0) / sizes.length),
    min: Math.min(...sizes),
    max: Math.max(...sizes),
  };
};

export const useChunkingLab = (props: UseChunkingLabProps) => {
  const maxFileMb = props.config?.max_file_mb ?? 20;
  const [file, setFile] = useState<File | null>(null);
  const [chunkSize, setChunkSizeState] = useState(800);
  const [chunkOverlap, setChunkOverlap] = useState(150);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<AgentChunkPreviewModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Kéo thanh trượt liên tục: chờ 350ms ngừng kéo mới gọi server, request cũ bị huỷ.
  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        setPreview(
          await labChunkPreviewApi(file, chunkSize, chunkOverlap, controller.signal)
        );
      } catch (err) {
        if (!controller.signal.aborted) setError(errorMessage(err));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [file, chunkSize, chunkOverlap]);

  const setChunkSize = (next: number) => {
    setChunkSizeState(next);
    setChunkOverlap((prev) => Math.min(prev, Math.floor(next / 2)));
  };

  const handleFiles = (files: File[]) => {
    const next = files[0];
    if (!next) return;
    if (next.size > maxFileMb * 1024 * 1024) {
      setError(`File is larger than ${maxFileMb}MB`);
      return;
    }
    setPreview(null);
    setFile(next);
  };

  const chunks = preview ? withOverlap(preview.chunks, preview.chunk_overlap) : [];
  const stats = preview ? statsOf(preview.chunks) : null;

  return {
    file,
    handleFiles,
    chunkSize,
    setChunkSize,
    chunkOverlap,
    setChunkOverlap,
    loading,
    preview,
    chunks,
    stats,
    error,
  };
};
