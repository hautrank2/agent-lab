import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { llmOptionValue, useLlmOptions } from "~/hooks/useLlmOptions";
import { agentListApi, scoringRunCreateApi } from "~/lib/agent-api";
import type { AgentProfileModel, AgentScoringModeType } from "~/types";

import { errorMessage, useDatasetCases, useDatasets } from "../hook";

/** Chạy nhiều câu hơn mức này thì hỏi lại, vì mỗi câu là ít nhất một lần gọi LLM. */
const CONFIRM_ABOVE = 20;
const DEFAULT_LLM = llmOptionValue("groq", "openai/gpt-oss-120b");

export const useScoringNew = () => {
  const router = useRouter();
  const { config } = useStudioConfig();
  const { options } = useLlmOptions(config);
  const { datasets, dataset, setDatasetId, error: datasetError, reload: reloadDatasets } =
    useDatasets();
  const cases = useDatasetCases(dataset?.id ?? null);
  const [agents, setAgents] = useState<AgentProfileModel[]>([]);
  const [mode, setMode] = useState<AgentScoringModeType>("baseline");
  const [llmChoice, setLlmChoice] = useState("");
  const [agentChoice, setAgentChoice] = useState("");
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    agentListApi(controller.signal)
      .then(setAgents)
      .catch(() => undefined); // không có agent thì vẫn đo được chế độ baseline
    return () => controller.abort();
  }, []);

  const llm =
    options.find((option) => option.value === (llmChoice || DEFAULT_LLM)) ??
    options[0] ??
    null;
  const agentId = agentChoice || agents[0]?.id || "";
  const blocked =
    !llm ||
    !cases.rows ||
    cases.databaseError !== null ||
    starting ||
    (mode === "agent" && !agentId);

  const start = async (ids: string[]) => {
    if (!llm || !dataset) return;
    setStartError(null);
    setStarting(true);
    try {
      const run = await scoringRunCreateApi({
        dataset_id: dataset.id,
        case_ids: ids,
        mode,
        provider: llm.provider,
        model: llm.model,
        agent_id: mode === "agent" ? agentId : null,
      });
      router.push(`/scoring/${run.id}`); // giữ `starting` để không bấm chạy hai lần
    } catch (err) {
      setStartError(errorMessage(err));
      setStarting(false);
      setConfirmIds(null);
    }
  };

  return {
    datasets,
    dataset,
    setDataset: (id: string) => {
      setDatasetId(id);
      setSelected(new Set());
    },
    datasetError,
    reloadDatasets,
    cases,

    mode,
    setMode,
    llm,
    llmOptions: options,
    setLlm: setLlmChoice,
    agents,
    agentId,
    setAgentId: setAgentChoice,

    selected,
    setSelected: (ids: string[]) => setSelected(new Set(ids)),
    toggle: (id: string) =>
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(id)) next.add(id);
        return next;
      }),

    blocked,
    starting,
    startError,
    requestRun: (ids: string[]) => {
      if (ids.length > CONFIRM_ABOVE) setConfirmIds(ids);
      else void start(ids);
    },
    confirmIds,
    confirmRun: () => void start(confirmIds ?? []),
    cancelRun: () => setConfirmIds(null),
  };
};
