import type { AgentScoringDatasetKindType } from "~/types";

import type { CaseRowModel } from "../type";

export type StatusFilterType = "all" | "passed" | "failed" | "error" | "unscored";

/** Chỉ truyền ở trang tạo lần chạy; không có thì danh sách chỉ để xem. */
export type CaseSelectionModel = {
  selected: ReadonlySet<string>;
  disabled: boolean;
  onToggle: (id: string) => void;
  onSelect: (ids: string[]) => void;
  onRun: (ids: string[]) => void;
};

export type CaseBrowserProps = {
  kind: AgentScoringDatasetKindType;
  rows: CaseRowModel[];
  selection?: CaseSelectionModel;
  onOpen: (row: CaseRowModel) => void;
};

export type CaseTableProps = CaseBrowserProps & {
  /** Mọi câu khớp bộ lọc, kể cả ở trang khác: phạm vi của ô chọn hết. */
  filteredIds: string[];
};
