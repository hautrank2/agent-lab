"use client";

import { CircleAlert, FileText, Scissors } from "lucide-react";
import { RangeField } from "~/app/_components/range-field";
import { PanelTitle } from "~/components/layouts/panel-title";
import { FileDropzone } from "~/components/shared/file-dropzone";
import { Card, CardContent } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { formatBytes } from "~/lib/format";
import { useChunkingLab } from "./hook";
import type { ChunkingLabProps } from "./type";

const VISIBLE_CHUNKS = 60;

export const ChunkingLab = (props: ChunkingLabProps) => {
  const { config } = props;
  const {
    file,
    handleFiles,
    chunkSize,
    setChunkSize,
    chunkOverlap,
    setChunkOverlap,
    loading,
    preview,
    chunks,
    stats,
    error,
  } = useChunkingLab(props);

  const exts = config?.supported_exts ?? [".pdf", ".docx", ".xlsx", ".txt", ".md"];

  return (
    <Card className="studio-chunking-lab">
      <CardContent className="grid gap-5">
        <PanelTitle
          icon={Scissors}
          title="Chunking Lab"
          desc="Chunk a file with different settings. No embedding, nothing saved."
        />

        <div className="grid gap-4 md:grid-cols-2">
          <FileDropzone
            accept={exts.join(",")}
            onFiles={handleFiles}
            compact={file !== null}
            title={file ? "Pick another file" : "Choose a document to try"}
            dropTitle="Drop to chunk it"
            hint={exts.join(", ")}
          />
          <div className="grid content-start gap-4">
            <RangeField
              label="chunk_size (characters)"
              value={chunkSize}
              min={200}
              max={3000}
              step={50}
              onChange={setChunkSize}
            />
            <RangeField
              label="chunk_overlap (characters)"
              value={chunkOverlap}
              min={0}
              max={Math.floor(chunkSize / 2)}
              step={10}
              onChange={setChunkOverlap}
            />
          </div>
        </div>

        <p className="text-xs leading-5 text-muted-foreground">
          Algorithm: split into paragraphs (blank lines) → paragraphs longer than chunk_size are
          split into sentences → still-long sentences into words; then neighbouring pieces are
          merged until they would exceed chunk_size. Each chunk starts with the last ~overlap
          characters of the previous one (highlighted below). PDFs are chunked per page so
          citations can point to a page.
        </p>

        {error && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}

        {file && loading && !preview && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Extracting text and chunking…
          </p>
        )}

        {preview && stats && (
          <div className="studio-chunking-result grid gap-4">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <FileText className="size-4 text-muted-foreground" />
              <b className="truncate">{preview.filename}</b>
              {file && <span className="text-muted-foreground">{formatBytes(file.size)}</span>}
              {preview.n_pages && (
                <span className="text-muted-foreground">
                  {preview.n_pages}{" "}
                  {preview.filename.toLowerCase().endsWith(".xlsx") ? "sheets" : "pages"}
                </span>
              )}
              <span className="text-muted-foreground">
                {preview.n_chars.toLocaleString("en-US")} characters
              </span>
              {loading && <Spinner />}
            </p>

            <div className="studio-chunking-stats grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["Chunks", stats.count],
                ["Average", stats.avg],
                ["Shortest", stats.min],
                ["Longest", stats.max],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid gap-0.5 rounded-xl border border-border/60 bg-background/40 px-3 py-2"
                >
                  <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                    {label}
                  </span>
                  <span className="font-mono text-sm tabular-nums">{value}</span>
                </div>
              ))}
            </div>

            <div
              className="studio-chunking-bars flex h-16 items-end gap-px overflow-x-auto rounded-lg border border-border/60 bg-background/40 p-1"
              role="img"
              aria-label="Length of each chunk compared with chunk_size"
            >
              {preview.chunks.map((chunk) => (
                <span
                  key={chunk.index}
                  title={`#${chunk.index}: ${chunk.n_chars} characters`}
                  className="min-w-1 flex-1 rounded-sm bg-primary/70"
                  style={{
                    height: `${Math.max(4, Math.min(100, (chunk.n_chars / preview.chunk_size) * 100))}%`,
                  }}
                />
              ))}
            </div>

            <ol className="studio-chunking-list grid max-h-[60vh] gap-3 overflow-y-auto pr-1">
              {chunks.slice(0, VISIBLE_CHUNKS).map((chunk) => (
                <li
                  key={chunk.index}
                  data-chunk-index={chunk.index}
                  className="rounded-xl border border-border/60 bg-background/40"
                >
                  <p className="flex flex-wrap gap-x-3 border-b border-border/60 px-3 py-1.5 font-mono text-xs text-muted-foreground">
                    <span className="text-primary">#{chunk.index}</span>
                    {chunk.page && <span>page {chunk.page}</span>}
                    <span>{chunk.n_chars} characters</span>
                    {chunk.overlapChars > 0 && (
                      <span className="text-amber-600">
                        {chunk.overlapChars} characters repeated from the previous chunk
                      </span>
                    )}
                  </p>
                  <p className="whitespace-pre-wrap px-3 py-2 text-sm leading-6">
                    {chunk.overlapChars > 0 && (
                      <mark className="rounded-sm bg-amber-400/30 text-foreground">
                        {chunk.text.slice(0, chunk.overlapChars)}
                      </mark>
                    )}
                    {chunk.text.slice(chunk.overlapChars)}
                  </p>
                </li>
              ))}
            </ol>
            {chunks.length > VISIBLE_CHUNKS && (
              <p className="text-xs text-muted-foreground">
                Showing the first {VISIBLE_CHUNKS}/{chunks.length} chunks.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};
