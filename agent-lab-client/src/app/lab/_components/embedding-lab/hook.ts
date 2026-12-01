import { useEffect, useRef, useState } from "react";
import { labEmbedApi } from "~/lib/agent-api";
import type { AgentEmbedKindType, AgentEmbedResultModel } from "~/types";
import type { SimilarityPairModel, UseEmbeddingLabProps } from "./type";

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

export const MAX_TEXTS = 8;

// Câu 1–3 cùng ý (khác cách diễn đạt), câu 4 khác hẳn — để thấy cosine phân biệt nghĩa.
const defaultTexts = [
  "Employees get 14 days of paid leave per year.",
  "Staff are entitled to two weeks of annual vacation.",
  "How many vacation days do I have each year?",
  "The price of gold rose sharply today.",
];

/** Cặp câu gần nhất và xa nhất (bỏ đường chéo i = j). */
const extremePairs = (
  similarity: number[][]
): { closest: SimilarityPairModel; farthest: SimilarityPairModel } | null => {
  const pairs: SimilarityPairModel[] = [];
  similarity.forEach((row, a) =>
    row.forEach((score, b) => {
      if (b > a) pairs.push({ a, b, score });
    })
  );
  if (pairs.length === 0) return null;
  const sorted = [...pairs].sort((x, y) => y.score - x.score);
  return { closest: sorted[0], farthest: sorted[sorted.length - 1] };
};

export const useEmbeddingLab = ({ embeddingModel }: UseEmbeddingLabProps) => {
  const [texts, setTexts] = useState<string[]>(defaultTexts);
  const [kind, setKind] = useState<AgentEmbedKindType>("query");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AgentEmbedResultModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const updateText = (index: number, value: string) => {
    setTexts((prev) => prev.map((text, i) => (i === index ? value : text)));
  };

  const addText = () => {
    setTexts((prev) => (prev.length < MAX_TEXTS ? [...prev, ""] : prev));
  };

  const removeText = (index: number) => {
    setTexts((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const canRun = texts.every((text) => text.trim().length > 0);

  const run = async () => {
    if (!canRun) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      setResult(await labEmbedApi({ texts, model: embeddingModel, kind }, controller.signal));
    } catch (err) {
      if (!controller.signal.aborted) setError(errorMessage(err));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  const pairs = result ? extremePairs(result.similarity) : null;
  // Thang màu của ma trận trải từ cặp xa nhất tới cặp gần nhất trong chính bảng này.
  const low = pairs?.farthest.score ?? 0;
  const high = pairs?.closest.score ?? 1;

  return {
    low,
    high,
    texts,
    updateText,
    addText,
    removeText,
    kind,
    setKind,
    canRun,
    loading,
    result,
    error,
    run,
    pairs,
  };
};
