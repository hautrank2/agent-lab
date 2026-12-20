"use client";

import {
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Clock,
  CloudDownload,
  Eye,
  FileText,
  Link2,
  ListChecks,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import Link from "next/link";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { PageHeading } from "~/app/_components/page-heading";
import { KbFormDialog } from "~/app/knowledge/_components/kb-form";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { DocumentProcessing } from "~/components/shared/document-processing";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import { formatBytes, formatDateTime } from "~/lib/format";
import { cn } from "~/lib/utils";
import { AddDocumentDialog } from "../add-document-dialog";
import { DocumentViewer } from "../document-viewer";
import { KbSearch } from "../kb-search";
import { KbSyncHook } from "../kb-sync-hook";
import { useKbDetail } from "./hook";
import type { DocumentRowProps, KbDetailProps } from "./type";

const statusData = {
  queued: { label: "Queued", icon: Clock, className: "text-muted-foreground" },
  processing: { label: "Processing", icon: null, className: "text-primary" },
  ready: { label: "Ready", icon: CheckCircle2, className: "text-emerald-600" },
  error: { label: "Error", icon: CircleAlert, className: "text-destructive" },
} as const;

/** Một dòng tài liệu tổng quát trong bảng. */
const DocumentRow = ({
  doc,
  kb,
  busy,
  onView,
  onViewProcessing,
  onReindex,
  onSync,
  onDelete,
}: DocumentRowProps) => {
  const status = statusData[doc.status];
  const StatusIcon = status.icon;
  const working = doc.status === "queued" || doc.status === "processing";
  const hasSteps = working || doc.processing_steps.length > 0;
  const stale =
    doc.status === "ready" &&
    (doc.embedding_model !== kb.embedding_model ||
      doc.chunk_size !== kb.chunk_size ||
      doc.chunk_overlap !== kb.chunk_overlap);

  return (
    <tr
      data-document-id={doc.id}
      className="studio-document-row hover:bg-muted/30"
    >
      <td className="max-w-sm px-4 py-3">
        <div className="flex min-w-0 items-start gap-2.5">
          {doc.source === "url" ? (
            <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          ) : (
            <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          )}
          <div className="grid min-w-0 gap-0.5">
            <span className="truncate font-medium" title={doc.filename}>
              {doc.filename}
            </span>
            {doc.source === "url" && doc.source_url && (
              <a
                href={doc.source_url}
                target="_blank"
                rel="noreferrer"
                className="studio-document-source truncate text-xs text-muted-foreground underline-offset-2 hover:underline"
                title={doc.source_url}
              >
                {doc.source_url}
              </a>
            )}
            {doc.last_sync_error && (
              <span className="truncate text-xs text-destructive" title={doc.last_sync_error}>
                Sync failed: {doc.last_sync_error}
              </span>
            )}
            {doc.error && (
              <span className="truncate text-xs text-destructive" title={doc.error}>
                {doc.error}
              </span>
            )}
            {stale && (
              <span className="text-xs text-amber-600">
                Outdated settings — reprocess needed
              </span>
            )}
          </div>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground tabular-nums">
        <span>{formatBytes(doc.size)}</span>
        {doc.n_pages ? (
          <span className="block text-[11px]">
            {doc.n_pages}{" "}
            {doc.filename.toLowerCase().endsWith(".xlsx") ? "sheets" : "pages"}
          </span>
        ) : null}
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums">
        {doc.status === "ready" ? (
          <span className="font-medium">{doc.n_chunks}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "inline-flex items-center gap-1.5 text-xs font-medium",
              status.className,
            )}
          >
            {StatusIcon ? (
              <StatusIcon className="size-3.5" />
            ) : (
              <Spinner className="size-3.5" />
            )}
            {status.label}
          </span>
          {working && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-6 px-2 text-[11px]"
              onClick={onViewProcessing}
            >
              Details
            </Button>
          )}
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
        {formatDateTime(doc.created_at)}
      </td>
      <td className="whitespace-nowrap px-4 py-3">
        <div className="flex justify-end gap-1">
          {hasSteps && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`View processing steps of ${doc.filename}`}
              title="Processing details"
              onClick={onViewProcessing}
            >
              <ListChecks />
            </Button>
          )}
          <Button asChild variant="ghost" size="icon" className="size-8">
            <Link
              href={`/document/${doc.id}`}
              aria-label={`Open ${doc.filename} in the reader`}
              title="Open in reader"
            >
              <BookOpen />
            </Link>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`View chunks of ${doc.filename}`}
            title="View chunks"
            disabled={doc.status !== "ready"}
            onClick={onView}
          >
            <Eye />
          </Button>
          {doc.source === "url" && kb.is_mine && (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={`Sync ${doc.filename} from its URL`}
              title="Sync from URL"
              disabled={working || busy}
              onClick={onSync}
            >
              <CloudDownload />
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={`Reprocess ${doc.filename}`}
            title="Reprocess"
            disabled={working || busy}
            onClick={onReindex}
          >
            <RefreshCw />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 hover:text-destructive"
            aria-label={`Delete ${doc.filename}`}
            title="Delete"
            disabled={busy}
            onClick={onDelete}
          >
            {busy ? <Spinner /> : <Trash2 />}
          </Button>
        </div>
      </td>
    </tr>
  );
};

