import { useRef, useState } from "react";
import type { UseFileDropzoneProps } from "./type";

/** "image/*", "image/png", ".webp" — khớp logic `accept` của trình duyệt. */
const matchesAccept = (file: File, accept: string): boolean =>
  accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
    .some((rule) => {
      if (rule.startsWith(".")) return file.name.toLowerCase().endsWith(rule);
      if (rule.endsWith("/*")) return file.type.startsWith(rule.slice(0, -1));
      return file.type === rule;
    });

export const useFileDropzone = ({
  onFiles,
  accept = "image/*",
  multiple = false,
  disabled = false,
}: UseFileDropzoneProps) => {
  const [dragging, setDragging] = useState(false);
  // dragenter/dragleave bắn cả khi đi qua phần tử con -> đếm độ sâu thay vì bật/tắt
  const depthRef = useRef(0);

  const emit = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((file) => matchesAccept(file, accept));
    if (files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
  };

  const handlers = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      if (disabled) return;
      depthRef.current += 1;
      setDragging(true);
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
    },
    onDragLeave: (e: React.DragEvent) => {
      e.preventDefault();
      depthRef.current = Math.max(0, depthRef.current - 1);
      if (depthRef.current === 0) setDragging(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      depthRef.current = 0;
      setDragging(false);
      if (!disabled) emit(e.dataTransfer.files);
    },
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    emit(e.target.files);
    // Reset để chọn lại đúng file vừa chọn vẫn bắn onChange
    e.target.value = "";
  };

  return { dragging, handlers, handleChange };
};
