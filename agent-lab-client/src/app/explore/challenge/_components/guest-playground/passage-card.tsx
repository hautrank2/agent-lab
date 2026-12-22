import { Check } from "lucide-react";

import { ScoreBar } from "~/app/_components/score-bar";
import { cn } from "~/lib/utils";

import type { PassageCardProps } from "./type";

/** Một chunk trên bàn chơi: bấm để đoán; lật bài thì tô đậm theo điểm. */
export const PassageCard = ({
  chunk,
  hit,
  heat,
  guessed,
  disabled,
  onGuess,
}: PassageCardProps) => (
  <button
    type="button"
    // Trích nguồn [n] trong câu trả lời nhảy tới chunk hạng n.
    id={hit?.used ? `guest-source-${hit.rank}` : undefined}
    data-chunk-index={chunk.index}
    aria-pressed={guessed}
    disabled={disabled}
    onClick={onGuess}
    style={
      hit
        ? {
            backgroundColor: `color-mix(in srgb, var(--primary) ${Math.round(heat * 22)}%, var(--studio-card-surface))`,
          }
        : undefined
    }
    className={cn(
      "guest-passage-card flex scroll-mt-24 flex-col gap-2 rounded-2xl border border-border bg-[var(--studio-card-surface)] p-4 text-left transition-[background-color,border-color,box-shadow] duration-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
      "target:ring-2 target:ring-primary",
      !disabled && "cursor-pointer hover:border-primary",
      guessed && "border-primary ring-2 ring-primary/30",
    )}
  >
    <span className="flex min-h-6 flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold text-muted-foreground">
        Passage {chunk.index + 1}
      </span>
      {guessed && (
        <span className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 font-semibold text-primary-foreground">
          <Check className="size-3" />
          Your pick
        </span>
      )}
      {hit?.used && (
        <span className="ml-auto rounded-full bg-primary-container px-2 py-0.5 font-semibold text-on-primary-container">
          {hit.rank === 1 ? "Best match" : `Read by the AI · #${hit.rank}`}
        </span>
      )}
    </span>
    <span className="flex-1 text-sm leading-6 whitespace-pre-wrap">
      {chunk.text}
    </span>
    {hit && <ScoreBar score={hit.score} className="w-full" />}
  </button>
);
