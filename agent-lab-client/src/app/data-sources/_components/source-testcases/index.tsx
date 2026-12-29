"use client";

import { ChevronRight, ListChecks, Play, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { SourceDialog } from "~/app/dataset/_components/source-dialog";
import { ErrorNotice } from "~/app/scoring/_components/error-notice";
import { kindLabel } from "~/app/scoring/_components/format";
import { useDatasets } from "~/app/scoring/_components/hook";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import type { SourceTestcasesProps } from "./type";

/** Các bộ đề gắn với một data source; testcase của từng bộ ở `/dataset/:id`. */
export const SourceTestcases = ({ source }: SourceTestcasesProps) => {
  const [adding, setAdding] = useState(false);
  const { datasets, loaded, error, reload } = useDatasets();
  const attached = datasets.filter(
    (item) => item.source_type === "data_source" && item.source_id === source.id,
  );

  return (
    <section
      aria-label="Test cases"
      className={cn(cardVariants(), "studio-data-source-testcases grid gap-4 p-5")}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid flex-1 basis-60 gap-0.5">
          <h2 className="studio-display text-lg font-semibold">Test cases</h2>
          <p className="text-sm text-muted-foreground">
            Questions with known answers, used to score agents that read this data source.
          </p>
        </div>
        <Button
          variant="secondary"
          className="studio-source-testcase-add"
          onClick={() => setAdding(true)}
        >
          <Plus /> Add test cases
        </Button>
      </div>
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!loaded && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test cases…
        </p>
      )}
      {loaded && attached.length === 0 && (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No test cases yet.
        </p>
      )}
      {attached.length > 0 && (
        <ul className="grid gap-2">
          {attached.map((item) => (
            <li
              key={item.id}
              className="studio-source-testcase-row relative flex items-center gap-3 rounded-xl border border-border p-3 text-sm transition-colors hover:bg-muted/30"
            >
              <ListChecks className="size-4 shrink-0 text-primary" aria-hidden />
              <div className="grid min-w-0 flex-1 gap-0.5">
                {/* after:inset-0 phủ link lên cả dòng: bấm đâu cũng mở bộ đề. */}
                <Link
                  href={`/dataset/${item.id}`}
                  className="font-medium after:absolute after:inset-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  {item.n_cases.toLocaleString()} test case{item.n_cases === 1 ? "" : "s"}
                </Link>
                <p className="break-words text-muted-foreground">
                  Graded by: {kindLabel[item.kind]}
                  {item.judge_model && ` (${item.judge_model})`}
                </p>
              </div>
              {item.n_cases > 0 && (
                <Button asChild variant="ghost" size="sm" className="relative z-1">
                  <Link href={`/scoring/new?source=${item.id}`}>
                    <Play /> New test
                  </Link>
                </Button>
              )}
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            </li>
          ))}
        </ul>
      )}
      {adding && <SourceDialog source={source} onClose={() => setAdding(false)} />}
    </section>
  );
};
