import { useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import type { AgentEmbeddingModelType } from "~/types";

export const useLabWorkspace = () => {
  const { config } = useStudioConfig();
  const [model, setModelState] = useState<AgentEmbeddingModelType>("gemini-embedding-001");
  const [tab, setTab] = useState("embedding");

  /** Select trả chuỗi — chỉ nhận tên model có trong cấu hình server. */
  const setModel = (value: string) => {
    const next = config?.embeddings.find((e) => e.name === value);
    if (next) setModelState(next.name);
  };

  return { config, model, setModel, tab, setTab };
};
