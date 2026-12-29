import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { agentListApi, scoringRunCreateApi, scoringRunStopApi } from "~/lib/agent-api";
import { labelsOf, withLabels } from "~/lib/labels";
import type { AgentProfileModel } from "~/types";

import { errorMessage, useDatasetCases, useDatasets } from "../hook";
import type { CaseRowModel } from "../type";
import type { AgentOptionModel } from "./type";

/** Nhiều lượt trả lời hơn mức này thì hỏi lại, vì mỗi lượt là nhiều lần gọi LLM. */
const CONFIRM_ABOVE = 20;
/** Bằng số run server chạy cùng lúc. */
export const MAX_AGENTS = 4;

/** `size` câu đầu, chia đều cho các loại câu và xen kẽ nhau. */
const sampleIds = (rows: CaseRowModel[], size: number): string[] => {
  const groups = [...new Set(rows.map((row) => row.db_id))].map((name) =>
    rows.filter((row) => row.db_id === name),
  );
  const perGroup = Math.ceil(size / Math.max(groups.length, 1));
  return Array.from({ length: perGroup }, (_, index) =>
    groups.flatMap((group) => group[index]?.id ?? []),
  )
    .flat()
    .slice(0, size);
};

export const useScoringNew = () => {
  const router = useRouter();
  const { config } = useStudioConfig();
  const { datasets, dataset, setDatasetId, error: datasetError, reload: reloadDatasets } =
    useDatasets();
  const cases = useDatasetCases(dataset?.id ?? null);
  const [agents, setAgents] = useState<AgentProfileModel[] | null>(null);
  const [agentError, setAgentError] = useState<string | null>(null);
  const [agentIds, setAgentIds] = useState<string[]>([]);
  const [labelIds, setLabelIds] = useState<string[]>([]);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [confirmIds, setConfirmIds] = useState<string[] | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    agentListApi(controller.signal)
      .then(setAgents)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setAgentError(errorMessage(err));
      });
    return () => controller.abort();
  }, []);

  const toOption = (agent: AgentProfileModel): AgentOptionModel => {
    const provider = config?.providers.find(({ name }) => name === agent.provider);
    let unavailable: string | null = null;
    if (agent.provider === "custom") unavailable = "External LLMs cannot be scored";
    else if (provider && !provider.configured) unavailable = "No API key on the server";
    return { agent, model: agent.model || (provider?.default_model ?? ""), unavailable };
  };

  const blocked =
    !cases.rows || cases.databaseError !== null || starting || agentIds.length === 0;

  const start = async (caseIds: string[]) => {
    // Theo thứ tự đã chọn, để cột ở trang so sánh cũng theo thứ tự đó.
    const chosen = agentIds.flatMap((id) => agents?.find((agent) => agent.id === id) ?? []);
    if (!dataset || chosen.length === 0) return;
    setStartError(null);
    setStarting(true);
    const runIds: string[] = [];
    try {
      for (const agent of chosen) {
        const run = await scoringRunCreateApi({
          dataset_id: dataset.id,
          case_ids: caseIds,
          mode: "agent",
          provider: agent.provider,
          model: agent.model,
          agent_id: agent.id,
        });
        runIds.push(run.id);
      }
      // giữ `starting` để không bấm chạy hai lần
      router.push(
        runIds.length > 1 ? `/scoring/compare?runs=${runIds.join(",")}` : `/scoring/${runIds[0]}`,
      );
    } catch (err) {
      // Thiếu một agent thì không so được: dừng các run đã tạo để không tốn hạn mức.
      await Promise.allSettled(runIds.map((id) => scoringRunStopApi(id)));
      setStartError(`${chosen[runIds.length].name}: ${errorMessage(err)}`);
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

    agentOptions: agents && withLabels(agents, labelIds).map(toOption),
    agentError,
    agentIds,
    toggleAgent: (id: string) =>
      setAgentIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
      ),
    labels: labelsOf(agents ?? []),
    labelIds,
    setLabelIds,

    selected,
    setSelected: (ids: string[]) => setSelected(new Set(ids)),
    sample: (size: number) => setSelected(new Set(sampleIds(cases.rows ?? [], size))),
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
      if (ids.length * agentIds.length > CONFIRM_ABOVE) setConfirmIds(ids);
      else void start(ids);
    },
    confirmIds,
    confirmRun: () => void start(confirmIds ?? []),
    cancelRun: () => setConfirmIds(null),
  };
};
