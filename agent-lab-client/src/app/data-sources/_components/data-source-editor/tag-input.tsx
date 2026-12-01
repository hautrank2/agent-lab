"use client";

import { X } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "~/lib/utils";
import type { TagInputProps } from "./type";

/**
 * Ô nhập danh sách chuỗi dạng chip: Enter / dấu phẩy để thêm, Backspace ở ô trống để xoá chip
 * cuối, dán "a, b" thành 2 chip. Chữ đang gõ dở được thêm khi rời ô.
 */
export const TagInput = ({
  value,
  onChange,
  placeholder,
  suggestions = [],
  className,
  ...props
}: TagInputProps) => {
  const [text, setText] = useState("");
  const listId = useId();

  const add = (raw: string) => {
    const items = raw
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item && !value.includes(item));
    if (items.length > 0) onChange([...value, ...new Set(items)]);
    setText("");
  };

  return (
    <div
      className={cn(
        "studio-tag-input flex min-h-9 flex-wrap items-center gap-1 rounded-md border border-input bg-background px-2 py-1 focus-within:ring-[3px] focus-within:ring-ring/50",
        className
      )}
    >
      {value.map((item) => (
        <span
          key={item}
          className="inline-flex items-center gap-0.5 rounded bg-muted py-0.5 pr-0.5 pl-1.5 font-mono text-[11px]"
        >
          {item}
          <button
            type="button"
            onClick={() => onChange(value.filter((other) => other !== item))}
            aria-label={`Remove ${item}`}
            className="grid size-4 place-items-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <input
        value={text}
        onChange={(e) => {
          const next = e.target.value;
          if (next.includes(",")) add(next);
          else setText(next);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault(); // không submit form
            add(text);
          } else if (e.key === "Backspace" && !text && value.length > 0) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => add(text)}
        placeholder={value.length === 0 ? placeholder : undefined}
        list={suggestions.length > 0 ? listId : undefined}
        aria-label={props["aria-label"]}
        className="min-w-24 flex-1 bg-transparent py-0.5 font-mono text-xs outline-none placeholder:font-sans placeholder:text-muted-foreground"
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions
            .filter((item) => !value.includes(item))
            .map((item) => (
              <option key={item} value={item} />
            ))}
        </datalist>
      )}
    </div>
  );
};
