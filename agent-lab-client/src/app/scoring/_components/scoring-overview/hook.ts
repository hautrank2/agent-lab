import { useEffect, useState } from "react";

import { scoringRunListApi } from "~/lib/agent-api";
import type { AgentScoringRunModel } from "~/types";

import { errorMessage, useDatasetCases, useDatasets } from "../hook";

const useRunList = () => {
  const [runs, setRuns] = useState<AgentScoringRunModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    scoringRunListApi(controller.signal)
      .then((next) => {
        setRuns(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setReloading(false);
      });
    return () => controller.abort();
  }, [version]);

  return {
    runs,
    error,
    /** Chỉ là lần tải lại do người dùng bấm, không tính lần tải đầu. */
    reloading,
    reload: () => {
      setReloading(true);
      setVersion((v) => v + 1);
    },
  };
};

/** Dữ liệu của cả hai tab. Trang chỉ xem nên không tự hỏi lại server; nút Reload tải lại tab đang mở. */
export const useScoringOverview = () => {
  const [tab, setTab] = useState("runs");
  const runList = useRunList();
  const datasetList = useDatasets();
  const cases = useDatasetCases(
    tab === "datasets" ? (datasetList.dataset?.id ?? null) : null,
  );

  const onRuns = tab === "runs";
  return {
    tab,
    setTab,
    runList,
    datasetList,
    cases,
    reloading: onRuns ? runList.reloading : datasetList.reloading || cases.reloading,
    reload: () => {
      if (onRuns) return runList.reload();
      datasetList.reload();
      if (datasetList.dataset) cases.reload();
    },
  };
};
