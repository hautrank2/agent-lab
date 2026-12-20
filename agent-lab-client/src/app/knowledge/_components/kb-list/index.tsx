"use client";

import { CircleAlert, Library, Plus } from "lucide-react";
import Link from "next/link";

import { DatabaseBanner } from "~/app/_components/database-banner";
import { PageHeading } from "~/app/_components/page-heading";
import { OwnerScopeFilter, SharedBadge } from "~/components/shared/owner-scope";
import { ViewModeToggle } from "~/components/shared/view-mode-toggle";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime } from "~/lib/format";
import { cn } from "~/lib/utils";
import { KbFormDialog } from "../kb-form";
import { defaultKbValues, useKbList } from "./hook";

export const KbList = () => {
  const {
    items,
    error,
    creating,
    setCreating,
    create,
    scope,
    viewMode,
    setViewMode,
    changeScope,
  } = useKbList();

  return (
    <>
      <PageHeading
        title="Knowledge base"
        description="A knowledge base is a set of documents sharing one embedding model and chunking strategy. Agents are attached to one or more knowledge bases to read from."
      >
        <Button onClick={() => setCreating(true)}>
          <Plus />
          Create knowledge base
        </Button>
      </PageHeading>
      <DatabaseBanner />
      <div className="studio-kb-toolbar flex flex-wrap items-center justify-between gap-2">
        <OwnerScopeFilter value={scope} onChange={changeScope} />
        <ViewModeToggle value={viewMode} onChange={setViewMode} />
      </div>

      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {!items && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {items && items.length === 0 && (
        <div className="studio-empty grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
            <Library className="size-6" />
          </span>
          <p className="studio-display text-lg font-semibold">
            No knowledge bases yet
          </p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Create a knowledge base, upload a few documents, then attach it to an agent.
          </p>
          <Button onClick={() => setCreating(true)}>
            <Plus />
            Create your first knowledge base
          </Button>
        </div>
      )}

      {items && items.length > 0 && viewMode === "table" && (
        <div className={cn(cardVariants(), "studio-kb-list overflow-x-auto")}>
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr className="border-b border-border/60">
                <th scope="col" className="px-4 py-3 font-medium">
                  Name
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Documents
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Chunks
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Embedding / Chunk
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((kb) => (
                <tr
                  key={kb.id}
                  data-kb-id={kb.id}
                  className="hover:bg-muted/30"
                >
                  <td className="max-w-sm px-4 py-3">
                    <Link
                      href={`/knowledge/${kb.id}`}
                      className="flex min-w-0 items-start gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                        <Library className="size-4" />
                      </span>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-semibold hover:text-primary">
                            {kb.name}
                          </span>
                          {!kb.is_mine && <SharedBadge />}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {kb.description || "No description"}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums">
                    <b className="font-medium text-foreground">{kb.n_ready}</b>
                    <span className="text-muted-foreground">
                      /{kb.n_documents} ready
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs font-medium tabular-nums">
                    {kb.n_chunks}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-muted-foreground">
                    <span>{kb.embedding_model}</span>
                    <span className="block text-[11px]">
                      {kb.chunk_size}/{kb.chunk_overlap}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {formatDateTime(kb.updated_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items && items.length > 0 && viewMode === "grid" && (
        <ul className="studio-kb-list grid gap-3 md:grid-cols-2">
          {items.map((kb) => (
            <li key={kb.id} data-kb-id={kb.id}>
              <Link
                href={`/knowledge/${kb.id}`}
                className={cn(
                  cardVariants(),
                  "grid h-full gap-3 p-5 hover:border-primary/60 hover:shadow-elevation-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
                )}
              >
                <span className="flex items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                    <Library className="size-5" />
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="studio-display truncate text-lg font-semibold">
                        {kb.name}
                      </span>
                      {!kb.is_mine && <SharedBadge />}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {kb.description || "No description"}
                    </span>
                  </span>
                </span>
                <span className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    <b className="text-foreground">{kb.n_ready}</b>/
                    {kb.n_documents} documents ready
                  </span>
                  <span>
                    <b className="text-foreground">{kb.n_chunks}</b> chunk
                  </span>
                  <span className="font-mono">
                    {kb.embedding_model} · {kb.chunk_size}/{kb.chunk_overlap}
                  </span>
                  <span className="ml-auto">
                    Updated {formatDateTime(kb.updated_at)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <KbFormDialog
        open={creating}
        onOpenChange={setCreating}
        isEdit={false}
        defaultValues={defaultKbValues}
        onSubmit={create}
      />
    </>
  );
};
