import { Check, ClipboardCopy, Pencil, Plus, Trash2, X } from "lucide-react";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import type { ConversationSidebarProps } from "./type";

/** Cột lịch sử của Q&A: tạo cuộc trò chuyện mới + lịch sử hội thoại nhóm theo ngày. */
export const ConversationSidebar = ({
  groups,
  activeId,
  open,
  loading,
  copyState,
  onClose,
  onNewChat,
  onSelect,
  onRename,
  onDelete,
  onCopyJson,
}: ConversationSidebarProps) => (
  <aside
    className={cn(
      "studio-qa-sidebar fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:translate-x-0",
      open ? "translate-x-0 shadow-xl" : "-translate-x-full"
    )}
  >
    {/* Logo, nút về Studio và đổi theme đã có ở sidebar console — ở đây chỉ còn lịch sử. */}
    <div className="flex items-center justify-between gap-2 px-4 pt-4 pb-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Conversations
      </p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close list"
        className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent lg:hidden"
      >
        <X className="size-4" />
      </button>
    </div>

    <div className="px-3 pb-2">
      <button
        type="button"
        onClick={onNewChat}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors hover:bg-sidebar-accent"
      >
        <span className="grid size-6 place-items-center rounded-full bg-primary text-primary-foreground">
          <Plus className="size-3.5" />
        </span>
        New conversation
      </button>
    </div>

    <nav aria-label="Conversation history" className="studio-qa-history flex-1 overflow-y-auto px-3 pb-4">
      {copyState?.status === "error" && (
        <p role="alert" className="break-words px-2.5 py-2 text-xs text-destructive">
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
        <p className="flex items-center gap-2 px-2.5 py-2 text-xs text-muted-foreground">
          <Spinner className="size-3.5" /> Loading…
        </p>
      )}
      {!loading && groups.length === 0 && (
        <p className="px-2.5 py-2 text-xs text-muted-foreground">No conversations yet.</p>
      )}
      {groups.map((group) => (
        <div key={group.label} className="mt-3 grid gap-0.5">
          <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {group.label}
          </p>
          {group.items.map((conversation) => {
            const active = conversation.id === activeId;
            const copying = copyState?.id === conversation.id && copyState.status === "copying";
            const copied = copyState?.id === conversation.id && copyState.status === "copied";
            return (
              <div
                key={conversation.id}
                data-conversation-id={conversation.id}
                className={cn(
                  "group/item flex items-center rounded-lg transition-colors",
                  active ? "bg-sidebar-accent" : "hover:bg-sidebar-accent/60"
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conversation)}
                  aria-current={active ? "page" : undefined}
                  className="grid min-w-0 flex-1 px-2.5 py-1.5 text-left"
                >
                  <span className="truncate text-sm">{conversation.title}</span>
                  <span className="truncate text-[11px] text-muted-foreground">
                    {conversation.agent_name}
                  </span>
                </button>
                <span className={cn(
                  "flex shrink-0 gap-0.5 pr-1 transition-opacity group-hover/item:opacity-100 group-focus-within/item:opacity-100",
                  copying || copied ? "opacity-100" : "opacity-0"
                )}>
                  <button
                    type="button"
                    onClick={() => onCopyJson(conversation)}
                    aria-label={`Copy JSON of ${conversation.title}`}
                    title={copied ? "JSON copied" : "Copy conversation JSON"}
                    disabled={copyState?.status === "copying"}
                    className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
                  >
                    {copying ? <Spinner className="size-3.5" /> : copied ? <Check className="size-3.5 text-primary" /> : <ClipboardCopy className="size-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRename(conversation)}
                    aria-label={`Rename ${conversation.title}`}
                    className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <Pencil className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(conversation)}
                    aria-label={`Delete ${conversation.title}`}
                    className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-destructive"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      ))}
    </nav>
  </aside>
);
