import { useEffect, useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { driveListApi } from "~/lib/agent-api";
import type { AgentDriveModel, AgentOwnerScopeType } from "~/types";

export const useDriveList = () => {
  const { config } = useStudioConfig();
  const enabled = config?.drives_enabled ?? false;
  const [items, setItems] = useState<AgentDriveModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<AgentOwnerScopeType>("mine");

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    driveListApi(controller.signal, scope)
      .then(setItems)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, [enabled, scope]);

  return {
    configLoaded: config !== null,
    enabled,
    items,
    error,
    scope,
    changeScope: (next: AgentOwnerScopeType) => {
      if (next === scope) return;
      setScope(next);
      setItems(null);
      setError(null);
    },
  };
};
