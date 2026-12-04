import type { Metadata } from "next";
import { DataSourceEditor } from "../_components/data-source-editor";

export const metadata: Metadata = {
  title: "Add data source",
};

export default function NewDataSourcePage() {
  return (
    <div className="studio-data-source-new-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <DataSourceEditor />
    </div>
  );
}
