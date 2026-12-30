import { useEffect, useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import type { ListViewMode } from "~/components/shared/view-mode-toggle";
import { agentLlmModelsApi } from "~/lib/agent-api";
import type {
  AgentLlmModelsModel,
  AgentProviderInfoModel,
  AgentProviderType,
} from "~/types";

import type { LlmProviderModel } from "./type";

const providerLabels: Record<AgentProviderType, string> = {
  anthropic: "Anthropic Claude",
  groq: "Groq",
  gemini: "Google Gemini",
  openrouter: "OpenRouter",
  ollama: "Ollama",
  custom: "External LLM",
};

const toProvider = (
  provider: AgentProviderInfoModel,
  local: AgentLlmModelsModel | null,
): LlmProviderModel => {
  const base = {
    ...provider,
    label: providerLabels[provider.name],
    loading: false,
    error: null,
  };

  if (provider.name === "custom") {
    return { ...base, ready: true, status: "Set per agent", models: [] };
  }

  if (provider.name === "ollama") {
    const online = local !== null && !local.error;
    const offlineStatus = local ? "Offline" : "Checking…";
    return {
      ...base,
      ready: online,
      status: online ? "Running" : offlineStatus,
      models: local?.models ?? [],
      loading: local === null,
      error: local?.error ?? null,
    };
  }

  return {
    ...base,
    ready: provider.configured,
    status: provider.configured ? "Key set" : "Missing key",
    // Model mặc định đổi được bằng <PROVIDER>_MODEL nên có thể nằm ngoài danh sách gợi ý.
    models: [
      ...new Set([provider.default_model, ...provider.suggested_models]),
    ].filter(Boolean),
  };
};

/** Provider + model LLM của server; riêng Ollama hỏi thẳng model đang cài. */
export const useModelList = () => {
  const { config, error, loading, refresh } = useStudioConfig();
  const [local, setLocal] = useState<AgentLlmModelsModel | null>(null);
  const [version, setVersion] = useState(0);
  const [viewMode, setViewMode] = useState<ListViewMode>("table");

  useEffect(() => {
    const controller = new AbortController();
    agentLlmModelsApi("ollama", "", controller.signal)
      .then(setLocal)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setLocal({
          provider: "ollama",
          base_url: "",
          models: [],
          error: err instanceof Error ? err.message : "Cannot list local models",
        });
      });
    return () => controller.abort();
  }, [version]);

  return {
    providers: config?.providers.map((item) => toProvider(item, local)) ?? null,
    error,
    viewMode,
    setViewMode,
    refreshing: loading || local === null,
    refresh: () => {
      setLocal(null);
      setVersion((current) => current + 1);
      refresh();
    },
  };
};
