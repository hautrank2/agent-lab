"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  CircleAlert,
  Clock,
  Eye,
  CloudDownload,
  FileText,
  Link2,
  Pencil,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { PageHeading } from "~/app/_components/page-heading";
import { KbFormDialog } from "~/app/knowledge/_components/kb-form";
import { DocumentProcessing } from "~/components/shared/document-processing";
import { FileDropzone } from "~/components/shared/file-dropzone";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { formatBytes, formatDateTime, formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";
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

/** Một dòng tài liệu: trạng thái xử lý, số liệu, hành động. */
const DocumentRow = ({ doc, kb, busy, onView, onReindex, onSync, onDelete }: DocumentRowProps) => {
  const status = statusData[doc.status];
  const StatusIcon = status.icon;
  const working = doc.status === "queued" || doc.status === "processing";
  // Đóng mặc định; tự mở khi tài liệu đang xử lý (vừa upload / reprocess)
  // và giữ mở sau khi xong để thấy kết quả các bước.
  const [stepsOpen, setStepsOpen] = useState(working);
  if (working && !stepsOpen) setStepsOpen(true);
  // Tài liệu xử lý bằng cấu hình cũ của kho (trước khi đổi) — chưa khớp.
  const stale =
    doc.status === "ready" &&
    (doc.embedding_model !== kb.embedding_model ||
      doc.chunk_size !== kb.chunk_size ||
      doc.chunk_overlap !== kb.chunk_overlap);

  return (
    <li
      data-document-id={doc.id}
      className="studio-document-row grid gap-2 border-b border-border px-4 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_9rem_auto] sm:items-center"
    >
      <div className="flex min-w-0 items-start gap-3">
        {doc.source === "url" ? (
          <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        ) : (
          <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        )}
        <div className="grid min-w-0 gap-0.5">
          <span className="truncate text-sm font-medium" title={doc.filename}>
            {doc.filename}
          </span>
          <span className="text-xs text-muted-foreground">
            {formatBytes(doc.size)}
            {doc.n_pages
              ? ` · ${doc.n_pages} ${doc.filename.toLowerCase().endsWith(".xlsx") ? "sheets" : "pages"}`
              : ""}
            {doc.status === "ready" &&
              ` · ${doc.n_chars.toLocaleString("en-US")} chars · ${doc.n_chunks} chunks`}
            {doc.processing_ms !== null && ` · processed in ${formatMs(doc.processing_ms)}`}
            {" · "}
            {formatDateTime(doc.created_at)}
          </span>
          {doc.source === "url" && doc.source_url && (
            <span className="studio-document-source truncate text-xs text-muted-foreground">
              <a
                href={doc.source_url}
                target="_blank"
                rel="noreferrer"
                className="underline-offset-2 hover:underline"
                title={doc.source_url}
              >
                {doc.source_url}
              </a>
              {doc.last_synced_at && ` · synced ${formatDateTime(doc.last_synced_at)}`}
            </span>
          )}
          {doc.last_sync_error && (
            <span className="text-xs text-destructive">
              Last sync failed: {doc.last_sync_error} (old chunks are kept)
            </span>
          )}
          {doc.error && <span className="text-xs text-destructive">{doc.error}</span>}
          {stale && (
            <span className="text-xs text-amber-600">
              Processed with old settings ({doc.embedding_model},{" "}
              {doc.chunk_size}/{doc.chunk_overlap}). Click reprocess.
            </span>
          )}
        </div>
      </div>
      <span className={cn("flex items-center gap-1.5 text-xs font-medium", status.className)}>
        {StatusIcon ? <StatusIcon className="size-4" /> : <Spinner className="size-4" />}
        {status.label}
      </span>
      <div className="flex justify-end gap-1">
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
          disabled={busy}
          onClick={onDelete}
        >
          {busy ? <Spinner /> : <Trash2 />}
        </Button>
      </div>
      {(working || doc.processing_steps?.length > 0) && (
        <details
          open={stepsOpen}
          onToggle={(event) => setStepsOpen(event.currentTarget.open)}
          className="studio-document-processing-details min-w-0 rounded-lg bg-muted/30 p-3 sm:col-span-3"
        >
          <summary className="mb-2 w-fit cursor-pointer text-xs font-medium">
            Processing steps
          </summary>
          <DocumentProcessing doc={doc} />
        </details>
      )}
    </li>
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
    notice,
    busyId,
    upload,
    sourceUrl,
    setSourceUrl,
    addingUrl,
    addUrl,
    sync,
    editing,
    setEditing,
    saveKb,
    deleteKb,
    reindex,
    deleteDocument,
    viewing,
    viewerData,
    viewerError,
    openViewer,
    closeViewer,
  } = useKbDetail(props);

  if (loadError && !kb) {
    return (
      <>
        <PageHeading title="Knowledge base" back={{ href: "/knowledge", label: "Knowledge base" }} />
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

  const exts = config?.supported_exts ?? [".pdf", ".docx", ".xlsx", ".txt", ".md"];
  const limits = config ? ` · up to ${config.max_files} files × ${config.max_file_mb}MB` : "";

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
            <Button variant="outline" className="hover:text-destructive" onClick={deleteKb}>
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
          <span key={label} className="rounded-lg border border-border bg-card px-3 py-1.5">
            <span className="text-muted-foreground">{label}: </span>
            <b className="font-mono font-medium">{value}</b>
          </span>
        ))}
      </section>

      <section className="studio-kb-documents grid gap-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="studio-display text-xl font-semibold">Documents</h2>
          {pending && (
            <span className="flex items-center gap-2 text-xs text-muted-foreground">
              <Spinner className="size-3.5" /> Processing in the background, updates automatically
            </span>
          )}
        </div>

        <FileDropzone
          accept={exts.join(",")}
          multiple
          disabled={uploading}
          onFiles={upload}
          title={uploading ? "Uploading…" : "Drop documents here"}
          dropTitle="Drop to upload"
          hint={`${exts.join(", ")}${limits}`}
          className="border-border bg-card py-8"
        />

        {kb.is_mine && (
          <form
            className="studio-kb-url-form flex flex-col gap-2 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              addUrl();
            }}
          >
            <Input
              type="url"
              value={sourceUrl}
              onChange={(event) => setSourceUrl(event.target.value)}
              placeholder="https://example.com/ai/profile.md"
              aria-label="Document URL"
              disabled={addingUrl}
            />
            <Button type="submit" variant="outline" disabled={addingUrl || !sourceUrl.trim()}>
              {addingUrl ? <Spinner /> : <Link2 />}
              Add from URL
            </Button>
          </form>
        )}

        {kb.is_mine && documents.some((doc) => doc.source === "url") && (
          <KbSyncHook kbId={kb.id} enabled={kb.sync_hook_enabled} />
        )}

        {notice && <p className="text-sm text-primary">{notice}</p>}
        {uploadSkipped.map((skip) => (
          <p key={skip.filename} className="text-xs text-destructive">
            Skipped <b>{skip.filename}</b>: {skip.reason}
          </p>
        ))}
        {actionError && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {actionError}
          </p>
        )}

        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No documents yet.</p>
        ) : (
          <ul className={cn(cardVariants(), "studio-document-list overflow-hidden")}>
            {documents.map((doc) => (
              <DocumentRow
                key={doc.id}
                doc={doc}
                kb={kb}
                busy={busyId === doc.id}
                onView={() => openViewer(doc)}
                onReindex={() => reindex(doc)}
                onSync={() => sync(doc)}
                onDelete={() => deleteDocument(doc)}
              />
            ))}
          </ul>
        )}
      </section>

      <KbSearch kbId={kb.id} disabled={kb.n_chunks === 0} />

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
    </>
  );
};
