import { useEffect, useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { driveListApi } from "~/lib/agent-api";
import type { AgentDriveModel } from "~/types";

export const useDriveList = () => {
  const { config } = useStudioConfig();
  const enabled = config?.drives_enabled ?? false;
  const [items, setItems] = useState<AgentDriveModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    driveListApi(controller.signal)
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
