import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import type { useQaApp } from "./hook";

type ConversationActionDialogProps = Pick<
  ReturnType<typeof useQaApp>,
  | "conversationAction"
  | "conversationTitle"
  | "setConversationTitle"
  | "actionPending"
  | "actionError"
  | "closeConversationAction"
  | "submitConversationAction"
>;

export const ConversationActionDialog = ({
  conversationAction,
  conversationTitle,
  setConversationTitle,
  actionPending,
  actionError,
  closeConversationAction,
  submitConversationAction,
}: ConversationActionDialogProps) => {
  const renaming = conversationAction?.type === "rename";

  return (
    <Dialog
      open={conversationAction !== null}
      onOpenChange={(open) => {
        if (!open) closeConversationAction();
      }}
    >
      <DialogContent className="bg-card backdrop-blur-none">
        <form
          className="grid gap-4"
          aria-busy={actionPending}
          onSubmit={(event) => {
            event.preventDefault();
            void submitConversationAction();
          }}
        >
          <DialogHeader>
            <DialogTitle>{renaming ? "Rename conversation" : "Delete conversation"}</DialogTitle>
            <DialogDescription className="break-words">
              {renaming
                ? "Enter a new name for this conversation."
                : `Delete “${conversationAction?.conversation.title ?? ""}”? This conversation and its messages will be permanently deleted.`}
            </DialogDescription>
          </DialogHeader>

          {renaming && (
            <label className="grid gap-2 text-sm font-medium">
              Conversation name
              <Input
                value={conversationTitle}
                onChange={(event) => setConversationTitle(event.target.value)}
                onFocus={(event) => event.target.select()}
                disabled={actionPending}
                required
              />
            </label>
          )}

          {actionError && (
            <p role="alert" className="text-sm text-destructive">
              {actionError}
            </p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeConversationAction}
              disabled={actionPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={renaming ? "default" : "destructive"}
              disabled={actionPending || (renaming && !conversationTitle.trim())}
            >
              {actionPending && <Spinner />}
              {renaming
                ? actionPending ? "Saving…" : "Save"
                : actionPending ? "Deleting…" : "Delete"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
