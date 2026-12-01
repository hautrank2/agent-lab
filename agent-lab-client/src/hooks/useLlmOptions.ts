import { useEffect, useState } from "react";
import { agentLlmModelsApi } from "~/lib/agent-api";
import type {
  AgentConfigModel,
  AgentLlmModelsModel,
  AgentLlmOptionModel,
  AgentProviderType,
} from "~/types";

export const llmOptionValue = (provider: AgentProviderType, model: string) =>
  `${provider}|${model}`;

/**
 * Danh sách LLM dùng được ngay, cho các Select chọn LLM (form agent, trang Q&A):
 * model của provider cloud đã có key (Claude, Groq…) và model đang cài trên LLM local.
 * Model local hỏi thẳng server (`GET /llm-models`) nên luôn khớp với `ollama pull`.
 */
export const useLlmOptions = (config: AgentConfigModel | null) => {
  const [localModels, setLocalModels] = useState<AgentLlmModelsModel | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    agentLlmModelsApi("ollama", "", controller.signal)
      .then(setLocalModels)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setLocalModels({
            provider: "ollama",
            base_url: "",
            models: [],
            error: err instanceof Error ? err.message : "Cannot list local models",
          });
        }
      });
    return () => controller.abort();
  }, []);

  const cloud = (config?.providers ?? [])
    .filter((provider) => provider.env_key && provider.configured)
    .flatMap((provider) =>
      provider.suggested_models.map(
        (model): AgentLlmOptionModel => ({
          value: llmOptionValue(provider.name, model),
          provider: provider.name,
          model,
          label: `${provider.name} · ${model}`,
        })
      )
    );
  const local = (localModels?.models ?? []).map(
    (model): AgentLlmOptionModel => ({
      value: llmOptionValue("ollama", model),
      provider: "ollama",
      model,
      label: `ollama · ${model}`,
      hint: "local",
    })
  );

  return { options: [...cloud, ...local], localModels };
};
