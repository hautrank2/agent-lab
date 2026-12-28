"use client";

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
import { cn } from "~/lib/utils";

import { useTestcaseForm } from "./hook";
import type { TestcaseFormProps } from "./type";

const fieldClass = "grid min-w-0 gap-1.5 text-sm font-medium";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 font-normal outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

/** Thêm hoặc sửa một testcase. */
export const TestcaseForm = ({ kind, initial, onSubmit, onClose }: TestcaseFormProps) => {
  const f = useTestcaseForm({ initial, onSubmit });
  const isSql = kind === "sql";

  return (
    <Dialog open onOpenChange={(open) => !open && !f.busy && onClose()}>
      <DialogContent className="studio-testcase-form max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit test case" : "Add test case"}</DialogTitle>
          <DialogDescription>
            {initial
              ? "Past runs keep the question and answer they were scored with."
              : "The agent only sees the question, never the answer."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void f.submit();
          }}
        >
          <label className={fieldClass}>
            Question
            <textarea
              autoFocus
              rows={3}
              maxLength={8000}
              className={textareaClass}
              value={f.values.question}
              onChange={(event) => f.change({ question: event.target.value })}
            />
          </label>
          <label className={fieldClass}>
            {isSql ? "Correct SQL" : "Expected answer"}
            <textarea
              rows={isSql ? 6 : 4}
              maxLength={20_000}
              spellCheck={!isSql}
              className={cn(textareaClass, isSql && "font-mono text-xs")}
              value={f.values.expected}
              onChange={(event) => f.change({ expected: event.target.value })}
            />
            {!isSql && (
              <span className="text-xs leading-5 font-normal text-muted-foreground">
                List only the facts the answer must have. Extra correct detail is accepted.
              </span>
            )}
          </label>
          <label className={fieldClass}>
            Group (optional)
            <Input
              maxLength={100}
              placeholder="General"
              value={f.values.group}
              onChange={(event) => f.change({ group: event.target.value })}
            />
          </label>
          {f.error && (
            <p role="alert" className="text-sm break-words text-destructive">
              {f.error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={f.busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!f.complete || f.busy}>
              {f.busy && <Spinner />} {initial ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
