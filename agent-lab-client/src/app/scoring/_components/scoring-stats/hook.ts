import { useEffect, useState } from "react";

import { scoringStatsApi } from "~/lib/agent-api";
import type { AgentScoringStatsModel } from "~/types";

import { errorMessage, useDatasets } from "../hook";
import { sharedCases, statsEntries } from "./summary";
import type { StatsScopeType } from "./type";

export const MAX_COMPARED = 4;

/** Mặc định so hai agent mới chạy nhất; chưa đủ hai thì lấy thêm lần đo riêng model. */
const defaultKeys = (agents: AgentScoringStatsModel[]) =>
  [...agents]
    .sort((a, b) => Number(b.agent_id !== null) - Number(a.agent_id !== null))
    .slice(0, 2)
    .map(({ key }) => key);

export const useScoringStats = () => {
  const { datasets, dataset, setDatasetId, error: datasetError, reload: reloadDatasets } =
    useDatasets();
  const datasetId = dataset?.id ?? null;
  const [loaded, setLoaded] = useState<{
    datasetId: string;
    agents: AgentScoringStatsModel[];
  } | null>(null);
  const [choice, setChoice] = useState<string[] | null>(null);
  const [scopeChoice, setScope] = useState<StatsScopeType>("shared");
  const [error, setError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!datasetId) return;
    const controller = new AbortController();
    scoringStatsApi(datasetId, controller.signal)
      .then((agents) => {
        setLoaded({ datasetId, agents });
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setReloading(false);
      });
    return () => controller.abort();
  }, [datasetId, version]);

  // Vừa đổi bộ đề thì chưa hiện số của bộ cũ.
  const agents = loaded?.datasetId === datasetId ? loaded.agents : null;
  const selected = choice ?? defaultKeys(agents ?? []);
  const compared = selected.flatMap((key) => agents?.find((agent) => agent.key === key) ?? []);
  const shared = sharedCases(compared);
  // Không có câu chung thì chỉ còn cách xem riêng từng agent.
  const scope = shared.size === 0 ? "all" : scopeChoice;

  return {
    datasets,
    dataset,
    setDataset: (id: string) => {
      setDatasetId(id);
      setChoice(null);
    },
    agents,
    selected,
    toggle: (key: string) =>
      setChoice(
        selected.includes(key) ? selected.filter((item) => item !== key) : [...selected, key],
      ),
    entries: statsEntries(compared, shared, scope),
    nShared: shared.size,
    scope,
    setScope,
    groups: [
      ...new Set(compared.flatMap(({ results }) => results.map(({ group }) => group))),
    ].sort(),
    error: datasetError ?? error,
    reloading,
    reload: () => {
      if (datasetError) reloadDatasets();
      setReloading(true);
      setVersion((v) => v + 1);
    },
  };
};
