import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { kbCreateApi, kbListApi } from "~/lib/agent-api";
import type { AgentKnowledgeBaseModel } from "~/types";
import type { KbFormValues } from "../kb-form/type";

export const defaultKbValues: KbFormValues = {
  name: "",
  description: "",
  embedding_model: "gemini-embedding-001",
  chunk_size: 800,
  chunk_overlap: 150,
};

export const useKbList = () => {
  const router = useRouter();
  const [items, setItems] = useState<AgentKnowledgeBaseModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    kbListApi(controller.signal)
      .then(setItems)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, []);

  const create = async (values: KbFormValues) => {
    const kb = await kbCreateApi(values);
    setCreating(false);
    router.push(`/knowledge/${kb.id}`);
  };

  return { items, error, creating, setCreating, create };
};
