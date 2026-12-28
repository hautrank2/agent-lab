import type { AgentLabelRefModel } from "~/types";

export type LabelPickerProps = {
  /** Chữ trên nút khi chưa chọn gì. */
  placeholder: string;
  options: AgentLabelRefModel[];
  value: string[];
  onChange: (ids: string[]) => void;
  /** Có thì gõ tên chưa tồn tại sẽ tạo được label mới. Ném Error để hiện lỗi. */
  onCreate?: (title: string) => Promise<AgentLabelRefModel>;
  className?: string;
};

export type UseLabelPickerProps = Pick<
  LabelPickerProps,
  "options" | "value" | "onChange" | "onCreate"
>;

export type LabelBadgesProps = {
  labels: AgentLabelRefModel[] | undefined;
  className?: string;
};
