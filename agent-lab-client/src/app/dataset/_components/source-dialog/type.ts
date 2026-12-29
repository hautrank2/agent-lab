import type {
  AgentDataSourceModel,
  AgentScoringDatasetKindType,
  AgentScoringSourceType,
} from "~/types";

export type SourceDialogProps = {
  /** Mở từ trang của data source này: khỏi chọn nguồn. */
  source?: AgentDataSourceModel;
  onClose: () => void;
};

export type UseSourceDialogProps = Pick<SourceDialogProps, "source">;

export type SourceOptionModel = {
  id: string;
  name: string;
  /** Cách chấm nguồn này hỗ trợ, cách nên dùng đứng đầu. */
  kinds: AgentScoringDatasetKindType[];
};

export type SourcesByTypeModel = Record<AgentScoringSourceType, SourceOptionModel[]>;
