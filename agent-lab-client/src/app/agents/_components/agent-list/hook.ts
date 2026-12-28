import { useEffect, useRef, useState } from "react";
import type { ListViewMode } from "~/components/shared/view-mode-toggle";
import { agentCreateApi, agentListApi, kbListApi } from "~/lib/agent-api";
import { labelsOf, withLabels } from "~/lib/labels";
import type {
  AgentKnowledgeBaseModel,
  AgentOwnerScopeType,
  AgentProfileModel,
} from "~/types";

export const useAgentList = () => {
  const [agents, setAgents] = useState<AgentProfileModel[] | null>(null);
  const [kbs, setKbs] = useState<AgentKnowledgeBaseModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicatedAgent, setDuplicatedAgent] = useState<AgentProfileModel | null>(null);
  const duplicatePending = useRef(false);
  const [scope, setScope] = useState<AgentOwnerScopeType>("mine");
  const [viewMode, setViewMode] = useState<ListViewMode>("table");
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [managingLabels, setManagingLabels] = useState(false);
  const [version, setVersion] = useState(0); // tăng để tải lại danh sách

  useEffect(() => {
    const controller = new AbortController();
    // Tên kho lấy từ mọi người: agent có thể gắn kho của người khác.
    Promise.all([
      agentListApi(controller.signal, scope),
      kbListApi(controller.signal, "all"),
    ])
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
  }, [scope, version]);

  const kbNames = (ids: string[]) =>
    ids.map((id) => kbs.find((kb) => kb.id === id)?.name).filter((name): name is string => !!name);

  const duplicate = async (agent: AgentProfileModel) => {
    if (duplicatePending.current) return;
    duplicatePending.current = true;
    setDuplicatingId(agent.id);
    setError(null);
    setDuplicatedAgent(null);

    try {
      const existingNames = new Set(agents?.map((item) => item.name.toLowerCase()));
      let copyNumber = 1;
      let name: string;
      do {
        const suffix = copyNumber === 1 ? " (copy)" : ` (copy ${copyNumber})`;
        name = `${agent.name.slice(0, 80 - suffix.length).trimEnd()}${suffix}`;
        copyNumber += 1;
      } while (existingNames.has(name.toLowerCase()));

      const created = await agentCreateApi({
        name,
        description: agent.description,
        color: agent.color,
        icon: agent.icon ?? "",
        provider: agent.provider,
        model: agent.model,
        base_url: agent.base_url ?? "",
        system_prompt: agent.system_prompt,
        temperature: agent.temperature,
        effort: agent.effort ?? "default",
        // Label thuộc về chủ agent, nên bản sao từ người khác không mang theo.
        label_ids: agent.is_mine ? (agent.label_ids ?? []) : [],
        knowledge_base_ids: agent.knowledge_base_ids,
        data_source_ids: agent.data_source_ids ?? [],
        drive_ids: agent.drive_ids ?? [],
        top_k: agent.top_k,
        min_score: agent.min_score,
        history_turns: agent.history_turns,
        suggestions: agent.suggestions,
      });
      setAgents((current) => [created, ...(current ?? [])]);
      setDuplicatedAgent(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not duplicate agent");
    } finally {
      duplicatePending.current = false;
      setDuplicatingId(null);
    }
  };

  const labels = labelsOf(agents ?? []);
  // Label vừa bị xoá hoặc không có trong phạm vi đang xem thì không lọc theo nó.
  const activeLabelIds = labelIds.filter((id) => labels.some((label) => label.id === id));

  return {
    agents,
    visibleAgents: withLabels(agents ?? [], activeLabelIds),
    labels,
    labelIds: activeLabelIds,
    setLabelIds,
    managingLabels,
    setManagingLabels,
    reload: () => setVersion((n) => n + 1),
    error,
    kbNames,
    duplicate,
    duplicatingId,
    duplicatedAgent,
    scope,
    viewMode,
    setViewMode,
    changeScope: (next: AgentOwnerScopeType) => {
      if (next === scope) return;
      setScope(next);
      setAgents(null);
      setError(null);
    },
  };
};
