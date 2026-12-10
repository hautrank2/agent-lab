import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Binary,
  Database,
  FileText,
  HardDrive,
  Scissors,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/components/ui/tabs";
import { formatBytes } from "~/lib/format";
import { cn } from "~/lib/utils";
import type {
  AgentChunkInfoModel,
  AgentChunkVectorModel,
  AgentDocumentChunksModel,
  AgentDocumentModel,
} from "~/types";
import { DocumentOriginal } from "./document-original";
import { DocumentVectors } from "./document-vectors";

type DocumentViewerProps = {
  doc: AgentDocumentModel | null;
  data: AgentDocumentChunksModel | null;
  error: string | null;
  onClose: () => void;
};

type PipelineStepProps = {
  icon: React.ComponentType<{ className?: string }>;
  step: number;
  title: string;
  value: string;
  children: React.ReactNode;
};

/** Một bước của pipeline: file gốc → tách chữ → chia chunk → embedding. */
const PipelineStep = ({
  icon: Icon,
  step,
  title,
  value,
  children,
}: PipelineStepProps) => (
  <li className="studio-pipeline-step grid min-w-0 content-start gap-1.5 rounded-xl border border-border bg-background p-3">
    <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
      <span className="grid size-5 place-items-center rounded-md bg-primary/12 font-mono text-[11px] text-primary">
        {step}
      </span>
      <Icon className="size-3.5" />
      {title}
    </span>
    <b className="font-mono text-sm font-semibold">{value}</b>
    <div className="grid gap-0.5 text-xs leading-5 text-muted-foreground">
      {children}
    </div>
  </li>
);

/** Dải màu các chiều đầu của vector: xanh dương, đỏ âm, đậm nhạt theo độ lớn. */
const VectorStrip = ({ vector }: { vector: AgentChunkVectorModel }) => {
  const max = Math.max(...vector.preview.map(Math.abs), 1e-6);

  return (
    <div className="studio-chunk-vector grid grid-cols-[minmax(0,1fr)] gap-1.5 border-t border-border px-3 py-2">
      <p className="flex flex-wrap gap-x-3 font-mono text-[11px] text-muted-foreground">
        <span>vector[{vector.dim}]</span>
        <span>‖v‖ = {vector.norm.toFixed(3)}</span>
        <span>
          first {vector.preview.length} dims · hover a cell for its value
        </span>
      </p>
      <div
        className="grid gap-px overflow-hidden rounded-md"
        style={{
          gridTemplateColumns: `repeat(${vector.preview.length}, minmax(0, 1fr))`,
        }}
      >
        {vector.preview.map((value, i) => {
          const pct = Math.round((Math.abs(value) / max) * 85) + 10;
          const token = value >= 0 ? "--primary" : "--destructive";

          return (
            <span
              key={i}
              title={`dim ${i}: ${value}`}
              className="h-5"
              style={{
                backgroundColor: `color-mix(in srgb, var(${token}) ${pct}%, transparent)`,
              }}
            />
          );
        })}
      </div>
      <p className="truncate font-mono text-[11px] text-muted-foreground">
        [{vector.preview.slice(0, 8).map((v) => v.toFixed(4)).join(", ")}, …]
      </p>
    </div>
  );
};

/** Một chunk: phần lặp lại từ chunk trước được tô màu, kèm vector đã lưu. */
const ChunkItem = ({ chunk }: { chunk: AgentChunkInfoModel }) => {
  const overlap = chunk.overlap_chars ?? 0;

  return (
    <li
      data-chunk-index={chunk.index}
      className="rounded-xl border border-border bg-background"
    >
      <p className="flex flex-wrap gap-x-3 border-b border-border px-3 py-1.5 font-mono text-xs text-muted-foreground">
        <span className="text-primary">#{chunk.index}</span>
        {chunk.page && <span>page {chunk.page}</span>}
        <span>{chunk.n_chars} chars</span>
        {overlap > 0 && (
          <span className="text-amber-600">
            {overlap} chars overlap with #{chunk.index - 1}
          </span>
        )}
      </p>
      <p className="whitespace-pre-wrap px-3 py-2 text-sm leading-6">
        {overlap > 0 && (
          <mark
            title="Repeated from the end of the previous chunk"
            className="rounded-sm bg-amber-500/20 text-foreground"
          >
            {chunk.text.slice(0, overlap)}
          </mark>
        )}
        {chunk.text.slice(overlap)}
      </p>
      {chunk.vector && <VectorStrip vector={chunk.vector} />}
    </li>
  );
};

