import type { Metadata } from "next";
import { DataSourceList } from "./_components/data-source-list";

export const metadata: Metadata = {
  title: "Data sources",
};

export default function DataSourcesPage() {
  return (
    <div className="studio-data-sources-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <DataSourceList />
    </div>
  );
}
