import { useEffect, useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { dataSourceListApi } from "~/lib/agent-api";
import type { AgentDataSourceModel } from "~/types";

export const useDataSourceList = () => {
  const { config } = useStudioConfig();
  const enabled = config?.data_sources_enabled ?? false;
  const [items, setItems] = useState<AgentDataSourceModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    dataSourceListApi(controller.signal)
      .then(setItems)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, [enabled]);

  return { configLoaded: config !== null, enabled, items, error };
};
