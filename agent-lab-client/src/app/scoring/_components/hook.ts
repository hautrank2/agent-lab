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
  AgentScoringRunStatusType,
} from "~/types";

import type { CaseRowModel } from "./type";

const POLL_MS = 1500;
/** Run tạm dừng vì hết hạn mức tự chạy tiếp ở server, nên vẫn hỏi lại nhưng thưa hơn. */
const PAUSED_POLL_MS = 10_000;

export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

/** Nhịp hỏi lại server theo trạng thái các run; null = không còn gì thay đổi. */
export const pollInterval = (statuses: AgentScoringRunStatusType[]): number | null => {
  if (statuses.some((status) => status === "queued" || status === "running")) return POLL_MS;
  return statuses.includes("paused") ? PAUSED_POLL_MS : null;
};

/** Các bộ đề và bộ đang chọn (mặc định là bộ đầu tiên). */
export const useDatasets = () => {
  const [datasets, setDatasets] = useState<AgentScoringDatasetModel[] | null>(null);
  const [choice, setChoice] = useState("");
  const [error, setError] = useState<string | null>(null);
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
      });
    return () => controller.abort();
  }, [version]);

  return {
    datasets: datasets ?? [],
    dataset: datasets?.find((item) => item.id === choice) ?? datasets?.[0] ?? null,
    setDatasetId: setChoice,
    error,
    reload: () => setVersion((v) => v + 1),
  };
};

/** Testcase của một bộ đề kèm kết quả mới nhất của mỗi câu. */
export const useDatasetCases = (datasetId: string | null) => {
  const [listing, setListing] = useState<AgentScoringCaseListModel | null>(null);
  const [results, setResults] = useState<AgentScoringResultModel[]>([]);
  const [error, setError] = useState<string | null>(null);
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
    rows: rows ?? null,
    databaseError: current?.database_error ?? null,
    error,
    reload: () => setVersion((v) => v + 1),
  };
};
