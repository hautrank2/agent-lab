"use client";

import { Plus, RefreshCw } from "lucide-react";
import Link from "next/link";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { cn } from "~/lib/utils";

import { ErrorNotice } from "../error-notice";
import { DatasetCases } from "./dataset-cases";
import { useScoringOverview } from "./hook";
import { RunTable } from "./run-table";

/** Trang `/scoring`: chỉ xem lịch sử chạy và các bộ đề. */
export const ScoringOverview = () => {
  const { tab, setTab, runList, datasetList, cases, reloading, reload } = useScoringOverview();
  const { runs, error } = runList;

  return (
    <>
      <PageHeading
        className="studio-scoring-heading"
        title="Scoring"
        description="How well models and agents turn questions into SQL. A test case passes when its SQL returns the same rows as the gold SQL."
      >
        <Button asChild className="studio-scoring-new-link">
          <Link href="/scoring/new">
            <Plus /> New test
          </Link>
        </Button>
      </PageHeading>

      <Tabs value={tab} onValueChange={setTab} className="studio-scoring-tabs flex min-h-0 min-w-0 flex-col gap-3">
        <div className="studio-scoring-tab-bar flex items-center justify-between gap-3">
          <TabsList className="studio-scoring-tab-list w-fit">
            <TabsTrigger value="runs">Test runs</TabsTrigger>
            <TabsTrigger value="datasets">Datasets</TabsTrigger>
          </TabsList>
          <Button
            variant="secondary"
            size="sm"
            className="studio-scoring-reload"
            disabled={reloading}
            onClick={reload}
          >
            <RefreshCw className={cn(reloading && "animate-spin")} /> Reload
          </Button>
        </div>
        <TabsContent value="runs" className="studio-scoring-runs-panel mt-0 min-h-0 min-w-0 flex-col data-[state=active]:flex">
          {error && <ErrorNotice message={error} onRetry={runList.reload} />}
          {!runs && !error && (
            <p className="studio-scoring-loading flex items-center gap-2 text-sm text-muted-foreground">
              <Spinner /> Loading test runs…
            </p>
          )}
          {runs?.length === 0 && (
            <div className="studio-scoring-runs-empty grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
              <p className="studio-display text-lg font-semibold">No test runs yet</p>
              <p className="max-w-sm text-sm text-muted-foreground">
                Pick a dataset and a model, then run a few test cases to see which ones pass.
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
              <RunTable runs={runs} />
            </div>
          )}
        </TabsContent>
        <TabsContent value="datasets" className="studio-scoring-datasets-panel mt-0 min-h-0 min-w-0 flex-col data-[state=active]:flex">
          <DatasetCases datasetList={datasetList} cases={cases} />
        </TabsContent>
      </Tabs>
    </>
  );
};
