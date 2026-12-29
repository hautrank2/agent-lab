import type { LucideIcon } from "lucide-react";

import type {
  AgentDataSourceTableModel,
  AgentDataSourceTableSchemaModel,
  AgentDataSourceType,
} from "~/types";

import type { useDataSourceEditor } from "./hook";

export type DataSourceEditorProps = {
  /** Không có = tạo data source mới. */
  sourceId?: string;
  /** Tab mở lúc vào trang (`?tab=`). */
  initialTab?: string;
};

export type DataSourceTabType = "connection" | "tables" | "schema";

export type DataSourceSectionProps = {
  editor: ReturnType<typeof useDataSourceEditor>;
};

export type UseDataSourceEditorProps = DataSourceEditorProps;

export type SchemaTableCardProps = {
  schema: AgentDataSourceTableSchemaModel;
  /** Ghi chú và field ẩn đã lưu; không có khi đọc tất cả bảng mà chưa ghi chú. */
  settings?: AgentDataSourceTableModel;
};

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
  /** Tên một "bảng" của loại này: collection, table, split. */
  tableWord: string;
  /** Nhãn ô chọn "database": Database, hoặc Config với dataset Hugging Face. */
  databaseLabel: string;
  /** Nhãn ô URI. */
  uriLabel: string;
  /** Dòng ghi chú dưới ô URI. */
  uriNote: string;
};

/** Nhóm kiểu dữ liệu của field (chữ, số, ngày…) và icon của nhóm. */
export type FieldKindModel = {
  label: string;
  icon: LucideIcon;
  /** Khớp với tên kiểu viết thường. */
  pattern: RegExp;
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
