"use client";

import { ChevronLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { PageHeading } from "~/app/_components/page-heading";
import { DocumentProcessing } from "~/components/shared/document-processing";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { formatBytes } from "~/lib/format";
import { cn } from "~/lib/utils";
import { ChunkSidebar } from "../chunk-sidebar";
import { ReaderPage } from "../reader-page";
import { useDocumentReader } from "./hook";
import type { DocumentReaderProps } from "./type";

const legendData = [
  { label: "Chunk", className: "bg-sky-500/12" },
  { label: "Next chunk", className: "bg-violet-500/12" },
  { label: "Overlap", className: "bg-amber-500/25" },
  { label: "Selected", className: "bg-primary/30" },
];

/** Đọc tài liệu như một trình đọc; mỗi chunk là một vùng, bấm để xem vector. */
export const DocumentReader = (props: DocumentReaderProps) => {
  const {
    doc,
    chunks,
    pages,
    unmatched,
    vectorField,
    loading,
    error,
    isSheet,
    selected,
    hovered,
    setHovered,
    selectSegment,
    jumpTo,
    clearSelection,
    selectedChunk,
    selectedVector,
    nextChunk,
    stats,
    neighbors,
    copied,
    copyVector,
  } = useDocumentReader(props);

  if (error) {
    return (
      <div className="grid gap-4 pt-8">
        <PageHeading title="Document" back={{ href: "/knowledge", label: "Knowledge base" }} />
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      </div>
    );
  }
  if (!doc) {
    return (
      <p className="flex items-center gap-2 pt-8 text-sm text-muted-foreground">
        <Spinner /> Loading document…
      </p>
    );
  }

  const unitCount = pages.length;
  const unitLabel = isSheet ? "sheets" : doc.ext === ".pdf" ? "pages" : "section";

  return (
    <>
      {/* Dính trên cùng vùng cuộn: luôn thấy nút quay lại và chú thích màu. */}
      <header className="studio-reader-header sticky top-0 z-30 -mx-4 flex items-center gap-3 border-b border-border bg-background/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
        <Button
          asChild
          variant="ghost"
          size="sm"
          className="shrink-0 px-2"
        >
          <Link
            href={`/knowledge/${doc.kb_id}`}
            aria-label="Back to knowledge base"
          >
            <ChevronLeft />
            <span className="hidden sm:inline">Knowledge base</span>
          </Link>
        </Button>
        <div className="grid min-w-0 flex-1">
          <h1 className="truncate text-base font-semibold" title={doc.filename}>
            {doc.filename}
          </h1>
          <p className="truncate text-[11px] text-muted-foreground">
            {doc.status === "ready"
              ? `${doc.ext.slice(1).toUpperCase()} · ${formatBytes(doc.size)} · ${unitCount} ${unitLabel} · ${chunks.length} chunks · ${doc.embedding_model ?? "?"} · chunk ${doc.chunk_size} / overlap ${doc.chunk_overlap}`
              : `${doc.ext.slice(1).toUpperCase()} · ${formatBytes(doc.size)} · ${doc.status}`}
          </p>
        </div>
        <div className="studio-reader-legend hidden shrink-0 items-center gap-2.5 text-[11px] text-muted-foreground md:flex">
          {legendData.map((item) => (
            <span key={item.label} className="flex items-center gap-1">
              <span
                className={cn("inline-block h-3 w-4 rounded-[3px]", item.className)}
              />
              {item.label}
            </span>
          ))}
        </div>
      </header>

      {doc.status !== "ready" && (
        <p className="mt-4 text-sm text-muted-foreground">
          {doc.status === "error"
            ? "Processing failed. Review the failed step, then reprocess from the knowledge base."
            : "Preparing your document for search. Follow the live step or select an earlier step to inspect its output."}
        </p>
      )}
      {doc.error && <p className="mt-3 text-sm text-destructive">{doc.error}</p>}

      {(doc.status !== "ready" || (doc.processing_steps?.length ?? 0) > 0) && (
        <details open className="studio-reader-processing mt-3 rounded-xl border border-border p-3">
          <summary className="w-fit cursor-pointer text-xs font-medium">
            How this document was processed
          </summary>
          <div className="mt-3">
            <DocumentProcessing doc={doc} />
          </div>
        </details>
      )}

      {loading && (
        <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading document reader…
        </p>
      )}

      {unmatched.length > 0 && (
        <p className="mt-3 flex gap-2 text-xs text-amber-600">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {unmatched.length} chunks could not be placed in the text (
          {unmatched.map((i) => `#${i}`).join(", ")}). Reprocess the document
          to rebuild them.
        </p>
      )}

      {doc.status === "ready" && !loading && (
        <div className="studio-reader mt-3 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="studio-reader-pages grid min-w-0 gap-3 pb-[45vh] lg:pb-0">
            {pages.map((page) => (
              <ReaderPage
                key={page.key}
                page={page}
                toneOf={(index) => index}
                selected={selected}
                hovered={hovered}
                onSelect={selectSegment}
                onHover={setHovered}
              />
            ))}
          </div>

          <ChunkSidebar
            chunk={selectedChunk}
            nextChunk={nextChunk}
            vector={selectedVector}
            stats={stats}
            neighbors={neighbors}
            vectorField={vectorField}
            embeddingModel={doc.embedding_model}
            isSheet={isSheet}
            total={chunks.length}
            copied={copied}
            onCopy={copyVector}
            onJump={jumpTo}
            onClose={clearSelection}
            className={cn(
              // Màn hình hẹp: sheet dưới đáy, chỉ hiện khi đã chọn vùng.
              "fixed inset-x-0 bottom-0 z-40 max-h-[55vh] overflow-y-auto rounded-b-none",
              !selectedChunk && "hidden",
              "lg:sticky lg:top-[4.25rem] lg:z-auto lg:block lg:max-h-[calc(100dvh-5.5rem)] lg:rounded-b-2xl"
            )}
          />
        </div>
      )}
    </>
  );
};
