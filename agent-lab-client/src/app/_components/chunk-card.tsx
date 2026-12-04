import { FileText } from "lucide-react";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";
import type { AgentChunkHitModel } from "~/types";
import { ScoreBar } from "./score-bar";

type ChunkCardProps = {
  hit: AgentChunkHitModel;
  /** id để link trích nguồn [n] trong câu trả lời nhảy tới (CSS :target tô viền). */
  anchorId?: string;
  /** Mở sẵn phần nội dung chunk. */
  defaultOpen?: boolean;
  /** Hiện tên kho — khi agent đọc nhiều kho. */
  showKb?: boolean;
  className?: string;
};

/** Một chunk được truy xuất: hạng, nguồn, cosine similarity và nội dung. */
export const ChunkCard = ({
  hit,
  anchorId,
  defaultOpen = false,
  showKb = false,
  className,
}: ChunkCardProps) => (
  <details
    id={anchorId}
    open={defaultOpen}
    data-chunk-id={hit.chunk_id}
    className={cn(
      cardVariants(),
      "studio-chunk-card group scroll-mt-24",
      "target:border-primary target:ring-2 target:ring-primary/30",
      className
    )}
  >
    <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 text-sm [&::-webkit-details-marker]:hidden">
      <span className="grid h-5 min-w-6 place-items-center rounded-md bg-primary/12 px-1 font-mono text-[11px] font-semibold text-primary">
        {hit.rank}
      </span>
      {/* min-w đủ cho tên file: cột hẹp thì thanh score xuống dòng thay vì cắt cụt tên */}
      <span className="flex min-w-[12rem] flex-1 items-center gap-1.5">
        <FileText className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium">{hit.filename}</span>
        <span className="shrink-0 text-xs text-muted-foreground">
          {hit.page
            ? `${hit.filename.toLowerCase().endsWith(".xlsx") ? "sheet" : "p."} ${hit.page} · `
            : ""}
          #{hit.chunk_index}
          {showKb && ` · ${hit.kb_name}`}
        </span>
      </span>
      <ScoreBar score={hit.score} className="w-40" />
    </summary>
    <p className="whitespace-pre-wrap border-t border-border px-3 py-3 text-sm leading-6 text-foreground/85">
      {hit.text}
    </p>
  </details>
);
