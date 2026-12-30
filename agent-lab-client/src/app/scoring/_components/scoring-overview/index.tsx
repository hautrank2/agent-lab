"use client";

import { ChartNoAxesColumn, Columns3, Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { ErrorNotice } from "../error-notice";
import { useRunList } from "./hook";
import { RunTable } from "./run-table";

/** Trang `/scoring`: bảng các lần chạy, chi tiết ở `/scoring/:id`. */
export const ScoringOverview = () => {
  const { runs, error, reloading, reload } = useRunList();
  const [selected, setSelected] = useState<string[]>([]);
  const toggle = (id: string) =>
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );

  return (
    <>
      <PageHeading
        className="studio-scoring-heading"
        title="Runs"
        description="How well agents find the products a shopper asks for. Tick two or more runs to compare them."
      >
        <Button
          variant="secondary"
          className="studio-scoring-reload"
          disabled={reloading}
          onClick={reload}
        >
          <RefreshCw className={cn(reloading && "animate-spin")} /> Reload
        </Button>
        <Button asChild variant="secondary" className="studio-scoring-stats-link">
          <Link href="/scoring/stats">
            <ChartNoAxesColumn /> Statistics
          </Link>
        </Button>
        {selected.length > 1 && (
          <Button asChild variant="secondary" className="studio-scoring-compare-link">
            <Link href={`/scoring/compare?runs=${selected.join(",")}`}>
              <Columns3 /> Compare {selected.length}
            </Link>
          </Button>
        )}
        <Button asChild className="studio-scoring-new-link">
          <Link href="/scoring/new">
            <Plus /> New test
          </Link>
        </Button>
      </PageHeading>

      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!runs && !error && (
        <p className="studio-scoring-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test runs…
        </p>
      )}
      {runs?.length === 0 && (
        <div className="studio-scoring-runs-empty grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <p className="studio-display text-lg font-semibold">No test runs yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Pick two agents and a few questions to see which agent does better.
          </p>
          <Button asChild>
            <Link href="/scoring/new">
              <Plus /> New test
            </Link>
          </Button>
        </div>
      )}
      {runs && runs.length > 0 && (
        <div className={cn(cardVariants(), "flex min-h-0 flex-col overflow-hidden")}>
          <RunTable runs={runs} selected={selected} onToggle={toggle} />
        </div>
      )}
    </>
  );
};
