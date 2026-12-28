"use client";

import { ExternalLink, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { CaseBrowser } from "~/app/scoring/_components/case-browser";
import { CaseDetailDialog } from "~/app/scoring/_components/case-detail-dialog";
import { ErrorNotice } from "~/app/scoring/_components/error-notice";
import { formatPercent, sourceHref } from "~/app/scoring/_components/format";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { SourceActions } from "../source-actions";
import { JudgePicker } from "../source-actions/judge-picker";
import { useDatasetPage } from "./hook";
import type { DatasetCasesProps } from "./type";

/** Trang `/dataset/:id`: bảng testcase của một bộ đề, chi tiết từng câu ở `/testcase/:id`. */
export const DatasetCases = ({ datasetId }: DatasetCasesProps) => {
  const t = useDatasetPage(datasetId);
  const [openId, setOpenId] = useState<string | null>(null);
  const { dataset, rows, passed, graded } = t;

  return (
    <>
      <PageHeading
        className="studio-dataset-cases-heading"
        back={{ href: "/dataset", label: "Datasets" }}
        title={dataset?.name ?? "Dataset"}
        description={dataset?.description}
      >
        <Button
          variant="secondary"
          className="studio-dataset-cases-reload"
          disabled={t.reloading}
          onClick={t.reload}
        >
          <RefreshCw className={cn(t.reloading && "animate-spin")} /> Reload
        </Button>
        {dataset?.source_type && <SourceActions dataset={dataset} onChanged={t.reload} />}
      </PageHeading>

      {t.error && <ErrorNotice message={t.error} onRetry={t.reload} />}

      {dataset && (
        <div className="studio-dataset-cases-meta flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-muted-foreground">
          {rows && (
            <span className="studio-dataset-cases-summary">
              <b className="font-medium text-foreground">{passed}</b> passed of {graded} scored
              ({formatPercent(graded ? (100 * passed) / graded : null)}) · {rows.length} test
              cases
            </span>
          )}
          {dataset.source_type && dataset.source_id ? (
            <Link
              href={sourceHref(dataset.source_type, dataset.source_id)}
              className="studio-dataset-cases-source text-primary hover:underline"
            >
              Open source
            </Link>
          ) : (
            <a
              href={dataset.source_url}
              target="_blank"
              rel="noreferrer"
              className="studio-dataset-cases-source inline-flex items-center gap-1 text-primary hover:underline"
            >
              Source <ExternalLink className="size-3.5" />
            </a>
          )}
          <JudgePicker dataset={dataset} onChanged={t.reload} />
        </div>
      )}

      {!rows && !t.error && (
        <p className="studio-dataset-cases-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test cases…
        </p>
      )}
      {rows?.length === 0 && (
        <p className="studio-dataset-cases-empty text-sm text-muted-foreground">
          No test cases yet. Add one, or import a CSV file.
        </p>
      )}
      {rows && rows.length > 0 && dataset && (
        <CaseBrowser
          kind={dataset.kind}
          rows={rows}
          onOpen={(row) => setOpenId(row.id)}
          rowHref={(row) => t.caseHref(row.id)}
          initialFilter={t.initialFilter}
          onFilterChange={t.setFilter}
        />
      )}
      {openId && (
        <CaseDetailDialog caseId={openId} resultId={null} onClose={() => setOpenId(null)} />
      )}
    </>
  );
};
