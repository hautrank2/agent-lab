import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  MousePointerClick,
  X,
} from "lucide-react";
import { ScoreBar } from "~/app/_components/score-bar";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import type { AgentChunkInfoModel } from "~/types";
import type {
  ChunkNeighborType,
  VectorStatsType,
} from "./document-reader/type";
import { VectorGrid } from "./vector-grid";

type ChunkSidebarProps = {
  chunk: AgentChunkInfoModel | null;
  nextChunk: AgentChunkInfoModel | null;
  vector: number[] | null;
  stats: VectorStatsType | null;
  neighbors: ChunkNeighborType[];
  vectorField: string | null;
  embeddingModel: string | null;
  isSheet: boolean;
  total: number;
  copied: boolean;
  onCopy: () => void;
  onJump: (index: number) => void;
  onClose: () => void;
  className?: string;
};

/** Thông tin vùng đang chọn: chunk, vector của nó và các chunk gần nghĩa nhất. */
export const ChunkSidebar = ({
  chunk,
  nextChunk,
  vector,
  stats,
  neighbors,
  vectorField,
  embeddingModel,
  isSheet,
  total,
  copied,
  onCopy,
  onJump,
  onClose,
  className,
}: ChunkSidebarProps) => {
  if (!chunk) {
    return (
      <aside
        className={cn(
          "studio-chunk-sidebar grid content-start gap-2 rounded-xl border border-dashed border-border p-4 text-sm text-muted-foreground",
          className
        )}
      >
        <MousePointerClick className="size-5 text-primary" />
        <p>
          Each highlighted region is one chunk — the exact passage that got
          embedded. Click a region to see its vector and the chunks closest to
          it in meaning.
        </p>
        <p className="text-xs">
          Amber marks overlap: text shared by two neighbouring chunks. Click it
          again to switch between them.
        </p>
      </aside>
    );
  }

  const unit = isSheet ? "sheet" : "page";

  return (
    <aside
      className={cn(
        "studio-chunk-sidebar grid content-start gap-3 rounded-xl border border-border bg-card p-3 shadow-sm",
        className
      )}
    >
      <header className="flex items-center justify-between gap-2">
        <div className="grid">
          <h2 className="font-semibold">Chunk #{chunk.index}</h2>
          <p className="font-mono text-[11px] text-muted-foreground">
            {chunk.page ? `${unit} ${chunk.page} · ` : ""}
            {chunk.n_chars} chars · {chunk.index + 1} of {total}
          </p>
        </div>
        <div className="flex gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Previous chunk"
            disabled={chunk.index === 0}
            onClick={() => onJump(chunk.index - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Next chunk"
            disabled={chunk.index >= total - 1}
            onClick={() => onJump(chunk.index + 1)}
          >
            <ChevronRight />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Close chunk details"
            onClick={onClose}
          >
            <X />
          </Button>
        </div>
      </header>

      <section className="studio-chunk-sidebar-overlap flex flex-wrap gap-1.5 text-[11px]">
        <span className="rounded-md bg-amber-500/15 px-2 py-0.5">
          {chunk.overlap_chars
            ? `starts with ${chunk.overlap_chars} chars of #${chunk.index - 1}`
            : "no overlap with the previous chunk"}
        </span>
        {nextChunk?.overlap_chars ? (
          <span className="rounded-md bg-amber-500/15 px-2 py-0.5">
            last {nextChunk.overlap_chars} chars repeat in #{nextChunk.index}
          </span>
        ) : null}
      </section>

      <section className="studio-chunk-sidebar-vector grid gap-2">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Vector</h3>
          <Button variant="ghost" size="sm" disabled={!vector} onClick={onCopy}>
            {copied ? <Check /> : <Copy />}
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
        {stats && vector ? (
          <>
            <dl className="grid grid-cols-3 gap-1.5 font-mono text-[11px]">
              {[
                ["dims", String(stats.dim)],
                ["‖v‖", stats.norm.toFixed(4)],
                ["mean", stats.mean.toFixed(5)],
                ["min", stats.min.toFixed(5)],
                ["max", stats.max.toFixed(5)],
                ["model", embeddingModel ?? "?"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="grid rounded-md bg-muted px-2 py-1"
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="truncate text-foreground" title={value}>
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <VectorGrid vector={vector} />
            {vectorField && (
              <p className="text-[11px] text-muted-foreground">
                Stored in MongoDB <code>chunks.{vectorField}</code>
              </p>
            )}
          </>
        ) : (
          <p className="text-xs text-muted-foreground">No vector stored.</p>
        )}
      </section>

      {neighbors.length > 0 && (
        <section className="studio-chunk-sidebar-neighbors grid gap-2">
          <h3 className="text-sm font-semibold">Closest chunks in meaning</h3>
          <p className="text-[11px] text-muted-foreground">
            Cosine similarity with this chunk&apos;s vector — what Retrieval
            would rank next to it.
          </p>
          <ol className="grid gap-1.5">
            {neighbors.map(({ chunk: other, score }) => (
              <li key={other.index}>
                <button
                  type="button"
                  className="grid w-full gap-1 rounded-lg border border-border px-2.5 py-2 text-left transition-colors hover:bg-muted"
                  onClick={() => onJump(other.index)}
                >
                  <span className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-primary">
                      #{other.index}
                      {other.page ? ` · ${unit} ${other.page}` : ""}
                    </span>
                    <ScoreBar score={score} className="w-36 min-w-0" />
                  </span>
                  <span className="line-clamp-2 text-xs text-muted-foreground">
                    {other.text}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}

      <details className="studio-chunk-sidebar-text group rounded-lg border border-border mt-4">
        <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
          Text that was embedded
        </summary>
        <p className="max-h-60 overflow-y-auto border-t border-border px-3 py-2 text-xs leading-5 whitespace-pre-wrap">
          {chunk.text}
        </p>
      </details>
    </aside>
  );
};
