"use client";

import { Pencil, Plus, Trash2, Wrench } from "lucide-react";

import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { useSourceTools } from "./hook";
import { ToolForm } from "./tool-form";
import type { SourceToolsProps } from "./type";

/** Tool tự tạo của một data source: agent gọi theo tên thay vì tự viết truy vấn. */
export const SourceTools = ({ source, onChanged }: SourceToolsProps) => {
  const t = useSourceTools({ source, onChanged });

  return (
    <section
      aria-label="Tools"
      className={cn(cardVariants(), "studio-data-source-tools grid gap-4 p-5")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid flex-1 basis-60 gap-0.5">
          <h2 className="studio-display text-lg font-semibold">Tools</h2>
          <p className="text-sm text-muted-foreground">
            Queries you prepare for the agent. It can still write its own query when no tool fits.
          </p>
        </div>
        {source.is_mine && (
          <Button
            variant="secondary"
            className="studio-tool-add"
            onClick={() => t.setEditing("new")}
          >
            <Plus /> Add tool
          </Button>
        )}
      </div>
      {source.tools.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No tools yet.
        </p>
      ) : (
        <ul className="grid gap-2">
          {source.tools.map((tool) => (
            <li
              key={tool.id}
              className="studio-tool-row flex items-start gap-3 rounded-xl border border-border p-3 text-sm"
            >
              <Wrench className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
              <div className="grid min-w-0 flex-1 gap-0.5">
                <p className="font-mono text-[13px] break-words">
                  <span className="font-medium">{tool.name}</span>
                  <span className="text-muted-foreground">
                    ({tool.parameters.map((p) => `${p.name}${p.required ? "" : "?"}`).join(", ")})
                  </span>
                </p>
                <p className="break-words text-muted-foreground">{tool.description}</p>
              </div>
              {source.is_mine && (
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="studio-tool-edit"
                    aria-label={`Edit ${tool.name}`}
                    onClick={() => t.setEditing(tool)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="studio-tool-delete"
                    aria-label={`Delete ${tool.name}`}
                    onClick={() => t.askDelete(tool)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {t.editing && (
        <ToolForm
          source={source}
          initial={t.editing === "new" ? undefined : t.editing}
          onChanged={onChanged}
          onClose={() => t.setEditing(null)}
        />
      )}
      <ConfirmDialog
        open={t.deleting !== null}
        onOpenChange={(open) => !open && t.askDelete(null)}
        title={`Delete ${t.deleting?.name ?? "this tool"}?`}
        description={t.error ?? "Agents can no longer call it. Past test runs keep their results."}
        confirmLabel="Delete"
        destructive
        busy={t.busy}
        onConfirm={() => void t.remove()}
      />
    </section>
  );
};
