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

export type CaseFilterModel = {
  database: string;
  status: StatusFilterType;
  search: string;
  page: number;
};

export type CaseBrowserProps = {
  kind: AgentScoringDatasetKindType;
  rows: CaseRowModel[];
  selection?: CaseSelectionModel;
  /** Bấm câu hỏi: mở hộp thoại xem nhanh. */
  onOpen: (row: CaseRowModel) => void;
  /** Bấm chỗ khác trên dòng: đi tới trang riêng của câu đó. */
  rowHref?: (row: CaseRowModel) => string;
  initialFilter?: Partial<CaseFilterModel>;
  onFilterChange?: (filter: CaseFilterModel) => void;
};

export type CaseTableProps = Pick<
  CaseBrowserProps,
  "kind" | "rows" | "selection" | "onOpen" | "rowHref"
> & {
  /** Mọi câu khớp bộ lọc, kể cả ở trang khác: phạm vi của ô chọn hết. */
  filteredIds: string[];
};
