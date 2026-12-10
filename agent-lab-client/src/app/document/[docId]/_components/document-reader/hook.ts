import { useEffect, useState } from "react";
import {
  documentChunksApi,
  documentGetApi,
  documentReaderApi,
  documentVectorsApi,
} from "~/lib/agent-api";
import type {
  AgentDocumentChunksModel,
  AgentDocumentModel,
  AgentDocumentReaderModel,
  AgentDocumentVectorsModel,
} from "~/types";
import type {
  ChunkNeighborType,
  ReaderPageType,
  UseDocumentReaderProps,
  VectorStatsType,
} from "./type";

/** Số chunk gần nghĩa nhất hiện trong sidebar. */
const NEIGHBOR_COUNT = 5;

const dot = (a: number[], b: number[]) =>
  a.reduce((sum, value, i) => sum + value * (b[i] ?? 0), 0);

export const useDocumentReader = ({ docId }: UseDocumentReaderProps) => {
  const [doc, setDoc] = useState<AgentDocumentModel | null>(null);
  const [chunksData, setChunksData] = useState<AgentDocumentChunksModel | null>(
    null
  );
  const [reader, setReader] = useState<AgentDocumentReaderModel | null>(null);
  const [vectors, setVectors] = useState<AgentDocumentVectorsModel | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = async () => {
      try {
        const nextDoc = await documentGetApi(docId, controller.signal);
        if (controller.signal.aborted) return;
        setDoc(nextDoc);
        if (nextDoc.status === "queued" || nextDoc.status === "processing") {
          timer = setTimeout(load, 1000);
          return;
        }
        if (nextDoc.status === "error") return;
        const [nextChunks, nextReader, nextVectors] = await Promise.all([
          documentChunksApi(docId, controller.signal),
          documentReaderApi(docId, controller.signal),
          documentVectorsApi(docId, controller.signal),
        ]);
        if (controller.signal.aborted) return;
        setChunksData(nextChunks);
        setReader(nextReader);
        setVectors(nextVectors);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      }
    };

    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [docId]);

  // Esc bỏ chọn vùng.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const chunks = chunksData?.chunks ?? [];
  const isSheet = doc?.ext === ".xlsx";

  // Cắt text của mỗi section tại mọi điểm đầu / cuối chunk → các đoạn đồng nhất.
  const pages: ReaderPageType[] = (reader?.sections ?? []).map(
    (section, i) => {
      const cuts = new Set([0, section.text.length]);
      section.spans.forEach((span) => {
        cuts.add(span.start);
        cuts.add(span.end);
      });
      const points = [...cuts].sort((a, b) => a - b);

      return {
        key: `${section.page ?? "file"}-${i}`,
        label: section.page
          ? `${isSheet ? "Sheet" : "Page"} ${section.page}`
          : null,
        segments: points.slice(0, -1).map((start, k) => {
          const end = points[k + 1] ?? start;
          return {
            start,
            text: section.text.slice(start, end),
            chunks: section.spans
              .filter((span) => span.start <= start && span.end >= end)
              .map((span) => span.index),
            startsChunks: section.spans
              .filter((span) => span.start === start)
              .map((span) => span.index),
          };
        }),
      };
    }
  );

  const vectorOf = (index: number) =>
    vectors?.chunks.find((c) => c.index === index)?.vector ?? null;

  const selectedChunk =
    selected === null ? null : (chunks.find((c) => c.index === selected) ?? null);
  const selectedVector = selected === null ? null : vectorOf(selected);
  const nextChunk =
    selected === null
      ? null
      : (chunks.find((c) => c.index === selected + 1) ?? null);

  const stats: VectorStatsType | null = selectedVector
    ? {
        dim: selectedVector.length,
        norm: Math.sqrt(dot(selectedVector, selectedVector)),
        min: Math.min(...selectedVector),
        max: Math.max(...selectedVector),
        mean:
          selectedVector.reduce((sum, v) => sum + v, 0) /
          selectedVector.length,
      }
    : null;

  const neighbors: ChunkNeighborType[] = [];
  if (selectedVector) {
    chunks.forEach((chunk) => {
      const vector = vectorOf(chunk.index);
      if (chunk.index !== selected && vector) {
        neighbors.push({ chunk, score: dot(selectedVector, vector) });
      }
    });
    neighbors.sort((a, b) => b.score - a.score);
    neighbors.splice(NEIGHBOR_COUNT);
  }

  /** Chọn chunk và cuộn tới vùng của nó (từ sidebar). */
  const jumpTo = (index: number) => {
    setSelected(index);
    setCopied(false);
    document
      .querySelector(`[data-chunk-start="${index}"]`)
      ?.scrollIntoView({ block: "center", behavior: "smooth" });
  };

  /** Bấm vào vùng; vùng overlap thuộc 2 chunk — bấm lại để chuyển qua chunk kia. */
  const selectSegment = (segmentChunks: number[]) => {
    const [first, second] = segmentChunks;
    if (first === undefined) return;
    setCopied(false);
    setSelected(
      second !== undefined && selected === first ? second : first
    );
  };

  const copyVector = async () => {
    if (!selectedVector) return;
    await navigator.clipboard.writeText(JSON.stringify(selectedVector));
    setCopied(true);
  };

  return {
    doc,
    chunks,
    pages,
    unmatched: reader?.unmatched ?? [],
    vectorField: vectors?.vector_field ?? null,
    loading:
      !error &&
      (!doc || (doc.status === "ready" && (!chunksData || !reader || !vectors))),
    error,
    isSheet,
    selected,
    hovered,
    setHovered,
    selectSegment,
    jumpTo,
    clearSelection: () => setSelected(null),
    selectedChunk,
    selectedVector,
    nextChunk,
    stats,
    neighbors,
    copied,
    copyVector,
  };
};
