"use client";

import { Check, Copy, Download } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { useDocumentVectors } from "./hook";
import type { DocumentVectorsProps } from "./type";

/** Chiều cao mỗi hàng (một chunk) trên heatmap, px. */
const ROW_PX = 12;

/** Toàn bộ vector của tài liệu: heatmap chunk × chiều và số đầy đủ của một chunk. */
export const DocumentVectors = (props: DocumentVectorsProps) => {
  const {
    canvasRef,
    data,
    error,
    scale,
    hover,
    clearHover,
    onMove,
    onClick,
    selected,
    selectChunk,
    selectedChunk,
    copied,
    copySelected,
    downloadAll,
  } = useDocumentVectors(props);

  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!data) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> Loading vectors…
      </p>
    );
  }
  if (data.chunks.length === 0) {
    return <p className="text-sm text-muted-foreground">No vectors yet.</p>;
  }

  const total = data.chunks.length * data.dim;

  return (
    <div className="studio-document-vectors grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-muted-foreground">
          {data.chunks.length} chunks × {data.dim} dims ={" "}
          {total.toLocaleString("en-US")} numbers · field{" "}
          <span className="text-foreground">{data.vector_field}</span>
        </p>
        <Button variant="outline" size="sm" onClick={downloadAll}>
          <Download />
          Download JSON
        </Button>
      </div>

      <section className="studio-vector-heatmap grid gap-2">
        <p className="text-xs leading-5 text-muted-foreground">
          Each row is one chunk, each column one dimension. Blue is positive,
          red negative; full color at |v| ≥ {scale.toFixed(3)} (99th
          percentile). Click a row to read its numbers.
        </p>
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-x-2">
          <ol className="grid font-mono text-[10px] leading-none text-muted-foreground">
            {data.chunks.map((chunk, row) => (
              <li
                key={chunk.index}
                className={cn(
                  "flex items-center justify-end",
                  row === selected && "font-semibold text-primary"
                )}
                style={{ height: ROW_PX }}
              >
                #{chunk.index}
              </li>
            ))}
          </ol>
          <canvas
            ref={canvasRef}
            aria-label={`Heatmap of ${data.chunks.length} vectors`}
            className="w-full cursor-crosshair rounded-md bg-muted [image-rendering:pixelated]"
            style={{ height: data.chunks.length * ROW_PX }}
            onMouseMove={onMove}
            onMouseLeave={clearHover}
            onClick={onClick}
          />
        </div>
        <p className="h-4 pl-12 font-mono text-[11px] text-muted-foreground">
          {hover
            ? `chunk #${data.chunks[hover.row]?.index} · dim ${hover.dim} · ${hover.value}`
            : "Hover the heatmap to read a value"}
        </p>
      </section>

      {selectedChunk && (
        <section className="studio-vector-numbers grid gap-2 rounded-xl border border-border bg-background">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-1.5">
            <label className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
              chunk
              <select
                value={selected}
                onChange={(event) => selectChunk(Number(event.target.value))}
                className="rounded-md border border-border bg-background px-1.5 py-0.5 text-foreground"
              >
                {data.chunks.map((chunk, row) => (
                  <option key={chunk.index} value={row}>
                    #{chunk.index}
                    {chunk.page ? ` · page ${chunk.page}` : ""}
                  </option>
                ))}
              </select>
              · {selectedChunk.vector.length} numbers
            </label>
            <Button
              variant="ghost"
              size="sm"
              onClick={copySelected}
            >
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy vector"}
            </Button>
          </div>
          <ol className="grid max-h-72 grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-x-3 overflow-y-auto px-3 pb-2 font-mono text-[11px]">
            {selectedChunk.vector.map((value, dim) => (
              <li
                key={dim}
                className={cn(
                  "flex justify-between gap-2 rounded px-1",
                  hover?.row === selected &&
                    hover.dim === dim &&
                    "bg-primary/15"
                )}
              >
                <span className="text-muted-foreground">{dim}</span>
                <span
                  className={cn(
                    value < 0 ? "text-destructive" : "text-foreground"
                  )}
                >
                  {value.toFixed(5)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
};
