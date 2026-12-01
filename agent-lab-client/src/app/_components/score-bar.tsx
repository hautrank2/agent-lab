import { cn } from "~/lib/utils";

type ScoreBarProps = {
  /** Cosine similarity, thường nằm trong 0..1. */
  score: number;
  className?: string;
};

/** Thanh ngang thể hiện cosine similarity, kèm số 4 chữ số. */
export const ScoreBar = ({ score, className }: ScoreBarProps) => {
  const percent = Math.max(0, Math.min(1, score)) * 100;
  return (
    <span
      className={cn("studio-score-bar flex min-w-32 items-center gap-2", className)}
      title={`cosine similarity = ${score}`}
    >
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
        <span
          className="block h-full rounded-full bg-primary"
          style={{ width: `${percent}%` }}
        />
      </span>
      <span className="font-mono text-xs tabular-nums text-foreground/80">
        {score.toFixed(4)}
      </span>
    </span>
  );
};
