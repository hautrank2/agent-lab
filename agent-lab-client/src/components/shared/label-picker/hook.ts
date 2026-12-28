import { useState } from "react";

import type { UseLabelPickerProps } from "./type";

export const useLabelPicker = ({ options, value, onChange, onCreate }: UseLabelPickerProps) => {
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const title = query.trim();
  const needle = title.toLowerCase();
  const matches = options.filter(
    (label) => label.title.toLowerCase().includes(needle) || label.id.includes(needle)
  );
  const exists = options.some((label) => label.title.toLowerCase() === needle);
  const canCreate = onCreate !== undefined && title !== "" && !exists;

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);

  const create = async () => {
    if (!onCreate || !canCreate || creating) return;
    setCreating(true);
    setError(null);
    try {
      const label = await onCreate(title);
      onChange([...value, label.id]);
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create the label");
    } finally {
      setCreating(false);
    }
  };

  return {
    query,
    title,
    matches,
    selected: options.filter((label) => value.includes(label.id)),
    canCreate,
    creating,
    error,
    toggle,
    create,
    search: (next: string) => {
      setQuery(next);
      setError(null);
    },
    /** Enter: tạo label đang gõ, hoặc chọn khi chỉ còn một kết quả. */
    submit: () => {
      if (canCreate && matches.length === 0) void create();
      else if (matches.length === 1) toggle(matches[0].id);
    },
  };
};
