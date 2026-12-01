"use client";

import { Bot, Cpu, CircleAlert, History, Settings2 } from "lucide-react";
import Link from "next/link";
import { AgentAvatar } from "~/app/_components/agent-avatar";
import { DatabaseBanner } from "~/app/_components/database-banner";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { Composer } from "./composer";
import { ConversationActionDialog } from "./conversation-action-dialog";
import { ConversationSidebar } from "./conversation-sidebar";
import { useQaApp } from "./hook";
import { MessageItem } from "./message-item";

export const QaApp = () => {
  const {
    agents,
    agent,
    agentId,
    agentMissing,
    chooseAgent,
    groups,
    listLoading,
    listError,
    conversationId,
    activeConversation,
    messages,
    threadLoading,
    threadError,
    threadRef,
    input,
    setInput,
    sending,
    send,
    stop,
    newChat,
    selectConversation,
    renameConversation,
    deleteConversation,
    conversationCopyState,
    copyConversationJson,
    conversationAction,
    conversationTitle,
    setConversationTitle,
    actionPending,
    actionError,
    closeConversationAction,
    submitConversationAction,
    copiedId,
    copyMessage,
    handleKeyDown,
    sidebarOpen,
    openSidebar,
    closeSidebar,
    llmOptions,
    selectedLlm,
    agentLlmValue,
    agentLlmLabel,
    chooseLlm,
  } = useQaApp();

  const empty = messages.length === 0 && !threadLoading;
  const noAgents = agents !== null && agents.length === 0;
  const composer = (
    <Composer
      value={input}
      onChange={setInput}
      onKeyDown={handleKeyDown}
      onSend={() => send()}
      onStop={stop}
      sending={sending}
      disabled={!agent || agentMissing}
      placeholder={agent ? `Ask ${agent.name}…` : "Pick an agent first"}
    />
  );

  return (
    <div className="studio-qa flex h-full overflow-hidden">
      <ConversationSidebar
        groups={groups}
        activeId={conversationId}
        open={sidebarOpen}
        loading={listLoading}
        copyState={conversationCopyState}
        onClose={closeSidebar}
        onNewChat={newChat}
        onSelect={selectConversation}
        onRename={renameConversation}
        onDelete={deleteConversation}
        onCopyJson={copyConversationJson}
      />
      <ConversationActionDialog
        conversationAction={conversationAction}
        conversationTitle={conversationTitle}
        setConversationTitle={setConversationTitle}
        actionPending={actionPending}
        actionError={actionError}
        closeConversationAction={closeConversationAction}
        submitConversationAction={submitConversationAction}
      />
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close list"
          onClick={closeSidebar}
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="studio-qa-topbar flex items-center gap-2 px-3 py-2.5 sm:px-5">
          <button
            type="button"
            onClick={openSidebar}
            aria-label="Open conversation history"
            className="grid size-9 place-items-center rounded-md hover:bg-accent lg:hidden"
          >
            <History className="size-5" />
          </button>

          {conversationId ? (
            <div className="flex min-w-0 items-center gap-2">
              {agent && <AgentAvatar name={agent.name} color={agent.color} size="sm" />}
              <span className="truncate text-sm font-medium">
                {activeConversation?.title ?? "Conversation"}
              </span>
              <span className="hidden truncate text-xs text-muted-foreground sm:inline">
                · {agent?.name ?? activeConversation?.agent_name}
              </span>
            </div>
          ) : (
            agents &&
            agents.length > 0 && (
              <Select value={agentId ?? undefined} onValueChange={chooseAgent}>
                <SelectTrigger className="h-9 w-auto max-w-72 border-none bg-transparent font-medium shadow-none hover:bg-accent">
                  <SelectValue placeholder="Pick an agent" />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      <span className="flex items-center gap-2">
                        <AgentAvatar name={item.name} color={item.color} size="sm" />
                        {item.name}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          )}

          {agent && (
            <Select value={selectedLlm} onValueChange={chooseLlm}>
              <SelectTrigger
                aria-label="LLM for the next questions"
                title="Switch the LLM for the next questions — the agent is not changed"
                className="studio-qa-llm ml-auto h-9 w-auto max-w-64 gap-1.5 border-none bg-transparent font-mono text-xs shadow-none hover:bg-accent"
              >
                <Cpu className="size-3.5 shrink-0 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value={agentLlmValue} className="font-mono text-xs">
                  {agentLlmLabel}
                  <span className="text-muted-foreground">· agent default</span>
                </SelectItem>
                {llmOptions
                  .filter((option) => option.value !== agentLlmValue)
                  .map((option) => (
                    <SelectItem key={option.value} value={option.value} className="font-mono text-xs">
                      {option.label}
                      {option.hint && (
                        <span className="text-muted-foreground">· {option.hint}</span>
                      )}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          )}
          {agent && (
            <Button asChild variant="ghost" size="sm" className="text-muted-foreground">
              <Link href={`/agents/${agent.id}`}>
                <Settings2 />
                <span className="hidden sm:inline">Agent settings</span>
              </Link>
            </Button>
          )}
        </header>

        <div ref={threadRef} className="studio-qa-thread flex-1 overflow-y-auto">
          <div
            className={cn(
              "mx-auto grid w-full max-w-3xl gap-8 px-4 sm:px-6",
              empty ? "min-h-full content-center py-10" : "py-6"
            )}
          >
            <DatabaseBanner />
            {(listError || threadError) && (
              <p className="flex gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                {threadError ?? listError}
              </p>
            )}

            {noAgents && (
              <div className="grid justify-items-center gap-3 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
                  <Bot className="size-6" />
                </span>
                <p className="studio-serif text-2xl font-semibold">No agents yet</p>
                <p className="max-w-sm text-sm text-muted-foreground">
                  Create a knowledge base, upload documents and create an agent in the Studio first.
                </p>
                <Button asChild>
                  <Link href="/agents/new">Open Studio</Link>
                </Button>
              </div>
            )}

            {agents === null && !listError && (
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Loading agents…
              </p>
            )}

            {threadLoading && (
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Loading conversation…
              </p>
            )}

            {empty && agent && (
              <div className="studio-qa-welcome grid gap-6">
                <div className="grid justify-items-center gap-3 text-center">
                  <AgentAvatar name={agent.name} color={agent.color} size="lg" />
                  <h1 className="studio-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                    Ask {agent.name}
                  </h1>
                  {agent.description && (
                    <p className="max-w-lg text-sm leading-6 text-muted-foreground">{agent.description}</p>
                  )}
                  <p className="font-mono text-[11px] text-muted-foreground">
                    {agent.provider} · {agent.model || "default model"} ·{" "}
                    {agent.knowledge_base_ids.length > 0
                      ? `reads ${agent.knowledge_base_ids.length} knowledge base(s)`
                      : "no RAG"}
                  </p>
                </div>
                {composer}
                {agent.suggestions.length > 0 && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {agent.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => send(suggestion)}
                        className="rounded-full border border-border bg-card px-3.5 py-1.5 text-sm text-foreground/80 transition-colors hover:border-primary/50 hover:text-foreground"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((message) => (
              <MessageItem
                key={message.id}
                message={message}
                agent={agent}
                copied={copiedId === message.id}
                onCopy={() => copyMessage(message)}
              />
            ))}
          </div>
        </div>

        {!empty && (
          <div className="studio-qa-dock px-4 pb-4 sm:px-6">
            <div className="mx-auto grid w-full max-w-3xl gap-1.5">
              {agentMissing ? (
                <p className="text-center text-sm text-muted-foreground">
                  The agent of this conversation was deleted. Start a new conversation.
                </p>
              ) : (
                composer
              )}
              <p className="text-center text-[11px] text-muted-foreground">
                Answers rely only on the retrieved passages and database queries. Open them under each answer to
                check.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
