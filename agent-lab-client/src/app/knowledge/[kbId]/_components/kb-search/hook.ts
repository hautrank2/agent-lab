import { useEffect, useRef, useState } from "react";
import { kbSearchApi } from "~/lib/agent-api";
import type { AgentRetrievalModel } from "~/types";
import type { UseKbSearchProps } from "./type";

export const useKbSearch = ({ kbId }: UseKbSearchProps) => {
  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(5);
  const [minScore, setMinScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AgentRetrievalModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  useEffect(() => () => controllerRef.current?.abort(), []);

  const search = async () => {
    const text = query.trim();
    if (!text) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      setResult(
        await kbSearchApi(kbId, { query: text, top_k: topK, min_score: minScore }, controller.signal)
      );
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Unknown error");
      }
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return { query, setQuery, topK, setTopK, minScore, setMinScore, loading, result, error, search };
};
