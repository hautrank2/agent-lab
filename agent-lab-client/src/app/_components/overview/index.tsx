"use client";

import { Check, CircleAlert, Cpu, KeyRound } from "lucide-react";
import Link from "next/link";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { DatabaseBanner } from "~/app/_components/database-banner";
import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { embeddingGuideData } from "~/data/embedding-models";
import { cn } from "~/lib/utils";
import { EmbeddingGuide } from "../embedding-guide";
import { useOverview } from "./hook";

const statsData = [
  { key: "knowledge_bases", label: "Knowledge base" },
  { key: "documents", label: "Documents" },
  { key: "chunks", label: "Chunks (vectors)" },
  { key: "agents", label: "Agent" },
  { key: "conversations", label: "Conversations" },
  { key: "messages", label: "Messages" },
] as const;

export const Overview = () => {
  const { config } = useStudioConfig();
  const { overview, error, steps } = useOverview();
  const counts = overview?.counts;

  return (
    <>
      <PageHeading
        title="Overview"
        description="H2 Studio is a small RAG studio: knowledge base → chunks + vectors in MongoDB → an agent on a free LLM that answers with citations. Follow the 4 steps below."
      />
      <DatabaseBanner />
      {error && !overview && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      <section className="studio-overview-stats grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {statsData.map(({ key, label }) => (
          <div
            key={key}
            className={cn(cardVariants(), "px-4 py-3")}
          >
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="studio-display mt-1 text-2xl font-semibold tabular-nums">
              {counts ? counts[key].toLocaleString("en-US") : "—"}
            </p>
            {key === "documents" && counts && (
              <p className="text-[11px] text-muted-foreground">{counts.documents_ready} ready</p>
            )}
          </div>
        ))}
      </section>

      <section className="studio-overview-steps grid gap-3">
        <h2 className="studio-display text-xl font-semibold">Get started</h2>
        <ol className="grid gap-3 md:grid-cols-2">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className={cn(
                cardVariants(),
                "flex gap-4 p-4"
              )}
            >
              <span
                className={cn(
                  "grid size-9 shrink-0 place-items-center rounded-full border text-sm font-semibold",
                  step.done
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent bg-secondary text-secondary-foreground"
                )}
              >
                {step.done ? <Check className="size-4" /> : i + 1}
              </span>
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="flex items-center gap-2 font-medium">
                  <step.icon className="size-4 text-primary" />
                  {step.title}
                </p>
                <p className="text-sm text-muted-foreground">{step.desc}</p>
                <Button asChild variant="link" size="sm" className="h-auto justify-self-start p-0">
                  <Link href={step.href}>{step.action} →</Link>
                </Button>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {config && (
        <section className="studio-overview-models grid gap-4 lg:grid-cols-2">
          <div className={cn(cardVariants(), "grid content-start gap-3 p-5")}>
            <h2 className="flex items-center gap-2 font-semibold">
              <Cpu className="size-4 text-primary" />
              Embedding models (Gemini API)
            </h2>
            <ul className="grid gap-3 text-sm">
              {config.embeddings.map((model) => (
                <li key={model.name} className="grid gap-0.5">
                  <span className="flex items-center gap-2 font-medium">
                    {model.name}
                    <span className="font-mono text-xs text-muted-foreground">{model.dim} dims</span>
                    <span
                      className={cn(
                        "ml-auto rounded px-1.5 py-0.5 text-[10px] font-medium",
                        model.loaded ? "bg-primary/12 text-primary" : "bg-muted text-muted-foreground"
                      )}
                    >
                      {model.name === "gemini-embedding-001" ? "cloud" : model.loaded ? "loaded" : "not loaded"}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {embeddingGuideData[model.name]?.tagline ?? model.note}
                  </span>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-5 text-muted-foreground">
              Vector search: <b className="font-mono">{config.database.vector_search}</b> —{" "}
              {config.database.vector_search === "atlas"
                ? "MongoDB Atlas $vectorSearch (index HNSW)."
                : "loads the knowledge base vectors into RAM and computes cosine with numpy; cached per revision."}
            </p>
          </div>
          <div className={cn(cardVariants(), "grid content-start gap-3 p-5")}>
            <h2 className="flex items-center gap-2 font-semibold">
              <KeyRound className="size-4 text-primary" />
              LLM providers
            </h2>
            <ul className="grid gap-3 text-sm">
              {config.providers.map((provider) => (
                <li key={provider.name} className="grid gap-0.5">
                  <span className="flex items-center gap-2 font-medium">
                    {provider.name}
                    <span className="truncate font-mono text-xs text-muted-foreground">
                      {provider.default_model}
                    </span>
                    <span
                      className={cn(
                        "ml-auto shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium",
                        !provider.env_key || provider.configured
                          ? "bg-primary/12 text-primary"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {provider.name === "custom"
                        ? "URL per agent"
                        : !provider.env_key
                          ? "local"
                          : provider.configured
                            ? "key set"
                            : `missing ${provider.env_key}`}
                    </span>
                  </span>
                  <span className="text-xs text-muted-foreground">{provider.note}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs leading-5 text-muted-foreground">
              API keys live in <code className="font-mono">agent-lab-server/.env</code> (see{" "}
              <code className="font-mono">.env.example</code>), never sent to the browser.
            </p>
          </div>
        </section>
      )}

      <EmbeddingGuide />
    </>
  );
};
