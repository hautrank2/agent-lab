"use client";

import { CircleStop } from "lucide-react";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { CaseDetailDialog } from "../case-detail-dialog";
import { ErrorNotice } from "../error-notice";
import { CompareTable } from "./compare-table";
import { useScoringCompare } from "./hook";
import { ScoreCard } from "./score-card";
import type { ScoringCompareProps } from "./type";

/** Trang `/scoring/compare?runs=a,b`: điểm và từng câu của nhiều agent cạnh nhau. */
export const ScoringCompare = ({ runIds }: ScoringCompareProps) => {
  const s = useScoringCompare(runIds);
  const [open, setOpen] = useState<{ caseId: string; resultId: string } | null>(null);

  return (
    <>
      <PageHeading
        className="studio-scoring-compare-heading"
        back={{ href: "/scoring", label: "Runs" }}
        title="Compare agents"
        description={
          s.details
            ? `${s.details[0].run.dataset_name} · the same ${s.nShared} question${s.nShared === 1 ? "" : "s"}, tools and grading rules for every agent.`
            : "The same questions, tools and grading rules for every agent."
        }
      >
        {s.active && (
          <Button variant="secondary" disabled={s.stopping} onClick={() => void s.stop()}>
            <CircleStop /> Stop all
          </Button>
        )}
      </PageHeading>

      {runIds.length < 2 && (
        <p className="text-sm text-muted-foreground">Pick at least two runs to compare.</p>
      )}
      {s.error && <ErrorNotice message={s.error} onRetry={s.reload} />}
      {!s.details && !s.error && runIds.length > 1 && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test runs…
        </p>
      )}

      {s.details && (
        <>
          {s.partial && (
            <p className="studio-scoring-compare-partial rounded-xl border border-amber-600/30 bg-amber-600/8 p-4 text-sm">
              These runs did not use the same questions. Success, rule score and time use only
              the {s.nShared} they share; tokens and cost cover each whole run.
            </p>
          )}
          <ul
            aria-label="Scores"
            className="studio-scoring-scores grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))] gap-4"
          >
            {s.scores.map((score) => (
              <ScoreCard key={score.detail.run.id} score={score} />
            ))}
          </ul>
          <section
            aria-label="Questions"
            className={cn(cardVariants(), "flex min-w-0 flex-col overflow-hidden")}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 p-4">
              <h2 className="studio-display text-lg font-semibold">Questions</h2>
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="studio-scoring-only-different size-4 accent-primary"
                  checked={s.onlyDifferent}
                  onChange={(event) => s.setOnlyDifferent(event.target.checked)}
                />
                Only different results ({s.nDifferent})
              </label>
            </div>
            <CompareTable
              runs={s.details.map(({ run }) => run)}
              rows={s.rows}
              onOpen={(caseId, resultId) => setOpen({ caseId, resultId })}
            />
          </section>
        </>
      )}
      {open && <CaseDetailDialog {...open} onClose={() => setOpen(null)} />}
    </>
  );
};
