import { useEffect, useState } from "react";
import { agentListApi, kbListApi } from "~/lib/agent-api";
import type { AgentKnowledgeBaseModel, AgentProfileModel } from "~/types";

export const useAgentList = () => {
  const [agents, setAgents] = useState<AgentProfileModel[] | null>(null);
  const [kbs, setKbs] = useState<AgentKnowledgeBaseModel[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([agentListApi(controller.signal), kbListApi(controller.signal)])
      .then(([nextAgents, nextKbs]) => {
        setAgents(nextAgents);
        setKbs(nextKbs);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, []);

  const kbNames = (ids: string[]) =>
    ids.map((id) => kbs.find((kb) => kb.id === id)?.name).filter((name): name is string => !!name);

  return { agents, error, kbNames };
};
