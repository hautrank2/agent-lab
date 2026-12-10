import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { llmOptionValue, useLlmOptions } from "~/hooks";
import { agentLlmModelsApi } from "~/lib/agent-api";
import type { AgentLlmModelsModel, AgentLlmOptionModel, AgentPromptPresetModel } from "~/types";
import { agentFormSchema, type AgentFormValues, type UseAgentFormProps } from "./type";

/** Value của lựa chọn "LLM bên ngoài" trong Select; các lựa chọn khác là "provider|model". */
export const CUSTOM_LLM_VALUE = "custom";

export const useAgentForm = ({
  defaultValues,
  onSubmit,
  knowledgeBases,
  config,
}: UseAgentFormProps) => {
  const form = useForm<AgentFormValues>({
    resolver: zodResolver(agentFormSchema),
    defaultValues,
  });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  // useWatch trả kiểu deep-partial, nhưng mọi field đều có defaultValues nên luôn đủ.
  const values = { ...defaultValues, ...useWatch({ control: form.control }) } as AgentFormValues;

  const { options, localModels } = useLlmOptions(config);

  // Model trên LLM bên ngoài — chỉ hỏi khi người dùng bấm "Check".
  const [externalModels, setExternalModels] = useState<AgentLlmModelsModel | null>(null);
  const [checkingExternal, setCheckingExternal] = useState(false);
  const checkExternal = async () => {
    setCheckingExternal(true);
    try {
      const result = await agentLlmModelsApi("custom", form.getValues("base_url"));
      setExternalModels(result);
      if (!result.error && result.models.length > 0 && !form.getValues("model")) {
        form.setValue("model", result.models[0], { shouldDirty: true, shouldValidate: true });
      }
    } catch (err) {
      setExternalModels({
        provider: "custom",
        base_url: form.getValues("base_url"),
        models: [],
        error: err instanceof Error ? err.message : "Cannot reach the server",
      });
    } finally {
      setCheckingExternal(false);
    }
  };

  // Chỉ liệt kê LLM dùng được (cloud đã có key, model local đang cài) + LLM bên ngoài nhập URL.
  const providers = config?.providers ?? [];
  const defaultModel = providers.find((p) => p.name === values.provider)?.default_model ?? "";
  const currentModel = values.model || defaultModel; // rỗng = mặc định của provider (vd AGENT_MODEL)
  const selectedLlm =
    values.provider === "custom" ? CUSTOM_LLM_VALUE : llmOptionValue(values.provider, currentModel);
  // Agent cũ trỏ tới model không còn dùng được vẫn hiện, để người dùng thấy và đổi.
  const llmOptions: AgentLlmOptionModel[] =
    selectedLlm === CUSTOM_LLM_VALUE || options.some((o) => o.value === selectedLlm)
      ? options
      : [
          ...options,
          {
            value: selectedLlm,
            provider: values.provider,
            model: currentModel,
            label: `${values.provider} · ${currentModel}`,
            hint: "not available",
          },
        ];

  const chooseLlm = (value: string) => {
    if (value === CUSTOM_LLM_VALUE) {
      form.setValue("provider", "custom", { shouldDirty: true });
      form.setValue("model", "", { shouldDirty: true });
      return;
    }
    const option = llmOptions.find((o) => o.value === value);
    if (!option) return;
    form.setValue("provider", option.provider, { shouldDirty: true });
    form.setValue("model", option.model, { shouldDirty: true });
    form.setValue("base_url", "", { shouldDirty: true });
    form.clearErrors(["model", "base_url"]);
  };

  // Chip mẫu prompt: nhớ prompt trước khi bấm để "Undo" nếu lỡ tay.
  // Chỉ cho Undo khi prompt vẫn đúng là mẫu vừa chọn — đã sửa tay thì Undo sẽ làm mất phần sửa.
  const [presetHistory, setPresetHistory] = useState<{ previous: string; applied: string } | null>(
    null
  );
  const applyPreset = (preset: AgentPromptPresetModel) => {
    const current = form.getValues("system_prompt");
    if (current === preset.prompt) return;
    setPresetHistory({ previous: current, applied: preset.prompt });
    form.setValue("system_prompt", preset.prompt, { shouldDirty: true, shouldValidate: true });
  };
  const canUndoPreset =
    presetHistory !== null && values.system_prompt === presetHistory.applied;
  const undoPreset = () => {
    if (!presetHistory) return;
    form.setValue("system_prompt", presetHistory.previous, {
      shouldDirty: true,
      shouldValidate: true,
    });
    setPresetHistory(null);
  };

  const handleSubmit = async (next: AgentFormValues) => {
    setSubmitError(null);
    try {
      await onSubmit(next);
      setSavedAt(Date.now());
      form.reset(next); // giá trị vừa lưu thành mốc "chưa đổi" mới
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const toggleId = (
    field: "knowledge_base_ids" | "data_source_ids" | "drive_ids",
    id: string
  ) => {
    const current = form.getValues(field);
    const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
    form.setValue(field, next, { shouldDirty: true });
  };

  // Các kho dùng model embedding khác nhau → điểm cosine khác thang đo, trộn chung kém tin cậy.
  const selectedModels = new Set(
    knowledgeBases
      .filter((kb) => values.knowledge_base_ids.includes(kb.id))
      .map((kb) => kb.embedding_model)
  );

  return {
    form,
    values,
    submitError,
    savedAt,
    handleSubmit,
    toggleKb: (id: string) => toggleId("knowledge_base_ids", id),
    toggleDataSource: (id: string) => toggleId("data_source_ids", id),
    toggleDrive: (id: string) => toggleId("drive_ids", id),
    mixedModels: selectedModels.size > 1,
    isSubmitting: form.formState.isSubmitting,
    isDirty: form.formState.isDirty,
    llmOptions,
    selectedLlm,
    chooseLlm,
    localModels,
    externalModels,
    checkingExternal,
    checkExternal,
    applyPreset,
    canUndoPreset,
    undoPreset,
  };
};
