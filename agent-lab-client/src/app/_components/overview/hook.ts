import { Bot, FileUp, Library, MessagesSquare } from "lucide-react";
import { useEffect, useState } from "react";
import { agentOverviewApi } from "~/lib/agent-api";
import type { AgentOverviewModel } from "~/types";
import type { OverviewStepModel } from "./type";

export const useOverview = () => {
  const [overview, setOverview] = useState<AgentOverviewModel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    agentOverviewApi(controller.signal)
      .then(setOverview)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : "Unknown error");
        }
      });
    return () => controller.abort();
  }, []);

  const counts = overview?.counts;
  const steps: OverviewStepModel[] = [
    {
      title: "Create a knowledge base",
      desc: "Pick an embedding model and a chunking strategy for your documents.",
      href: "/knowledge",
      action: "Open Knowledge bases",
      icon: Library,
      done: (counts?.knowledge_bases ?? 0) > 0,
    },
    {
      title: "Upload documents",
      desc: "pdf, docx, xlsx, txt, md: the server extracts text, chunks it and builds vectors in the background.",
      href: "/knowledge",
      action: "Upload",
      icon: FileUp,
      done: (counts?.documents_ready ?? 0) > 0,
    },
    {
      title: "Create an agent",
      desc: "Pick an LLM, write a system prompt, attach the knowledge bases it can read.",
      href: "/agents",
      action: "Open Agents",
      icon: Bot,
      done: (counts?.agents ?? 0) > 0,
    },
    {
      title: "Ask in Q&A",
      desc: "Chat with an agent; every answer comes with sources, the prompt and timings.",
      href: "/qa",
      action: "Open Q&A",
      icon: MessagesSquare,
      done: (counts?.conversations ?? 0) > 0,
    },
  ];

  return { overview, error, steps };
};