/** Xem tài liệu đã đi qua pipeline: file gốc → section → chunk → vector. */
export const DocumentViewer = ({
  doc,
  data,
  error,
  onClose,
}: DocumentViewerProps) => {
  const pipeline = data?.pipeline;
  const chunks = data?.chunks ?? [];
  const isSheet = doc?.ext === ".xlsx";
  const avgChars = chunks.length
    ? Math.round(
        chunks.reduce((sum, c) => sum + c.n_chars, 0) / chunks.length
      )
    : 0;
  const overlapped = chunks.filter((c) => (c.overlap_chars ?? 0) > 0).length;

  return (
    <Dialog open={doc !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="studio-chunk-viewer grid-cols-[minmax(0,1fr)] sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle className="studio-display truncate pr-8 text-xl">
            {doc?.filename}
          </DialogTitle>
          <DialogDescription>
            How this file became chunks and vectors. The chunks below are
            exactly the passages that get embedded and put into the prompt.
          </DialogDescription>
          {doc && (
            <Link
              href={`/document/${doc.id}`}
              className="flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
            >
              <BookOpen className="size-4" />
              Open in reader — click any region to inspect its vector
            </Link>
          )}
        </DialogHeader>

        {error && <p className="text-sm text-destructive">{error}</p>}
        {!data && !error && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading chunks…
          </p>
        )}

        {doc && data && (
          <div className="studio-chunk-viewer-body grid max-h-[72vh] min-w-0 grid-cols-[minmax(0,1fr)] gap-4 overflow-y-auto pr-1">
            <ol className="studio-pipeline grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] sm:items-stretch">
              <PipelineStep
                icon={HardDrive}
                step={1}
                title="Original file"
                value={`${doc.ext.slice(1).toUpperCase()} · ${formatBytes(doc.size)}`}
              >
                <span>
                  {pipeline?.storage_backend === "r2"
                    ? "Saved in Cloudflare R2 (private bucket):"
                    : "Saved on the server disk:"}
                </span>
                <code
                  className="break-all rounded bg-muted px-1 py-0.5 text-[11px] text-foreground"
                  title={pipeline?.storage_location ?? ""}
                >
                  {pipeline?.storage_location ?? "—"}
                </code>
                {pipeline && !pipeline.storage_exists && (
                  <span className="text-destructive">File missing</span>
                )}
              </PipelineStep>
              <ArrowRight className="hidden size-4 self-center text-muted-foreground sm:block" />
              <PipelineStep
                icon={FileText}
                step={2}
                title="Extract text"
                value={`${doc.n_chars.toLocaleString("en-US")} chars`}
              >
                <span>
                  {pipeline?.sections.length ?? 0}{" "}
                  {doc.ext === ".pdf"
                    ? "pages"
                    : isSheet
                      ? "sheets"
                      : "section"}{" "}
                  of plain text, Unicode NFC, whitespace normalized.
                </span>
              </PipelineStep>
              <ArrowRight className="hidden size-4 self-center text-muted-foreground sm:block" />
              <PipelineStep
                icon={Scissors}
                step={3}
                title="Chunk"
                value={`${chunks.length} chunks`}
              >
                <span>
                  size {doc.chunk_size} / overlap {doc.chunk_overlap}
                </span>
                <span>
                  avg {avgChars} chars · {overlapped} start with overlap
                </span>
              </PipelineStep>
              <ArrowRight className="hidden size-4 self-center text-muted-foreground sm:block" />
              <PipelineStep
                icon={Binary}
                step={4}
                title="Embed"
                value={`${pipeline?.embedding_dim ?? "?"}-dim vectors`}
              >
                <span className="break-all">
                  {pipeline?.embedding_repo ?? doc.embedding_model}
                </span>
                <span>
                  max {pipeline?.max_seq_length} tokens, L2-normalized
                </span>
              </PipelineStep>
            </ol>

            {pipeline?.vector_field && (
              <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <Database className="size-3.5" />
                Stored in MongoDB collection
                <code className="rounded bg-muted px-1 text-foreground">
                  {pipeline.collection}
                </code>
                — one document per chunk with
                <code className="rounded bg-muted px-1 text-foreground">
                  text
                </code>
                and
                <code className="rounded bg-muted px-1 text-foreground">
                  {pipeline.vector_field}
                </code>
                .
              </p>
            )}

            <Tabs
              defaultValue="chunks"
              className="grid grid-cols-[minmax(0,1fr)] gap-3"
            >
              <TabsList className="max-w-full justify-self-start justify-start overflow-x-auto">
                <TabsTrigger value="original">Original file</TabsTrigger>
                <TabsTrigger value="sections">Extracted text</TabsTrigger>
                <TabsTrigger value="chunks">Chunks & vectors</TabsTrigger>
                <TabsTrigger value="vectors">All vectors</TabsTrigger>
              </TabsList>

              <TabsContent value="original">
                <DocumentOriginal doc={doc} />
              </TabsContent>

              <TabsContent value="sections" className="grid gap-3">
                {pipeline?.extract_error && (
                  <p className="text-sm text-destructive">
                    {pipeline.extract_error}
                  </p>
                )}
                <ol className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  {pipeline?.sections.map((section, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-border bg-background"
                    >
                      <p className="flex flex-wrap gap-x-3 border-b border-border px-3 py-1.5 font-mono text-xs text-muted-foreground">
                        <span className="text-primary">
                          {section.page
                            ? `${isSheet ? "sheet" : "page"} ${section.page}`
                            : "whole file"}
                        </span>
                        <span>{section.n_chars} chars</span>
                        {section.n_chars > section.preview.length && (
                          <span>
                            showing first {section.preview.length}
                          </span>
                        )}
                      </p>
                      <p
                        className={cn(
                          "whitespace-pre-wrap px-3 py-2 text-sm leading-6",
                          "text-foreground/85"
                        )}
                      >
                        {section.preview}
                        {section.n_chars > section.preview.length && "…"}
                      </p>
                    </li>
                  ))}
                </ol>
              </TabsContent>

              <TabsContent value="chunks">
                <ol className="grid grid-cols-[minmax(0,1fr)] gap-3">
                  {chunks.map((chunk) => (
                    <ChunkItem key={chunk.index} chunk={chunk} />
                  ))}
                </ol>
              </TabsContent>

              <TabsContent value="vectors">
                <DocumentVectors documentId={doc.id} filename={doc.filename} />
              </TabsContent>
            </Tabs>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
