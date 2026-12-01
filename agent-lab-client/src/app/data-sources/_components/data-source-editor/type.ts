import type { AgentDataSourceTableModel, AgentDataSourceType } from "~/types";

export type DataSourceEditorProps = {
  /** Không có = tạo data source mới. */
  sourceId?: string;
};

export type UseDataSourceEditorProps = DataSourceEditorProps;

/** Một bảng trên form: bảng có trong database + đã chọn hay chưa + ghi chú cho LLM. */
export type DataSourceTableDraftModel = AgentDataSourceTableModel & {
  selected: boolean;
};

export type DataSourceDraftModel = {
  name: string;
  description: string;
  type: AgentDataSourceType;
  uri: string;
  database: string;
  /** Đọc mọi bảng của database. */
  all_tables: boolean;
  row_limit: number;
  timeout_s: number;
};

export type DataSourceTypeOptionModel = {
  value: AgentDataSourceType;
  label: string;
  placeholder: string;
};

export type TagInputProps = {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  /** Gợi ý khi gõ (vd các field của bảng). */
  suggestions?: string[];
  "aria-label"?: string;
  className?: string;
};
