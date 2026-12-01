export type FileDropzoneProps = {
  /** Nhận danh sách file hợp lệ (đã lọc theo `accept`). */
  onFiles: (files: File[]) => void;
  /** Giống thuộc tính `accept` của input, mặc định "image/*". */
  accept?: string;
  multiple?: boolean;
  disabled?: boolean;
  title?: string;
  /** Chữ hiện khi đang kéo file vào. */
  dropTitle?: string;
  hint?: string;
  /** Bản nhỏ gọn, dùng khi đã có file và chỉ cần nút "thêm file". */
  compact?: boolean;
  className?: string;
};

export type UseFileDropzoneProps = FileDropzoneProps & {};
