import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { formatBytes } from "~/lib/format";
import { cn } from "~/lib/utils";

import { useProcessingArtifacts } from "./hook";
import type { ProcessingArtifactsProps } from "./type";

export const ProcessingArtifacts = (props: ProcessingArtifactsProps) => {
  const { doc, step } = props;
  const {
    data,
    error,
    offset,
    kind,
    previous,
    next,
    downloadError,
    downloadOriginal,
  } = useProcessingArtifacts(props);

  if (step.id === "read") {
    return (
      <div className="studio-processing-original grid gap-3 text-sm">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">File</dt>
          <dd className="break-all">{doc.filename}</dd>
          <dt className="text-muted-foreground">Format</dt>
          <dd>{doc.ext.slice(1).toUpperCase()}</dd>
          <dt className="text-muted-foreground">Size</dt>
          <dd>{formatBytes(doc.size)}</dd>
        </dl>
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          onClick={downloadOriginal}
        >
          Download original file
        </Button>
        {downloadError && (
          <p role="alert" className="text-sm text-destructive">
            {downloadError}
          </p>
        )}
      </div>
    );
  }
  if (error) return <p role="alert" className="text-sm text-destructive">{error}</p>;
  if (!data) {
    return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Spinner /> Loading output…</p>;
  }

  return (
    <div className="studio-processing-artifacts grid min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>
          {data.total.toLocaleString("en-US")} {kind} available
          {data.total > 0 && ` · showing ${offset + 1}–${offset + data.items.length}`}
        </p>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" disabled={offset === 0} onClick={previous} aria-label="Previous output page">
            <ChevronLeft /> Previous
          </Button>
          <Button variant="ghost" size="sm" disabled={offset + data.items.length >= data.total} onClick={next} aria-label="Next output page">
            Next <ChevronRight />
          </Button>
        </div>
      </div>
      {data.items.length === 0 && (
        <p className="py-4 text-sm text-muted-foreground">
          {doc.processing_run_id
            ? "No output yet. Items will appear here as this step produces them."
            : "Detailed outputs were not saved for this run. Reprocess the document to inspect them."}
        </p>
      )}
      <div className="studio-processing-artifact-list max-h-[30rem] min-w-0 overflow-y-auto overscroll-contain rounded-lg border border-border" tabIndex={0} aria-label={`${kind} output`}>
        {data.items.map((item, position) => (
          <article key={item.index} className="studio-processing-artifact min-w-0 border-b border-border p-4 last:border-b-0">
            <h4 className="mb-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs">
              <span className="font-semibold text-primary">{kind === "sections" ? "Section" : "Chunk"} #{item.index}</span>
              {item.page !== null && <span>{doc.ext === ".xlsx" ? "Sheet" : "Page"} {item.page}</span>}
              <span>{item.n_chars.toLocaleString("en-US")} characters</span>
              {item.overlap_chars > 0 && <span>{item.overlap_chars} overlap characters</span>}
            </h4>
            {item.vector && (
              <div className="studio-processing-vector mb-4 grid gap-2">
                <p className="font-mono text-xs text-muted-foreground">
                  {item.vector.length} dimensions · L2 norm {Math.sqrt(item.vector.reduce((sum, value) => sum + value * value, 0)).toFixed(5)}
                </p>
                <div role="img" aria-label={`Vector for chunk ${item.index}: each cell is one dimension, primary color is positive and red is negative`} className="studio-processing-vector-map grid grid-cols-[repeat(32,minmax(0,1fr))] gap-px overflow-hidden rounded-md bg-muted p-1">
                  {item.vector.map((value, dim) => (
                    <span key={dim} title={`Dimension ${dim}: ${value}`} className={cn("h-3", value < 0 ? "bg-destructive" : "bg-primary")} style={{ opacity: Math.min(1, 0.12 + Math.abs(value) * 8) }} />
                  ))}
                </div>
                <details open={position === 0}>
                  <summary className="w-fit cursor-pointer text-xs font-medium text-primary">All {item.vector.length} vector values</summary>
                  <ol className="studio-processing-vector-values mt-2 grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-x-3 gap-y-1 rounded-md bg-muted p-2 font-mono text-[11px]">
                    {item.vector.map((value, dim) => (
                      <li key={dim} className="flex justify-between gap-2">
                        <span className="text-muted-foreground">{dim}</span>
                        <span>{value.toFixed(6)}</span>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            )}
            {item.vector ? (
              <details>
                <summary className="w-fit cursor-pointer text-xs text-primary">Source chunk text</summary>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{item.text}</p>
              </details>
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm leading-6">
                {item.overlap_chars > 0 && <mark className="rounded bg-primary/15 text-foreground" title="Repeated from the previous chunk">{item.text.slice(0, item.overlap_chars)}</mark>}
                {item.text.slice(item.overlap_chars)}
              </p>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
