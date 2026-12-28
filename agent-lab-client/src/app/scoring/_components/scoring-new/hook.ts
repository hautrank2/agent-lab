import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { llmOptionValue, useLlmOptions } from "~/hooks/useLlmOptions";
import { agentListApi, scoringRunCreateApi } from "~/lib/agent-api";
import { labelsOf, withLabels } from "~/lib/labels";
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
    useDatasets(useSearchParams().get("source") ?? "");
  const cases = useDatasetCases(dataset?.id ?? null);
  const [agents, setAgents] = useState<AgentProfileModel[]>([]);
  const [modeChoice, setMode] = useState<AgentScoringModeType>("baseline");
  const [llmChoice, setLlmChoice] = useState("");
  const [agentChoice, setAgentChoice] = useState("");
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  // Testcase trên nguồn của mình luôn chấm bằng agent, vì model không tự đọc được nguồn.
  const fromSource = Boolean(dataset?.source_type);
  const mode = fromSource ? "agent" : modeChoice;

  useEffect(() => {
    const controller = new AbortController();
    agentListApi(controller.signal)
      .then(setAgents)
      .catch(() => undefined); // không có agent thì vẫn đo được chế độ baseline
    return () => controller.abort();
  }, []);

  const visibleAgents = withLabels(agents, labelIds);
  const agent = visibleAgents.find((item) => item.id === agentChoice) ?? visibleAgents[0] ?? null;
  const agentId = agent?.id ?? "";
  // Chưa tự chọn model thì chấm bằng đúng LLM của agent.
  const defaultModel =
    config?.providers.find((p) => p.name === agent?.provider)?.default_model ?? "";
  const agentLlm =
    mode === "agent" && agent
      ? llmOptionValue(agent.provider, agent.model || defaultModel)
      : "";
  const llm =
    options.find((option) => option.value === (llmChoice || agentLlm || DEFAULT_LLM)) ??
    options[0] ??
    null;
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

    fromSource,
    mode,
    setMode,
    llm,
    llmOptions: options,
    setLlm: setLlmChoice,
    agents: visibleAgents,
    agentId,
    setAgentId: (id: string) => {
      setAgentChoice(id);
      setLlmChoice("");
    },
    labels: labelsOf(agents),
    labelIds,
    setLabelIds,
    /** Model khác LLM của agent thì server không dùng effort của agent. */
    otherLlm: agentLlm !== "" && llm !== null && llm.value !== agentLlm,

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
