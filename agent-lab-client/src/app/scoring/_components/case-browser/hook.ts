import { useState } from "react";

import type { CaseRowModel } from "../type";
import type { CaseBrowserProps, CaseFilterModel } from "./type";

const PAGE_SIZE = 50;

export const useCaseBrowser = ({
  rows,
  initialFilter,
  onFilterChange,
}: Pick<CaseBrowserProps, "rows" | "initialFilter" | "onFilterChange">) => {
  const [filter, setFilter] = useState<CaseFilterModel>({
    database: "all",
    status: "all",
    search: "",
    page: 0,
    ...initialFilter,
  });
  const { database, status, search, page } = filter;

  const keyword = search.trim().toLowerCase();
  const matchesStatus = (row: CaseRowModel) => {
    if (status === "all") return true;
    if (status === "unscored") return ["not_run", "pending", "running"].includes(row.status);
    return row.status === status;
  };
  const filtered = rows.filter(
    (row) =>
      (database === "all" || row.db_id === database) &&
      matchesStatus(row) &&
      (!keyword ||
        row.question.toLowerCase().includes(keyword) ||
        String(row.question_id) === keyword.replace("#", "")),
  );
  const nPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, nPages - 1);

  /** Đổi bộ lọc luôn về trang đầu, nếu không có thể rơi vào trang giữa danh sách mới. */
  const change = (part: Partial<CaseFilterModel>) => {
    const next = { ...filter, page: 0, ...part };
    setFilter(next);
    onFilterChange?.(next);
  };

  return {
    databases: [...new Set(rows.map((row) => row.db_id))].sort(),
    database,
    status,
    search,
    filtered,
    visible: filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    page: currentPage,
    nPages,
    change,
  };
};
