import { useEffect, useState } from "react";

import {
  documentFileOpenApi,
  documentProcessingDataApi,
} from "~/lib/agent-api";
import type {
  AgentProcessingArtifactKindType,
  AgentProcessingDataModel,
} from "~/types";

import type { UseProcessingArtifactsProps } from "./type";

export const useProcessingArtifacts = ({ doc, step }: UseProcessingArtifactsProps) => {
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<AgentProcessingDataModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const kind: AgentProcessingArtifactKindType =
    step.id === "extract" ? "sections" : step.id === "chunk" ? "chunks" : "vectors";
  const pending = doc.status === "queued" || doc.status === "processing";

  useEffect(() => {
    if (step.id === "read") return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      try {
        const result = await documentProcessingDataApi(doc.id, kind, offset, controller.signal);
        if (controller.signal.aborted) return;
        if (result.run_id === doc.processing_run_id) setData(result);
        setError(null);
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Could not load processing output");
      }
      if (pending && !controller.signal.aborted) timer = setTimeout(load, 1000);
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [doc.id, doc.processing_run_id, kind, offset, pending, step.id, step.status]);

  const visible = data?.offset === offset && data.run_id === doc.processing_run_id ? data : null;
  return {
    data: visible,
    error,
    offset,
    kind,
    previous: () => setOffset((value) => Math.max(0, value - 5)),
    next: () => setOffset((value) => value + 5),
    downloadError,
    downloadOriginal: () => {
      setDownloadError(null);
      documentFileOpenApi(doc.id, doc.filename, true).catch((err: unknown) => {
        setDownloadError(err instanceof Error ? err.message : "Unknown error");
      });
    },
  };
};
