import { useState } from "react";

import type { CaseRowModel } from "../type";
import type { StatusFilterType } from "./type";

const PAGE_SIZE = 50;

export const useCaseBrowser = (rows: CaseRowModel[]) => {
  const [database, setDatabase] = useState("all");
  const [status, setStatus] = useState<StatusFilterType>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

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
  const withFirstPage =
    <T,>(setter: (value: T) => void) =>
    (value: T) => {
      setter(value);
      setPage(0);
    };

  return {
    databases: [...new Set(rows.map((row) => row.db_id))].sort(),
    database,
    setDatabase: withFirstPage(setDatabase),
    status,
    setStatus: withFirstPage(setStatus),
    search,
    setSearch: withFirstPage(setSearch),
    filtered,
    visible: filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE),
    page: currentPage,
    nPages,
    setPage,
  };
};
