"use client";

import {
  Bot,
  CircleAlert,
  Copy,
  Library,
  MessagesSquare,
  Plus,
  Tags,
} from "lucide-react";
import Link from "next/link";

import { AgentAvatar } from "~/app/_components/agent-avatar";
import { DatabaseBanner } from "~/app/_components/database-banner";
import { PageHeading } from "~/app/_components/page-heading";
import { LabelBadges, LabelPicker } from "~/components/shared/label-picker";
import { OwnerScopeFilter, SharedBadge } from "~/components/shared/owner-scope";
import { ViewModeToggle } from "~/components/shared/view-mode-toggle";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { LabelManager } from "../label-manager";
import { useAgentList } from "./hook";

export const AgentList = () => {
  const {
    agents,
    visibleAgents,
    labels,
    labelIds,
    setLabelIds,
    managingLabels,
    setManagingLabels,
    reload,
    error,
    kbNames,
    duplicate,
    duplicatingId,
    duplicatedAgent,
    scope,
    viewMode,
    setViewMode,
    changeScope,
  } = useAgentList();

  return (
    <>
      <PageHeading
        title="Agents"
        description="An agent is an assistant configuration: which LLM, which system prompt, which knowledge bases. Several agents sharing a knowledge base with different models / prompts is how you compare models."
      >
        <Button asChild>
          <Link href="/agents/new">
            <Plus />
            Create agent
          </Link>
        </Button>
      </PageHeading>
      <DatabaseBanner />
      <div className="studio-agent-toolbar flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <OwnerScopeFilter value={scope} onChange={changeScope} />
          {labels.length > 0 && (
            <LabelPicker
              className="studio-agent-label-filter"
              placeholder="Filter by label"
              options={labels}
              value={labelIds}
              onChange={setLabelIds}
            />
          )}
          <Button variant="ghost" size="sm" onClick={() => setManagingLabels(true)}>
            <Tags />
            Manage labels
          </Button>
        </div>
        <ViewModeToggle value={viewMode} onChange={setViewMode} />
      </div>
      {duplicatedAgent && (
        <p role="status" className="text-sm text-muted-foreground">
          Created{" "}
          <Link
            href={`/agents/${duplicatedAgent.id}`}
            className="font-medium text-primary underline underline-offset-4"
          >
            {duplicatedAgent.name}
          </Link>
          . Configure the copy to make it your own.
        </p>
      )}

      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {!agents && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {agents && agents.length === 0 && (
        <div className="studio-empty grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
            <Bot className="size-6" />
          </span>
          <p className="studio-display text-lg font-semibold">No agents yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Create an agent, pick an LLM and attach knowledge bases, then ask it
            on the Q&A page.
          </p>
          <Button asChild>
            <Link href="/agents/new">
              <Plus />
              Create your first agent
            </Link>
          </Button>
        </div>
      )}

      {agents && agents.length > 0 && visibleAgents.length === 0 && (
        <p className="studio-agent-no-match text-sm text-muted-foreground">
          No agent has all the selected labels.
        </p>
      )}

      {visibleAgents.length > 0 && viewMode === "table" && (
        <div
          className={cn(cardVariants(), "studio-agent-list overflow-x-auto")}
        >
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr className="border-b border-border/60">
                <th scope="col" className="px-4 py-3 font-medium">
                  Agent
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Model
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Knowledge bases
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Params
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {visibleAgents.map((agent) => {
                const names = kbNames(agent.knowledge_base_ids);
                return (
                  <tr
                    key={agent.id}
                    data-agent-id={agent.id}
                    className="hover:bg-muted/30"
                  >
                    <td className="min-w-60 max-w-xs px-4 py-3">
                      <Link
                        href={`/agents/${agent.id}`}
                        className="flex min-w-0 items-start gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <AgentAvatar
                          name={agent.name}
                          icon={agent.icon}
                          color={agent.color}
                          size="sm"
                        />
                        <span className="grid min-w-0 gap-0.5">
                          <span className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-semibold hover:text-primary">
                              {agent.name}
                            </span>
                            {!agent.is_mine && <SharedBadge />}
                          </span>
                          <span className="truncate text-xs text-muted-foreground">
                            {agent.description || "No description"}
                          </span>
                          <LabelBadges labels={agent.labels} className="mt-1" />
                        </span>
                      </Link>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                      <span className="text-foreground">
                        {agent.model || "default"}
                      </span>
                      <span className="block text-[11px]">{agent.provider}</span>
                    </td>
                    <td className="max-w-52 px-4 py-3 text-xs text-muted-foreground">
                      <span
                        className="block truncate"
                        title={names.length > 0 ? names.join(", ") : undefined}
                      >
                        {names.length > 0 ? names.join(", ") : "None"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground tabular-nums">
                      top_k {agent.top_k} · T {agent.temperature}
                      <span className="block">effort {agent.effort ?? "default"}</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/agents/${agent.id}`}>
                            {agent.is_mine ? "Configure" : "View"}
                          </Link>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={duplicatingId !== null}
                          aria-label={`Duplicate ${agent.name}`}
                          aria-busy={duplicatingId === agent.id}
                          onClick={() => void duplicate(agent)}
                        >
                          {duplicatingId === agent.id ? <Spinner /> : <Copy />}
                          {duplicatingId === agent.id
                            ? "Duplicating…"
                            : "Duplicate"}
                        </Button>
                        {agent.is_mine && (
                          <Button asChild size="sm">
                            <Link href={`/qa?agent=${agent.id}`}>
                              <MessagesSquare />
                              Chat ({agent.n_conversations})
                            </Link>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {visibleAgents.length > 0 && viewMode === "grid" && (
        <ul className="studio-agent-list grid gap-3 md:grid-cols-2">
          {visibleAgents.map((agent) => {
            const names = kbNames(agent.knowledge_base_ids);
            return (
              <li
                key={agent.id}
                data-agent-id={agent.id}
                className={cn(cardVariants(), "grid gap-4 p-5")}
              >
                <Link
                  href={`/agents/${agent.id}`}
                  className="flex items-start gap-3"
                >
                  <AgentAvatar
                    name={agent.name}
                    icon={agent.icon}
                    color={agent.color}
                  />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="studio-display truncate text-lg font-semibold hover:text-primary">
                        {agent.name}
                      </span>
                      {!agent.is_mine && <SharedBadge />}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {agent.description || "No description"}
                    </span>
                    <LabelBadges labels={agent.labels} className="mt-1" />
                  </span>
                </Link>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="font-mono">
                    {agent.provider} · {agent.model || "default"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Library className="size-3.5" />
                    {names.length > 0 ? names.join(", ") : "no knowledge base"}
                  </span>
                  <span>
                    top_k {agent.top_k} · T {agent.temperature} · effort{" "}
                    {agent.effort ?? "default"}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/agents/${agent.id}`}>
                      {agent.is_mine ? "Configure" : "View"}
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={duplicatingId !== null}
                    aria-label={`Duplicate ${agent.name}`}
                    aria-busy={duplicatingId === agent.id}
                    onClick={() => void duplicate(agent)}
                  >
                    {duplicatingId === agent.id ? <Spinner /> : <Copy />}
                    {duplicatingId === agent.id ? "Duplicating…" : "Duplicate"}
                  </Button>
                  {/* Q&A chỉ dùng agent của chính mình; agent người khác thì Duplicate. */}
                  {agent.is_mine && (
                    <Button asChild size="sm">
                      <Link href={`/qa?agent=${agent.id}`}>
                        <MessagesSquare />
                        Chat ({agent.n_conversations})
                      </Link>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {managingLabels && (
        <LabelManager onClose={() => setManagingLabels(false)} onChanged={reload} />
      )}
    </>
  );
};
