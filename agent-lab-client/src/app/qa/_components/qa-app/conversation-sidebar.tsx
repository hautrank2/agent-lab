import {
  Bot,
  Globe,
  ListChecks,
  History,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { AgentAvatar } from "~/app/_components/agent-avatar";
import { badgeVariants } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { ConversationActions } from "./conversation-actions";
import type { ConversationSidebarProps } from "./type";

/** Lịch sử hội thoại: tiêu đề, chip Agent và các nút thao tác riêng. */
export const ConversationSidebar = ({
  agents,
  groups,
  activeId,
  open,
  collapsed,
  loading,
  copyState,
  selecting,
  selectedIds,
  actionPending,
  onToggleSelecting,
  onToggleSelected,
  onToggleSelectAll,
  onDeleteSelected,
  onClose,
  onToggleCollapsed,
  onNewChat,
  onSelect,
  onRename,
  onDelete,
  onCopyJson,
}: ConversationSidebarProps) => {
  const conversationCount = groups.reduce(
    (total, group) => total + group.items.length,
    0,
  );
  const selectedCount = groups.reduce(
    (total, group) => total + group.items.filter((item) => selectedIds.has(item.id)).length,
    0,
  );
  const agentById = new Map((agents ?? []).map((item) => [item.id, item]));

  return (
    <aside
      aria-label="Conversations"
      data-collapsed={collapsed || undefined}
      className={cn(
        "studio-qa-sidebar fixed inset-y-0 left-0 z-40 flex w-72 max-w-[calc(100vw-3rem)] shrink-0 flex-col overflow-hidden rounded-r-3xl border border-sidebar-border bg-sidebar text-sidebar-foreground shadow-elevation-2 transition-[transform,width] duration-200 lg:relative lg:inset-auto lg:translate-x-0 lg:border-l-0",
        collapsed && "lg:w-16",
        open ? "translate-x-0" : "-translate-x-full",
      )}
    >
      <div
        className={cn(
          "studio-qa-sidebar-heading flex shrink-0 items-center gap-3 px-4 pt-5 pb-4",
          collapsed && "lg:justify-center lg:px-0",
        )}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-accent text-sidebar-accent-foreground">
          <History className="size-4" aria-hidden />
        </span>
        <h2
          className={cn(
            "studio-display min-w-0 flex-1 text-base font-semibold",
            collapsed && "lg:hidden",
          )}
        >
          Conversations
        </h2>
        <span
          aria-label={`${conversationCount} saved conversations`}
          className={cn(
            "grid min-w-6 place-items-center rounded-full border border-sidebar-border px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground",
            collapsed && "lg:hidden",
          )}
        >
          {conversationCount}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close list"
          className="grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-sidebar-accent lg:hidden"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className={cn("shrink-0 px-3 pb-4", collapsed && "lg:px-2")}>
        <Button
          type="button"
          onClick={onNewChat}
          aria-label="New conversation"
          title="New conversation"
          className={cn(
            "studio-qa-new-conversation h-11 w-full justify-start gap-2.5 px-4 shadow-elevation-1",
            collapsed && "lg:justify-center lg:px-0",
          )}
        >
          <Plus className="size-4" />
          <span className={cn(collapsed && "lg:hidden")}>New conversation</span>
        </Button>
      </div>

      {conversationCount > 0 && (
        <div className={cn("grid shrink-0 gap-2 px-3 pb-3", collapsed && "lg:hidden")}>
          <div className="flex items-center justify-between gap-2">
            <Button type="button" variant="ghost" size="sm" disabled={actionPending} onClick={onToggleSelecting}>
              <ListChecks className="size-4" />
              {selecting ? "Cancel selection" : "Select conversations"}
            </Button>
            {selecting && <span role="status" className="text-xs text-muted-foreground">{selectedCount} selected</span>}
          </div>
          {selecting && (
            <div className="flex items-center justify-between gap-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={selectedCount === conversationCount}
                  ref={(node) => { if (node) node.indeterminate = selectedCount > 0 && selectedCount < conversationCount; }}
                  onChange={onToggleSelectAll}
                  disabled={actionPending}
                  className="size-4 accent-primary"
                />
                Select all
              </label>
              <Button type="button" variant="destructive" size="sm" disabled={actionPending || selectedCount === 0} onClick={onDeleteSelected}>
                <Trash2 className="size-3.5" />
                Delete ({selectedCount})
              </Button>
            </div>
          )}
        </div>
      )}

      <nav
        id="qa-conversation-history"
        aria-label="Conversation history"
        className={cn(
          "studio-qa-history min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pb-4",
          collapsed && "lg:px-2",
        )}
      >
        {copyState?.status === "error" && (
          <p
            role="alert"
            className={cn(
              "break-words px-2 py-2 text-xs text-destructive",
              collapsed && "lg:sr-only",
            )}
          >
            {copyState.error}
          </p>
        )}
        <p role="status" className="sr-only">
          {copyState?.status === "copying"
            ? "Copying conversation JSON…"
            : copyState?.status === "copied"
              ? "Conversation JSON copied to clipboard."
              : ""}
        </p>
        {loading && groups.length === 0 && (
          <p className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground">
            <Spinner className="size-3.5 shrink-0" />
            <span className={cn(collapsed && "lg:sr-only")}>Loading…</span>
          </p>
        )}
        {!loading && groups.length === 0 && (
          <div className="studio-qa-history-empty grid justify-items-center gap-3 py-8 text-center text-muted-foreground">
            <MessageSquare className="size-5" aria-hidden />
            <p className={cn("text-sm", collapsed && "lg:sr-only")}>
              No conversations yet.
            </p>
          </div>
        )}
        {groups.map((group) => (
          <section
            key={group.label}
            aria-label={group.label}
            className="studio-qa-history-group mb-5 grid min-w-0 gap-2"
          >
            <div
              className={cn(
                "flex items-center gap-3 px-2 pt-1 pb-1",
                collapsed && "lg:sr-only",
              )}
            >
              <h3 className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {group.label}
              </h3>
              <span className="h-px flex-1 bg-sidebar-border" aria-hidden />
            </div>
            {group.items.map((conversation) => {
              const active = conversation.id === activeId;
              const convAgent = agentById.get(conversation.agent_id);
              return (
                <div
                  key={conversation.id}
                  data-conversation-id={conversation.id}
                  className={cn(
                    "studio-qa-conversation group/item relative min-w-0 overflow-hidden rounded-2xl border transition-[background-color,border-color,box-shadow] duration-200",
                    active
                      ? "border-primary/25 bg-sidebar-accent shadow-elevation-1"
                      : "border-transparent hover:border-sidebar-border hover:bg-sidebar-accent/50",
                    selecting && selectedIds.has(conversation.id) && "border-primary/50 bg-primary/10",
                    collapsed && "lg:rounded-xl",
                  )}
                >
                  <div
                    className={cn(
                      "studio-qa-conversation-link relative grid w-full min-w-0 gap-2.5 rounded-[inherit] p-3 text-left",
                      collapsed &&
                        "lg:min-h-11 lg:place-items-center lg:gap-0 lg:px-0 lg:py-3",
                      selecting && "pl-10",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => selecting ? onToggleSelected(conversation.id) : onSelect(conversation)}
                      disabled={actionPending}
                      aria-pressed={selecting ? selectedIds.has(conversation.id) : undefined}
                      aria-current={active ? "page" : undefined}
                      aria-label={`${conversation.title} · ${conversation.agent_name}`}
                      title={collapsed ? `${conversation.title} · ${conversation.agent_name}` : undefined}
                      className="absolute inset-0 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-primary"
                    />
                    {selecting && (
                      <input
                        type="checkbox"
                        checked={selectedIds.has(conversation.id)}
                        onChange={() => onToggleSelected(conversation.id)}
                        disabled={actionPending}
                        aria-label={`Select ${conversation.title}`}
                        className={cn("absolute top-4 left-3 z-10 size-4 accent-primary", collapsed && "lg:hidden")}
                      />
                    )}
                    <AgentAvatar
                      name={convAgent?.name ?? conversation.agent_name}
                      color={convAgent?.color ?? "sky"}
                      icon={convAgent?.icon}
                      size="sm"
                      className={cn("pointer-events-none relative hidden", collapsed && "lg:grid")}
                    />
                    <span
                      className={cn(
                        "pointer-events-none relative min-w-0 line-clamp-2 text-pretty break-words [overflow-wrap:anywhere] text-sm font-medium leading-5",
                        collapsed && "lg:hidden",
                      )}
                    >
                      {conversation.title}
                    </span>

                    <div className={cn("pointer-events-none relative flex min-w-0 items-center justify-between gap-2", collapsed && "lg:hidden")}>
                      <span
                        title={`Agent: ${conversation.agent_name}`}
                        className={cn(
                          badgeVariants({ variant: "secondary" }),
                          "studio-qa-agent-chip w-fit min-w-0 max-w-full gap-1.5 rounded-full px-2 py-0.5 text-[11px] leading-4",
                          active && "bg-sidebar text-sidebar-foreground",
                          collapsed && "lg:hidden",
                        )}
                      >
                        <Bot
                          className="size-3 shrink-0 text-primary"
                          aria-hidden
                        />
                        <span className="truncate">
                          {conversation.agent_name}
                        </span>
                        {conversation.source === "embed" && (
                          <span
                            className="studio-qa-embed-mark flex shrink-0 items-center gap-0.5 text-muted-foreground"
                            title="Visitor conversation from the website embed"
                          >
                            <Globe className="size-3" aria-hidden />
                            Website
                          </span>
                        )}
                      </span>
                      {!selecting && <ConversationActions
                        conversation={conversation}
                        copyState={copyState}
                        onRename={onRename}
                        onDelete={onDelete}
                        onCopyJson={onCopyJson}
                      />}
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </nav>

      <div className="studio-qa-sidebar-footer hidden shrink-0 border-t border-sidebar-border p-3 lg:block">
        <Button
          type="button"
          variant="ghost"
          onClick={onToggleCollapsed}
          aria-label={
            collapsed
              ? "Expand conversation history"
              : "Collapse conversation history"
          }
          aria-expanded={!collapsed}
          aria-controls="qa-conversation-history"
          title={
            collapsed
              ? "Expand conversation history"
              : "Collapse conversation history"
          }
          className={cn(
            "h-10 w-full justify-start gap-2.5 border border-sidebar-border px-3 text-xs text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4 shrink-0" />
          ) : (
            <PanelLeftClose className="size-4 shrink-0" />
          )}
          <span className={cn(collapsed && "hidden")}>Collapse history</span>
        </Button>
      </div>
    </aside>
  );
};
