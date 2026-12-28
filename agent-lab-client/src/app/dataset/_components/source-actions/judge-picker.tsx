"use client";

import { useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { errorMessage } from "~/app/scoring/_components/hook";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { llmOptionValue, useLlmOptions } from "~/hooks/useLlmOptions";
import { scoringEvaluationUpdateApi } from "~/lib/agent-api";

import type { SourceActionsProps } from "./type";

/** Đổi LLM giám khảo cho các run sau; run cũ giữ giám khảo của nó. */
export const JudgePicker = ({ dataset, onChanged }: SourceActionsProps) => {
  const { config } = useStudioConfig();
  const { options } = useLlmOptions(config);
  const [error, setError] = useState<string | null>(null);
  if (!dataset.judge_provider) return null;

  const { judge_provider: provider, judge_model: model } = dataset;
  const current = llmOptionValue(provider, model);
  // Model đã lưu có thể không còn trong danh sách gợi ý.
  const shown = options.some((option) => option.value === current)
    ? options
    : [{ value: current, provider, model, label: `${provider} · ${model}` }, ...options];

  const change = async (value: string) => {
    const option = shown.find((item) => item.value === value);
    if (!option || value === current) return;
    setError(null);
    try {
      await scoringEvaluationUpdateApi(dataset.id, {
        judge_provider: option.provider,
        judge_model: option.model,
      });
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div className="studio-dataset-judge flex flex-wrap items-center gap-2">
      Judge model
      <Select value={current} onValueChange={(value) => void change(value)}>
        <SelectTrigger aria-label="Judge model">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {shown.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {error && (
        <span role="alert" className="text-destructive">
          {error}
        </span>
      )}
    </div>
  );
};
