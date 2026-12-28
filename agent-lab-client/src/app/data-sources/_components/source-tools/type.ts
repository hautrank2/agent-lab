import type {
  AgentDataSourceModel,
  AgentDataSourceToolInputModel,
  AgentDataSourceToolModel,
  AgentDataSourceToolParamModel,
  AgentDataSourceType,
} from "~/types";

export type SourceToolsProps = {
  source: AgentDataSourceModel;
  onChanged: (source: AgentDataSourceModel) => void;
};

export type ToolFormProps = SourceToolsProps & {
  /** Không có = tạo tool mới. */
  initial?: AgentDataSourceToolModel;
  onClose: () => void;
};

export type ToolParametersProps = {
  /** Tham số `:ten` có trong câu truy vấn nhưng chưa khai báo. */
  undeclared: string[];
  parameters: AgentDataSourceToolParamModel[];
  onChange: (parameters: AgentDataSourceToolParamModel[]) => void;
};

/** Chữ hiện trên form theo loại data source. */
export type ToolQueryCopyModel = {
  label: string;
  /** Nhãn ô chọn collection / split; không có với SQL. */
  tableLabel?: string;
  placeholder: string;
  hint: string;
};

export type ToolQueryCopyData = Record<AgentDataSourceType, ToolQueryCopyModel>;

export type ToolValuesModel = AgentDataSourceToolInputModel;
