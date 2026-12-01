import { createContext, useContext, useEffect, useState } from "react";
import { agentConfigApi } from "~/lib/agent-api";
import type { AgentConfigModel } from "~/types";
import type { StudioConfigContextModel } from "./type";

export const StudioConfigContext = createContext<StudioConfigContextModel>({
  config: null,
  error: null,
  loading: true,
  refresh: () => undefined,
});

/** Cấu hình server (model embedding, provider LLM, trạng thái MongoDB) — dùng chung cả studio. */
export const useStudioConfig = () => useContext(StudioConfigContext);

export const useStudioConfigProvider = (): StudioConfigContextModel => {
  const [config, setConfig] = useState<AgentConfigModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    agentConfigApi(controller.signal)
      .then((next) => {
        setConfig(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [version]);

  return {
    config,
    error,
    loading,
    refresh: () => {
      setLoading(true);
      setVersion((v) => v + 1);
    },
  };
};
