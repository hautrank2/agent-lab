"use client";

import { Pencil, Trash2 } from "lucide-react";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";

import { useLabelManager } from "./hook";
import type { LabelManagerProps } from "./type";

/** Đổi tên / xoá label. Tạo mới nằm ở ô Labels trong form agent. */
export const LabelManager = (props: LabelManagerProps) => {
  const m = useLabelManager(props);

  return (
    <Dialog open onOpenChange={(open) => !open && !m.busy && props.onClose()}>
      <DialogContent className="studio-label-manager sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Labels</DialogTitle>
          <DialogDescription>
            Renaming keeps the label id. Deleting removes the label from your agents; the agents
            stay. Create labels in the agent form.
          </DialogDescription>
        </DialogHeader>
        {m.error && (
          <p role="alert" className="text-sm text-destructive">
            {m.error}
          </p>
        )}
        {!m.labels && !m.error && <Spinner />}
        {m.labels?.length === 0 && (
          <p className="text-sm text-muted-foreground">No labels yet.</p>
        )}
        <ul className="studio-label-manager-list grid max-h-80 divide-y divide-border/50 overflow-y-auto">
          {m.labels?.map((label) => (
            <li key={label.id} className="flex min-w-0 items-center gap-2 p-1 py-2">
              {m.editing?.id === label.id ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-2"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void m.rename();
                  }}
                >
                  <Input
                    autoFocus
                    aria-label="Label title"
                    maxLength={40}
                    value={m.editing.title}
                    onChange={(event) => m.setEditing({ id: label.id, title: event.target.value })}
                  />
                  <Button type="submit" size="sm" disabled={m.busy || !m.editing.title.trim()}>
                    Save
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => m.setEditing(null)}
                  >
                    Cancel
                  </Button>
                </form>
              ) : (
                <>
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-sm font-medium">{label.title}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      <code className="font-mono">{label.id}</code> · {label.n_agents} agents
                    </span>
                  </span>
                  {m.deletingId === label.id ? (
                    <>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={m.busy}
                        onClick={() => void m.remove(label.id)}
                      >
                        Delete
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => m.setDeletingId(null)}>
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Rename ${label.title}`}
                        onClick={() => m.setEditing({ id: label.id, title: label.title })}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${label.title}`}
                        onClick={() => m.setDeletingId(label.id)}
                      >
                        <Trash2 />
                      </Button>
                    </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
};
