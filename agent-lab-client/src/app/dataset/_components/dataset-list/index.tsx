"use client";

import { Plus, RefreshCw } from "lucide-react";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { ErrorNotice } from "~/app/scoring/_components/error-notice";
import { useDatasets } from "~/app/scoring/_components/hook";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { SourceDialog } from "../source-dialog";
import { DatasetTable } from "./dataset-table";

/** Trang `/dataset`: bảng các bộ đề, testcase của mỗi bộ ở `/dataset/:id`. */
export const DatasetList = () => {
  const [adding, setAdding] = useState(false);
  const { datasets, dataset, error, reloading, reload } = useDatasets();

  return (
    <>
      <PageHeading
        className="studio-dataset-heading"
        title="Datasets"
        description="Test cases used to score agents. Add your own to a knowledge base, data source or drive."
      >
        <Button
          variant="secondary"
          className="studio-dataset-reload"
          disabled={reloading}
          onClick={reload}
        >
          <RefreshCw className={cn(reloading && "animate-spin")} /> Reload
        </Button>
        <Button className="studio-dataset-add" onClick={() => setAdding(true)}>
          <Plus /> Add test cases
        </Button>
      </PageHeading>

      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!dataset && !error && (
        <p className="studio-dataset-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading datasets…
        </p>
      )}
      {dataset && (
        <div className={cn(cardVariants(), "flex min-h-0 flex-col overflow-hidden")}>
          <DatasetTable datasets={datasets} />
        </div>
      )}
      {adding && <SourceDialog onClose={() => setAdding(false)} />}
    </>
  );
};
