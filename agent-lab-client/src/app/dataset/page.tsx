import type { Metadata } from "next";

import { DatasetList } from "./_components/dataset-list";

export const metadata: Metadata = {
  title: "Datasets",
};

const DatasetPage = () => (
  <div className="studio-dataset-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8 lg:h-full">
    <DatasetList />
  </div>
);

export default DatasetPage;