export const KbDetail = (props: KbDetailProps) => {
  const { config } = useStudioConfig();
  const {
    kb,
    documents,
    loadError,
    pending,
    uploading,
    uploadSkipped,
    actionError,
    dialogError,
    notice,
    busyId,
    upload,
    sourceUrl,
    setSourceUrl,
    addingUrl,
    addUrl,
    includeSubpaths,
    setIncludeSubpaths,
    maxPages,
    setMaxPages,
    maxDepth,
    setMaxDepth,
    discovering,
    discoveredItems,
    discoverTruncated,
    selectedUrls,
    discoverUrls,
    toggleUrl,
    toggleAllUrls,
    importSelectedUrls,
    addDialogOpen,
    setAddDialogOpen,
    addDialogTab,
    setAddDialogTab,
    openAddDialog,
    sync,
    editing,
    setEditing,
    saveKb,
    deleteKb,
    confirmDeleteKb,
    setConfirmDeleteKb,
    deletingKb,
    confirmDeleteKbAction,
    reindex,
    deleteDocument,
    deletingDoc,
    setDeletingDoc,
    confirmDeleteDocumentAction,
    processingDoc,
    openProcessing,
    closeProcessing,
    viewing,
    viewerData,
    viewerError,
    openViewer,
    closeViewer,
  } = useKbDetail(props);

  if (loadError && !kb) {
    return (
      <>
        <PageHeading
          title="Knowledge base"
          back={{ href: "/knowledge", label: "Knowledge base" }}
        />
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {loadError}
        </p>
      </>
    );
  }
  if (!kb) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Loading…
      </p>
    );
  }

  const exts = config?.supported_exts ?? [
    ".pdf",
    ".docx",
    ".xlsx",
    ".txt",
    ".md",
  ];
  const limits = config
    ? ` · up to ${config.max_files} files × ${config.max_file_mb}MB`
    : "";

  return (
    <>
      <PageHeading
        title={kb.name}
        description={kb.description || undefined}
        back={{ href: "/knowledge", label: "Knowledge base" }}
      >
        {kb.is_mine && (
          <>
            <Button variant="outline" onClick={() => setEditing(true)}>
              <Pencil />
              Settings
            </Button>
            <Button
              variant="outline"
              className="hover:text-destructive"
              onClick={deleteKb}
            >
              <Trash2 />
              Delete
            </Button>
          </>
        )}
      </PageHeading>
      {!kb.is_mine && <ReadOnlyNotice what="knowledge base" />}

      <section className="studio-kb-stats flex flex-wrap gap-2 text-xs">
        {[
          ["Model", `${kb.embedding_model}`],
          ["Chunk", `${kb.chunk_size} / overlap ${kb.chunk_overlap}`],
          ["Documents", `${kb.n_ready}/${kb.n_documents} ready`],
          ["Chunks with vectors", `${kb.n_chunks}`],
          ["Revision", `${kb.revision}`],
        ].map(([label, value]) => (
          <span
            key={label}
            className="rounded-lg border border-border bg-card px-3 py-1.5"
          >
            <span className="text-muted-foreground">{label}: </span>
            <b className="font-mono font-medium">{value}</b>
          </span>
        ))}
      </section>

      <section className="studio-kb-documents grid gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="studio-display text-xl font-semibold">Documents</h2>
            {pending && (
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <Spinner className="size-3.5" /> Processing in the background
              </span>
            )}
          </div>
          {kb.is_mine && (
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => openAddDialog("upload")}>
                <Upload />
                Upload files
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => openAddDialog("url")}
              >
                <Link2 />
                Add from URL
              </Button>
            </div>
          )}
        </div>

        {kb.is_mine && documents.some((doc) => doc.source === "url") && (
          <KbSyncHook kbId={kb.id} enabled={kb.sync_hook_enabled} />
        )}

        {notice && <p className="text-sm text-primary">{notice}</p>}
        {actionError && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {actionError}
          </p>
        )}

        {documents.length === 0 ? (
          <div className="studio-empty grid justify-items-center gap-2 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
            <p className="text-sm font-medium">No documents yet</p>
            <p className="text-xs text-muted-foreground">
              Upload files or add a document from a URL to start indexing.
            </p>
          </div>
        ) : (
          <div className={cn(cardVariants(), "studio-document-list overflow-x-auto")}>
            <table className="w-full min-w-[40rem] text-left text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr className="border-b border-border/60">
                  <th scope="col" className="px-4 py-3 font-medium">
                    Document
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Size
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Chunks
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    Added
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {documents.map((doc) => (
                  <DocumentRow
                    key={doc.id}
                    doc={doc}
                    kb={kb}
                    busy={busyId === doc.id}
                    onView={() => openViewer(doc)}
                    onViewProcessing={() => openProcessing(doc)}
                    onReindex={() => reindex(doc)}
                    onSync={() => sync(doc)}
                    onDelete={() => deleteDocument(doc)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <KbSearch kbId={kb.id} disabled={kb.n_chunks === 0} />

      <AddDocumentDialog
        open={addDialogOpen}
        onOpenChange={setAddDialogOpen}
        tab={addDialogTab}
        onTabChange={setAddDialogTab}
        exts={exts}
        limits={limits}
        uploading={uploading}
        uploadSkipped={uploadSkipped}
        onUpload={upload}
        sourceUrl={sourceUrl}
        onSourceUrlChange={setSourceUrl}
        addingUrl={addingUrl}
        onAddUrl={addUrl}
        includeSubpaths={includeSubpaths}
        onIncludeSubpathsChange={setIncludeSubpaths}
        maxPages={maxPages}
        onMaxPagesChange={setMaxPages}
        maxDepth={maxDepth}
        onMaxDepthChange={setMaxDepth}
        discovering={discovering}
        discoveredItems={discoveredItems}
        discoverTruncated={discoverTruncated}
        selectedUrls={selectedUrls}
        onDiscoverUrls={discoverUrls}
        onToggleUrl={toggleUrl}
        onToggleAllUrls={toggleAllUrls}
        onImportSelectedUrls={importSelectedUrls}
        error={dialogError}
      />

      <KbFormDialog
        open={editing}
        onOpenChange={setEditing}
        isEdit
        defaultValues={{
          name: kb.name,
          description: kb.description,
          embedding_model: kb.embedding_model,
          chunk_size: kb.chunk_size,
          chunk_overlap: kb.chunk_overlap,
        }}
        onSubmit={saveKb}
      />

      <DocumentViewer
        doc={viewing}
        data={viewerData}
        error={viewerError}
        onClose={closeViewer}
      />

      <Dialog
        open={processingDoc !== null}
        onOpenChange={(open) => {
          if (!open) closeProcessing();
        }}
      >
        <DialogContent className="studio-document-processing-dialog max-h-[85vh] overflow-y-auto sm:max-w-3xl">
          {processingDoc && (
            <>
              <DialogHeader>
                <DialogTitle className="truncate">
                  {processingDoc.filename}
                </DialogTitle>
                <DialogDescription>
                  Live processing pipeline (read → extract → chunk → embed →
                  store).
                </DialogDescription>
              </DialogHeader>
              <DocumentProcessing doc={processingDoc} />
            </>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deletingDoc !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingDoc(null);
        }}
        title="Delete document"
        description={
          deletingDoc
            ? `Delete "${deletingDoc.filename}" and its chunks? This cannot be undone.`
            : ""
        }
        confirmLabel="Delete"
        destructive
        busy={deletingDoc !== null && busyId === deletingDoc.id}
        onConfirm={confirmDeleteDocumentAction}
      />

      <ConfirmDialog
        open={confirmDeleteKb}
        onOpenChange={setConfirmDeleteKb}
        title="Delete knowledge base"
        description={`Delete knowledge base "${kb.name}" with its ${kb.n_documents} documents and all chunks? This cannot be undone.`}
        confirmLabel="Delete"
        destructive
        busy={deletingKb}
        onConfirm={confirmDeleteKbAction}
      />
    </>
  );
};
