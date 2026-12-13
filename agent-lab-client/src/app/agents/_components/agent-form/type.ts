import { z } from "zod";
import type {
  AgentConfigModel,
  AgentDataSourceModel,
  AgentDriveModel,
  AgentKnowledgeBaseModel,
} from "~/types";

export const agentFormSchema = z
  .object({
    name: z.string().trim().min(1, "Required").max(80),
    description: z.string().max(500),
    color: z.string(),
    icon: z.string().max(40),
    provider: z.enum(["anthropic", "groq", "gemini", "openrouter", "ollama", "custom"]),
    model: z.string().trim().max(200),
    /** URL của LLM bên ngoài — chỉ dùng khi provider = custom. */
    base_url: z.string().trim().max(500),
    system_prompt: z.string().trim().min(1, "Required").max(20000),
    temperature: z.number().min(0).max(1.5),
    knowledge_base_ids: z.array(z.string()),
    data_source_ids: z.array(z.string()),
    drive_ids: z.array(z.string()),
    cv_search: z.boolean(),
    top_k: z.number().int().min(1).max(20),
    min_score: z.number().min(0).max(1),
    history_turns: z.number().int().min(0).max(10),
    /** Mỗi dòng một câu gợi ý (tối đa 6) — đổi sang mảng khi gửi lên server. */
    suggestions_text: z.string().max(1500),
  })
  .superRefine((values, ctx) => {
    if (values.provider !== "custom") return;
    if (!/^https?:\/\/[^/\s]+/.test(values.base_url)) {
      ctx.addIssue({
        code: "custom",
        path: ["base_url"],
        message: "Enter the server URL, e.g. http://192.168.1.20:11434",
      });
    }
    if (!values.model) {
      ctx.addIssue({ code: "custom", path: ["model"], message: "Required for an external LLM" });
    }
  });

export type AgentFormValues = z.infer<typeof agentFormSchema>;

export type AgentFormProps = {
  isEdit: boolean;
  defaultValues: AgentFormValues;
  config: AgentConfigModel | null;
  knowledgeBases: AgentKnowledgeBaseModel[];
  /** Rỗng khi server tắt data source. */
  dataSources: AgentDataSourceModel[];
  /** Rỗng khi server tắt Drive. */
  drives: AgentDriveModel[];
  /** Ném Error để hiện lỗi trong form. */
  onSubmit: (values: AgentFormValues) => Promise<void>;
};

export type UseAgentFormProps = Pick<
  AgentFormProps,
  "defaultValues" | "onSubmit" | "knowledgeBases" | "config"
>;

export type FormSectionProps = {
  title: string;
  desc?: string;
  children: React.ReactNode;
};
