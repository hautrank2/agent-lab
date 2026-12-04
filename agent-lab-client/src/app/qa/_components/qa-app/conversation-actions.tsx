import { Check, ClipboardCopy, Pencil, Trash2 } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import type { ConversationActionsProps } from "./type";

export const ConversationActions = ({
  conversation,
  copyState,
  onRename,
  onDelete,
  onCopyJson,
}: ConversationActionsProps) => {
  const copying = copyState?.id === conversation.id && copyState.status === "copying";
  const copied = copyState?.id === conversation.id && copyState.status === "copied";

  return (
    <span
      role="group"
      aria-label="Conversation actions"
      className="studio-qa-conversation-actions pointer-events-auto inline-flex shrink-0 items-center gap-0.5"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 text-muted-foreground hover:bg-sidebar"
        aria-label={`Rename ${conversation.title}`}
        title="Rename"
        onClick={() => onRename(conversation)}
      >
        <Pencil className="size-3.5" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 text-muted-foreground hover:bg-sidebar"
        aria-label={`Copy JSON of ${conversation.title}`}
        title={copied ? "JSON copied" : "Copy JSON"}
        disabled={copyState?.status === "copying"}
        onClick={() => onCopyJson(conversation)}
      >
        {copying ? (
          <Spinner className="size-3.5" />
        ) : copied ? (
          <Check className="size-3.5 text-primary" />
        ) : (
          <ClipboardCopy className="size-3.5" />
        )}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 text-muted-foreground hover:bg-sidebar hover:text-destructive"
        aria-label={`Delete ${conversation.title}`}
        title="Delete"
        onClick={() => onDelete(conversation)}
      >
        <Trash2 className="size-3.5" />
      </Button>
    </span>
  );
};
