"use client";

import { CircleAlert, TriangleAlert } from "lucide-react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { RangeField } from "~/app/_components/range-field";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { embeddingGuideData } from "~/data/embedding-models";
import { cn } from "~/lib/utils";
import { useKbForm } from "./hook";
import type { KbFormDialogProps, KbFormProps } from "./type";

export const KbFormDialog = ({ open, onOpenChange, ...props }: KbFormDialogProps) => (
  <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="flex max-h-[88vh] flex-col gap-0 bg-card p-0 shadow-xl backdrop-blur-none sm:max-w-xl">
      {/* Chỉ mount khi mở: mở lại dialog thì form khởi tạo lại từ defaultValues mới */}
      {open && <KbForm {...props} />}
    </DialogContent>
  </Dialog>
);

export const KbForm = (props: KbFormProps) => {
  const { isEdit } = props;
  const { config } = useStudioConfig();
  const { form, values, reprocess, submitError, handleSubmit, isSubmitting } = useKbForm(props);
  const { register, formState, setValue } = form;
  const errors = formState.errors;

  return (
    <form
      onSubmit={form.handleSubmit(handleSubmit)}
      noValidate
      className="studio-kb-form flex min-h-0 flex-col"
    >
      <DialogHeader className="border-b border-border px-6 py-4">
        <DialogTitle className="studio-serif text-xl">
          {isEdit ? "Edit knowledge base" : "Create knowledge base"}
        </DialogTitle>
        <DialogDescription>
          All documents in a knowledge base share one embedding model and one chunking strategy.
        </DialogDescription>
      </DialogHeader>

      <div className="grid flex-1 gap-5 overflow-y-auto px-6 py-5">
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Name</span>
          <Input placeholder="e.g. HR policies" {...register("name")} />
          {errors.name && <span className="text-xs text-destructive">{errors.name.message}</span>}
        </label>
        <label className="grid gap-1.5 text-sm">
          <span className="font-medium">Description</span>
          <textarea
            rows={2}
            placeholder="What it holds, which agents use it…"
            className="resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
            {...register("description")}
          />
        </label>

        <fieldset className="grid gap-2 text-sm">
          <legend className="mb-1.5 font-medium">Embedding model</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(config?.embeddings ?? []).map((model) => (
              <label
                key={model.name}
                className={cn(
                  "grid cursor-pointer gap-1 rounded-xl border p-3 transition-colors",
                  values.embedding_model === model.name
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/40"
                )}
              >
                <span className="flex items-center gap-2">
                  <input
                    type="radio"
                    value={model.name}
                    className="accent-primary"
                    {...register("embedding_model")}
                  />
                  <span className="font-medium">{model.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">{model.dim}d</span>
                </span>
                <span className="text-xs leading-5 text-muted-foreground">
                  {embeddingGuideData[model.name]?.tagline ?? model.note}
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-4 sm:grid-cols-2">
          <RangeField
            label="chunk_size (characters)"
            value={values.chunk_size}
            min={200}
            max={3000}
            step={50}
            onChange={(next) => {
              setValue("chunk_size", next, { shouldDirty: true, shouldValidate: true });
              if (values.chunk_overlap * 2 > next) {
                setValue("chunk_overlap", Math.floor(next / 2), { shouldValidate: true });
              }
            }}
            hint="Small: precise hits but little context. Large: the opposite."
          />
          <RangeField
            label="chunk_overlap (characters)"
            value={values.chunk_overlap}
            min={0}
            max={Math.floor(values.chunk_size / 2)}
            step={10}
            onChange={(next) =>
              setValue("chunk_overlap", next, { shouldDirty: true, shouldValidate: true })
            }
            hint="Text repeated between neighbouring chunks. Try it in Lab → Chunking."
          />
        </div>
        {errors.chunk_overlap && (
          <span className="text-xs text-destructive">{errors.chunk_overlap.message}</span>
        )}

        {isEdit && reprocess && (
          <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-5">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            Changing the embedding model or chunking deletes all existing chunks and reprocesses every
            document from the original file (vectors from two different models cannot be compared).
          </p>
        )}
        {submitError && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {submitError}
          </p>
        )}
      </div>

      <DialogFooter className="border-t border-border px-6 py-4">
        <DialogClose asChild>
          <Button type="button" variant="outline">
            Cancel
          </Button>
        </DialogClose>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Spinner />}
          {isEdit ? "Save" : "Create"}
        </Button>
      </DialogFooter>
    </form>
  );
};
