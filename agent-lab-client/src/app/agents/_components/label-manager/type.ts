export type LabelManagerProps = {
  onClose: () => void;
  /** Gọi sau khi đổi tên hoặc xoá, để danh sách agent tải lại. */
  onChanged: () => void;
};
