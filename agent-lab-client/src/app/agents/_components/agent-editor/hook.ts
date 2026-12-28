import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import type { AgentFormValues } from "~/app/agents/_components/agent-form/type";
import {
  agentAskUrl,
  agentCreateApi,
  agentDeleteApi,
  agentGetApi,
  agentUpdateApi,
  dataSourceListApi,
  driveListApi,
  kbListApi,
  labelCreateApi,
  labelListApi,
} from "~/lib/agent-api";
import type {
  AgentDataSourceModel,
  AgentDriveModel,
  AgentKnowledgeBaseModel,
  AgentLabelRefModel,
  AgentProfileInputModel,
  AgentProfileModel,
} from "~/types";
import type { SnippetLanguageType, UseAgentEditorProps } from "./type";

const MAX_SUGGESTIONS = 6;

const toInput = (values: AgentFormValues): AgentProfileInputModel => {
  const { suggestions_text: suggestionsText, ...rest } = values;
  return {
    ...rest,
    suggestions: suggestionsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, MAX_SUGGESTIONS),
  };
};

const toValues = (agent: AgentProfileModel): AgentFormValues => ({
  name: agent.name,
  description: agent.description,
  color: agent.color,
  icon: agent.icon ?? "",
  provider: agent.provider,
  model: agent.model,
  base_url: agent.base_url ?? "",
  system_prompt: agent.system_prompt,
  temperature: agent.temperature,
  effort: agent.effort ?? "default",
  label_ids: agent.label_ids ?? [],
  knowledge_base_ids: agent.knowledge_base_ids,
  data_source_ids: agent.data_source_ids ?? [],
  drive_ids: agent.drive_ids ?? [],
  top_k: agent.top_k,
  min_score: agent.min_score,
  history_turns: agent.history_turns,
  suggestions_text: agent.suggestions.join("\n"),
});

const buildSnippets = (url: string): Record<SnippetLanguageType, string> => ({
  curl: `curl -X POST "${url}" \\
  -H "Authorization: Bearer $AGENT_LAB_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"question": "How many days of paid leave do employees get?"}'`,
  javascript: `const res = await fetch("${url}", {
  method: "POST",
  headers: {
    Authorization: \`Bearer \${process.env.AGENT_LAB_TOKEN}\`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    question: "How many days of paid leave do employees get?",
    history: [], // [{ role: "user" | "assistant", content: "..." }]
  }),
});
const { answer, sources, model } = await res.json();`,
  python: `import os

import requests

res = requests.post(
    "${url}",
    headers={"Authorization": f"Bearer {os.environ['AGENT_LAB_TOKEN']}"},
    json={"question": "How many days of paid leave do employees get?", "history": []},
    timeout=120,
)
data = res.json()
print(data["answer"])
for s in data["sources"]:
    print(s["rank"], s["filename"], s["score"])`,
});

export const useAgentEditor = ({ agentId }: UseAgentEditorProps) => {
  const router = useRouter();
  const { config } = useStudioConfig();
  const [agent, setAgent] = useState<AgentProfileModel | null>(null);
  const [knowledgeBases, setKnowledgeBases] = useState<AgentKnowledgeBaseModel[] | null>(null);
  const [dataSources, setDataSources] = useState<AgentDataSourceModel[]>([]);
  const [labels, setLabels] = useState<AgentLabelRefModel[]>([]);
  const [drives, setDrives] = useState<AgentDriveModel[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [language, setLanguage] = useState<SnippetLanguageType>("curl");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      kbListApi(controller.signal, "all"),
      agentId ? agentGetApi(agentId, controller.signal) : Promise.resolve(null),
    ])
      .then(([kbs, loaded]) => {
        setKnowledgeBases(kbs);
        setAgent(loaded);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, [agentId]);

  useEffect(() => {
    const controller = new AbortController();
    labelListApi(controller.signal)
      .then(setLabels)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => controller.abort();
  }, []);

  const createLabel = async (title: string) => {
    const label = await labelCreateApi(title);
    setLabels((prev) => [...prev, label].sort((a, b) => a.title.localeCompare(b.title)));
    return label;
  };

  const dataSourcesEnabled = config?.data_sources_enabled ?? false;
  useEffect(() => {
    if (!dataSourcesEnabled) return;
    const controller = new AbortController();
    dataSourceListApi(controller.signal, "all")
      .then(setDataSources)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => controller.abort();
  }, [dataSourcesEnabled]);

  const drivesEnabled = config?.drives_enabled ?? false;
  useEffect(() => {
    if (!drivesEnabled) return;
    const controller = new AbortController();
    driveListApi(controller.signal, "all")
      .then(setDrives)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => controller.abort();
  }, [drivesEnabled]);

  const ready = knowledgeBases !== null && config !== null && (!agentId || agent !== null);

  const defaultValues: AgentFormValues | null = !ready
    ? null
    : agent
      ? toValues(agent)
      : {
          name: "",
          description: "",
          color: "sky",
          icon: "bot",
          // Groq là mặc định cho deployment cloud, kể cả khi chưa điền key.
          provider:
            config.providers.find((p) => p.env_key && p.configured)?.name ?? "groq",
          model: "",
          base_url: "",
          system_prompt: config.default_system_prompt,
          temperature: 0.2,
          effort: "default",
          label_ids: [],
          // Agent mới: gắn sẵn mọi kho đã có tài liệu, người dùng bỏ bớt nếu muốn.
          knowledge_base_ids: knowledgeBases.filter((kb) => kb.n_chunks > 0).map((kb) => kb.id),
          data_source_ids: [],
          drive_ids: [],
          top_k: 5,
          min_score: 0,
          history_turns: 3,
          suggestions_text: "",
        };

  const submit = async (values: AgentFormValues) => {
    if (agentId) {
      setAgent(await agentUpdateApi(agentId, toInput(values)));
      return;
    }
    const created = await agentCreateApi(toInput(values));
    router.replace(`/agents/${created.id}`);
  };

  const remove = async () => {
    if (!agent) return;
    const ok = window.confirm(
      `Delete agent "${agent.name}" and its ${agent.n_conversations} conversations? Knowledge bases are kept.`
    );
    if (!ok) return;
    try {
      await agentDeleteApi(agent.id);
      router.push("/agents");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    }
  };

  const snippets = agentId ? buildSnippets(agentAskUrl(agentId)) : null;

  const copySnippet = async () => {
    if (!snippets) return;
    try {
      await navigator.clipboard.writeText(snippets[language]);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard bị chặn: người dùng vẫn bôi đen copy được.
    }
  };

  return {
    config,
    agent,
    knowledgeBases: knowledgeBases ?? [],
    dataSources,
    drives,
    // Agent của người khác: label là của họ, không nằm trong danh sách của tôi.
    labels: agent && !agent.is_mine ? (agent.labels ?? []) : labels,
    createLabel,
    error,
    ready,
    defaultValues,
    submit,
    remove,
    snippets,
    language,
    setLanguage,
    copied,
    copySnippet,
  };
};
