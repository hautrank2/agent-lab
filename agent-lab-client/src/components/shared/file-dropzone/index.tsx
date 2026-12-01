"use client";

import { CloudUpload, FilePlus } from "lucide-react";
import { cn } from "~/lib/utils";
import { useFileDropzone } from "./hook";
import type { FileDropzoneProps } from "./type";

export const FileDropzone = (props: FileDropzoneProps) => {
  const {
    accept = "image/*",
    multiple = false,
    disabled = false,
    hint,
    compact = false,
    className,
  } = props;
  const title =
    props.title ??
    (compact ? "Add a file" : multiple ? "Drop files here" : "Drop a file here");
  const dropTitle =
    props.dropTitle ?? (compact ? "Drop it here" : "Drop to upload");
  const { dragging, handlers, handleChange } = useFileDropzone(props);

  // <label> bọc input: click / Enter / Space mở hộp chọn file mà không cần JS
  return (
    <label
      {...handlers}
      data-dragging={dragging}
      aria-disabled={disabled}
      className={cn(
        "group relative flex cursor-pointer items-center overflow-hidden rounded-2xl border-2 border-dashed border-border bg-background/40 text-center transition-all duration-300",
        "hover:border-primary/60 hover:bg-primary/5",
        "has-[input:focus-visible]:ring-[3px] has-[input:focus-visible]:ring-ring/50",
        "data-[dragging=true]:scale-[1.01] data-[dragging=true]:border-primary data-[dragging=true]:bg-primary/10",
        compact ? "justify-center gap-2 px-4 py-3" : "flex-col justify-center gap-4 px-6 py-10",
        disabled && "pointer-events-none opacity-60",
        className
      )}
    >
      <input
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={handleChange}
        className="sr-only"
      />

      {compact ? (
        <>
          <FilePlus className="size-4 text-primary" />
          <span className="text-sm font-medium">{dragging ? dropTitle : title}</span>
        </>
      ) : (
        <>
          {/* Quầng sáng chỉ hiện khi hover / kéo file vào */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-10 -top-24 h-40 rounded-full bg-primary/25 opacity-0 blur-3xl transition-opacity duration-500 group-hover:opacity-100 group-data-[dragging=true]:opacity-100"
          />
          <span className="relative grid size-16 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-lg shadow-primary/25 transition-transform duration-300 group-hover:-translate-y-1 group-data-[dragging=true]:scale-110">
            <CloudUpload className="size-8" />
          </span>
          <span className="relative grid gap-1">
            <span className="text-base font-semibold">
              {dragging ? dropTitle : title}
            </span>
            <span className="text-sm text-muted-foreground">
              or{" "}
              <span className="font-medium text-primary underline-offset-4 group-hover:underline">
                click to browse
              </span>
              {hint && <> · {hint}</>}
            </span>
          </span>
        </>
      )}
    </label>
  );
};
