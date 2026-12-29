import { Trophy } from "lucide-react";
import Link from "next/link";

import { Badge } from "~/components/ui/badge";
import { cardVariants } from "~/components/ui/card";
import { formatDateTime, formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";

import { formatPercent, formatTokens, formatUsd } from "../format";
import { StatusBadge } from "../status-badge";
import type { ScoreCardProps } from "./type";

/** Điểm của một agent trong lần so sánh; bấm tên để mở trang của run đó. */
export const ScoreCard = ({ score }: ScoreCardProps) => {
  const { run, agent_config: config } = score.detail;
  const finished = score.graded + score.errors;

  return (
    <li
      className={cn(
        cardVariants(),
        "studio-scoring-score-card grid min-w-0 content-start gap-5 p-5",
        score.best && "ring-2 ring-primary",
      )}
    >
      <div className="grid gap-1">
        <div className="flex items-start justify-between gap-2">
          <h2 className="studio-display min-w-0 text-lg font-semibold break-words">
            <Link href={`/scoring/${run.id}`} className="hover:text-primary hover:underline">
              {run.agent_name ?? "Model only"}
            </Link>
          </h2>
          {score.best && (
            <Badge className="studio-scoring-best shrink-0 gap-1">
              <Trophy className="size-3.5" aria-hidden /> Best
            </Badge>
          )}
        </div>
        <p className="text-xs break-words text-muted-foreground">
          {run.provider} · {run.model}
          {config && config.effort !== "default" && ` · ${config.effort} effort`}
        </p>
        <p className="text-xs text-muted-foreground">{formatDateTime(run.created_at)}</p>
      </div>

      <div className="grid gap-2">
        <p className="studio-display text-4xl font-semibold tabular-nums">
          {formatPercent(score.success)}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {score.passed} of {score.graded} passed
          {score.errors > 0 && ` · ${score.errors} error${score.errors === 1 ? "" : "s"}`}
        </p>
        <div className="flex items-center gap-3" role="status">
          <StatusBadge status={run.status} />
          <span className="text-xs text-muted-foreground tabular-nums">
            {finished} / {score.total}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${score.total ? (100 * finished) / score.total : 0}%` }}
          />
        </div>
        {run.resume_at && (
          <p className="text-xs text-muted-foreground">Resumes {formatDateTime(run.resume_at)}</p>
        )}
        {run.error && (
          <p className="line-clamp-3 text-xs break-words text-muted-foreground" title={run.error}>
            {run.error}
          </p>
        )}
      </div>

      <dl className="grid gap-1.5 text-sm">
        {[
          ...score.tasks.map(({ name, passed, graded }) => [
            name,
            graded ? `${passed} / ${graded}` : "—",
          ]),
          ["Rule score", formatPercent(score.ruleScore)],
          ["Time / question", score.averageMs === null ? "—" : formatMs(score.averageMs)],
          [
            "Tokens / question",
            score.tokensPerCase === null ? "—" : formatTokens(Math.round(score.tokensPerCase)),
          ],
          ["Est. cost", formatUsd(run.metrics.cost_usd)],
        ].map(([label, value]) => (
          <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground first-letter:uppercase">{label}</dt>
            <dd className="font-medium whitespace-nowrap tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
};
