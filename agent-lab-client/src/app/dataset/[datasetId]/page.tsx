import type { Metadata } from "next";
import { Suspense } from "react";

import { DatasetCases } from "../_components/dataset-cases";

export const metadata: Metadata = {
  title: "Dataset",
};

const DatasetCasesPage = async ({ params }: { params: Promise<{ datasetId: string }> }) => {
  const { datasetId } = await params;
  return (
    <div className="studio-dataset-cases-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8 lg:h-full">
      {/* DatasetCases đọc bộ lọc từ URL bằng useSearchParams nên cần Suspense. */}
      <Suspense>
        <DatasetCases key={datasetId} datasetId={datasetId} />
      </Suspense>
    </div>
  );
};

export default DatasetCasesPage;
