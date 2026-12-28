import { useSearchParams } from "next/navigation";
import { useState } from "react";

import type {
  CaseFilterModel,
  StatusFilterType,
} from "~/app/scoring/_components/case-browser/type";
import { useDatasetCases } from "~/app/scoring/_components/hook";

const statusData: StatusFilterType[] = ["all", "passed", "failed", "error", "unscored"];

/** Bộ lọc ghi trên URL; bỏ giá trị mặc định cho URL ngắn. Trang trên URL đếm từ 1. */
const toParams = (filter: CaseFilterModel): URLSearchParams => {
  const params = new URLSearchParams();
  if (filter.database !== "all") params.set("group", filter.database);
  if (filter.status !== "all") params.set("status", filter.status);
  if (filter.search) params.set("q", filter.search);
  if (filter.page > 0) params.set("page", String(filter.page + 1));
  return params;
};

const fromParams = (params: URLSearchParams): CaseFilterModel => ({
  database: params.get("group") ?? "all",
  status: statusData.find((item) => item === params.get("status")) ?? "all",
  search: params.get("q") ?? "",
  page: Math.max(0, (Number.parseInt(params.get("page") ?? "", 10) || 1) - 1),
});

/** Testcase và bộ lọc của trang `/dataset/:id`. URL giữ bộ lọc để Back về đúng chỗ. */
export const useDatasetPage = (datasetId: string) => {
  const searchParams = useSearchParams();
  const [initialFilter] = useState(() => fromParams(searchParams));
  const [filter, setFilter] = useState(initialFilter);
  const { dataset, rows, error, reloading, reload } = useDatasetCases(datasetId);

  const count = (status: string) => rows?.filter((row) => row.status === status).length ?? 0;
  const passed = count("passed");

  return {
    dataset,
    rows,
    passed,
    graded: passed + count("failed"),
    error,
    initialFilter,
    setFilter: (next: CaseFilterModel) => {
      setFilter(next);
      const query = toParams(next).toString();
      window.history.replaceState(
        null,
        "",
        query ? `/dataset/${datasetId}?${query}` : `/dataset/${datasetId}`,
      );
    },
    /** Kèm bộ đề và bộ lọc, để trang chi tiết quay lại đúng chỗ đang xem. */
    caseHref: (id: string) => {
      const params = toParams(filter);
      params.set("dataset", datasetId);
      return `/testcase/${id}?${params}`;
    },
    reloading,
    reload,
  };
};
