"use client";

import { Check, CircleAlert, Copy, MessagesSquare, Plug, Trash2 } from "lucide-react";
import Link from "next/link";
import { PageHeading } from "~/app/_components/page-heading";
import { AgentEmbeds } from "~/app/agents/_components/agent-embeds";
import { AgentForm } from "~/app/agents/_components/agent-form";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { formatDateTime } from "~/lib/format";
import { cn } from "~/lib/utils";
import { useAgentEditor } from "./hook";
import type { AgentEditorProps, IntegrationCardProps, SnippetLanguageType } from "./type";

const languagesData: { value: SnippetLanguageType; label: string; }[] = [
  { value: "curl", label: "curl" },
  { value: "javascript", label: "JavaScript" },
  { value: "python", label: "Python" },
];

/** Cách gọi agent từ ứng dụng khác qua POST /agents/{id}/ask. */
const IntegrationCard = ({
  agentId,
  snippets,
  language,
  onLanguageChange,
  copied,
  onCopy,
}: IntegrationCardProps) => (
  <section className={cn(cardVariants(), "studio-integration grid gap-3 p-5")}>
    <h2 className="studio-display flex items-center gap-2 text-lg font-semibold">
      <Plug className="size-4 text-primary" />
      Integration
    </h2>
    <p className="text-sm text-muted-foreground">
      Call the agent from another backend: returns JSON <code className="font-mono">answer</code> +{" "}
      <code className="font-mono">sources</code>, without saving the conversation. Agent id:{" "}
      <code className="font-mono text-xs">{agentId}</code>
    </p>
    <p className="text-sm text-muted-foreground">
      Every request needs a token: sign in with{" "}
      <code className="font-mono">POST /api/auth/login</code> and send{" "}
      <code className="font-mono">Authorization: Bearer &lt;token&gt;</code>{" "}
      (set as <code className="font-mono">AGENT_LAB_TOKEN</code> below).
    </p>
    <div className="flex items-center justify-between gap-2">
      <div className="inline-flex rounded-full bg-surface-container-high p-0.5 text-xs" role="tablist">
        {languagesData.map(({ value, label }) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={language === value}
            onClick={() => onLanguageChange(value)}
            className={cn(
              "rounded-full px-2.5 py-1 font-medium transition-colors",
              language === value ? "bg-[var(--studio-tab-active)] text-on-primary-container" : "text-muted-foreground"
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <Button type="button" variant="ghost" size="sm" onClick={onCopy}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </Button>
    </div>
    <pre className="overflow-x-auto rounded-lg bg-[var(--studio-code)] p-3 font-mono text-[11px] leading-5">
      {snippets[language]}
    </pre>
    <p className="text-xs text-muted-foreground">
      To stream and keep history like the Q&A page: create a conversation with{" "}
      <code className="font-mono">POST /conversations</code>, then send{" "}
      <code className="font-mono">POST /conversations/{"{id}"}/messages</code> (Server-Sent Events).
    </p>
  </section>
);

export const AgentEditor = (props: AgentEditorProps) => {
  const {
    config,
    agent,
    knowledgeBases,
    dataSources,
    drives,
    labels,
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
  } = useAgentEditor(props);
  const isEdit = Boolean(props.agentId);

  return (
    <>
      <PageHeading
        title={isEdit ? (agent?.name ?? "Agent") : "Create agent"}
        description={
          agent
            ? `Created ${formatDateTime(agent.created_at)} · updated ${formatDateTime(agent.updated_at)} · ${agent.n_conversations} conversations`
            : "Pick an LLM, write a system prompt and attach the knowledge bases the agent can read."
        }
        back={{ href: "/agents", label: "Agents" }}
      >
        {agent?.is_mine && (
          <>
            <Button asChild variant="outline">
              <Link href={`/qa?agent=${agent.id}`}>
                <MessagesSquare />
                Chat with agent
              </Link>
            </Button>
            <Button variant="outline" className="hover:text-destructive" onClick={remove}>
              <Trash2 />
              Delete
            </Button>
          </>
        )}
      </PageHeading>
      {agent && !agent.is_mine && <ReadOnlyNotice what="agent" />}

      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {!ready && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {defaultValues && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <AgentForm
            // Đổi sang agent khác thì khởi tạo lại form; lưu xong form tự reset về giá trị vừa lưu.
            key={agent?.id ?? "new"}
            isEdit={isEdit}
            defaultValues={defaultValues}
            config={config}
            knowledgeBases={knowledgeBases}
            dataSources={dataSources}
            drives={drives}
            labels={labels}
            onCreateLabel={createLabel}
            onSubmit={submit}
          />
          <aside className="studio-agent-aside grid gap-4 xl:sticky xl:top-6 xl:max-h-[calc(100vh-3rem)] xl:overflow-y-auto">
            {snippets && agent ? (
              <Tabs defaultValue="api" className="studio-agent-aside-tabs grid gap-2">
                {agent.is_mine && (
                  <TabsList className="justify-self-start">
                    <TabsTrigger value="api">API</TabsTrigger>
                    <TabsTrigger value="embed">Website embed</TabsTrigger>
                  </TabsList>
                )}
                <TabsContent value="api" className="mt-0">
                  <IntegrationCard
                    agentId={agent.id}
                    snippets={snippets}
                    language={language}
                    onLanguageChange={setLanguage}
                    copied={copied}
                    onCopy={copySnippet}
                  />
                </TabsContent>
                {agent.is_mine && (
                  <TabsContent value="embed" className="mt-0">
                    <section className={cn(cardVariants(), "p-5")}>
                      <AgentEmbeds agentId={agent.id} />
                    </section>
                  </TabsContent>
                )}
              </Tabs>
            ) : (
              <p className="rounded-xl border border-dashed border-border p-5 text-sm text-muted-foreground">
                Once the agent is created, you will get code to call it from another app.
              </p>
            )}
          </aside>
        </div>
      )}
    </>
  );
};
