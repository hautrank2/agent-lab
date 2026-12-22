import { ExternalLink } from "lucide-react";
import { useState } from "react";

import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { CaseBrowser } from "../case-browser";
import { CaseDetailDialog } from "../case-detail-dialog";
import { ErrorNotice } from "../error-notice";
import { formatPercent } from "../format";
import { useDatasetCases, useDatasets } from "../hook";

/** Tab xem các bộ đề: chọn một bộ, xem testcase và kết quả mới nhất của từng câu. */
export const DatasetCases = () => {
  const { datasets, dataset, setDatasetId, error: datasetError, reload: reloadDatasets } =
    useDatasets();
  const { rows, error, reload } = useDatasetCases(dataset?.id ?? null);
  const [openId, setOpenId] = useState<string | null>(null);

  const count = (status: string) => rows?.filter((row) => row.status === status).length ?? 0;
  const passed = count("passed");
  const graded = passed + count("failed");

  if (datasetError) return <ErrorNotice message={datasetError} onRetry={reloadDatasets} />;

  return (
    <div className="studio-scoring-datasets flex min-h-0 min-w-0 flex-col gap-4 p-0.5">
      <div
        role="group"
        aria-label="Datasets"
        className="studio-scoring-dataset-list grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        {datasets.map((item) => {
          const active = item.id === dataset?.id;
          return (
            <button
              key={item.id}
              type="button"
              data-dataset-id={item.id}
              aria-pressed={active}
              onClick={() => setDatasetId(item.id)}
              className={cn(
                cardVariants(),
                "studio-scoring-dataset-card grid cursor-pointer content-start gap-1.5 p-5 text-left focus-visible:outline-2 focus-visible:outline-primary",
                active && "ring-2 ring-primary",
              )}
            >
              <span className="font-semibold">{item.name}</span>
              <span className="text-sm leading-6 text-muted-foreground">{item.description}</span>
              <span className="text-xs text-muted-foreground">
                {item.n_cases} test cases · {item.engine}
              </span>
            </button>
          );
        })}
      </div>

      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!rows && !error && (
        <p className="studio-scoring-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test cases…
        </p>
      )}
      {rows && dataset && (
        <>
          <div className="studio-scoring-dataset-summary flex flex-wrap items-baseline gap-x-6 gap-y-2 px-1 text-sm text-muted-foreground">
            <span>
              Latest results: <b className="font-medium text-foreground">{passed}</b> passed of{" "}
              {graded} scored ({formatPercent(graded ? (100 * passed) / graded : null)})
            </span>
            <a
              href={dataset.source_url}
              target="_blank"
              rel="noreferrer"
              className="studio-scoring-dataset-source inline-flex items-center gap-1 text-primary hover:underline"
            >
              Source <ExternalLink className="size-3.5" />
            </a>
          </div>
          <CaseBrowser key={dataset.id} rows={rows} onOpen={(row) => setOpenId(row.id)} />
        </>
      )}
      {openId && (
        <CaseDetailDialog caseId={openId} resultId={null} onClose={() => setOpenId(null)} />
      )}
    </div>
  );
};
