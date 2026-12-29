import { useEffect, useState } from "react";

import {
  scoringCaseListApi,
  scoringDatasetListApi,
  scoringResultsApi,
} from "~/lib/agent-api";
import type {
  AgentScoringCaseListModel,
  AgentScoringDatasetModel,
  AgentScoringResultModel,
} from "~/types";

import type { CaseRowModel } from "./type";

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

/** Các bộ đề và bộ đang chọn, mặc định là `initialId` hoặc bộ đầu tiên. */
export const useDatasets = (initialId = "") => {
  const [datasets, setDatasets] = useState<AgentScoringDatasetModel[] | null>(null);
  const [choice, setChoice] = useState(initialId);
  const [error, setError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    scoringDatasetListApi(controller.signal)
      .then((next) => {
        setDatasets(next);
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
    datasets: datasets ?? [],
    loaded: datasets !== null,
    dataset: datasets?.find((item) => item.id === choice) ?? datasets?.[0] ?? null,
    setDatasetId: setChoice,
    error,
    /** Chỉ là lần tải lại do người dùng bấm, không tính lần tải đầu. */
    reloading,
    reload: () => {
      setReloading(true);
      setVersion((v) => v + 1);
    },
  };
};

/** Testcase của một bộ đề kèm kết quả mới nhất của mỗi câu. */
export const useDatasetCases = (datasetId: string | null) => {
  const [listing, setListing] = useState<AgentScoringCaseListModel | null>(null);
  const [results, setResults] = useState<AgentScoringResultModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!datasetId) return;
    const controller = new AbortController();
    Promise.all([
      scoringCaseListApi(datasetId, controller.signal),
      scoringResultsApi(datasetId, controller.signal),
    ])
      .then(([nextListing, nextResults]) => {
        setListing(nextListing);
        setResults(nextResults);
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

  // Vừa đổi bộ đề thì chưa hiện testcase của bộ cũ.
  const current = listing?.dataset.id === datasetId ? listing : null;
  const resultByCase = new Map(results.map((result) => [result.case_id, result]));
  const rows = current?.cases.map((item): CaseRowModel => {
    const result = resultByCase.get(item.id) ?? null;
    return { ...item, result, status: result?.status ?? "not_run" };
  });

  return {
    dataset: current?.dataset ?? null,
    rows: rows ?? null,
    databaseError: current?.database_error ?? null,
    error,
    /** Chỉ là lần tải lại do người dùng bấm, không tính lần tải đầu. */
    reloading,
    reload: () => {
      setReloading(true);
      setVersion((v) => v + 1);
    },
  };
};
