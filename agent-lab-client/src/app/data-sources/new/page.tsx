import type { Metadata } from "next";
import { DataSourceEditor } from "../_components/data-source-editor";

export const metadata: Metadata = {
  title: "Add data source",
};

export default function NewDataSourcePage() {
  return <DataSourceEditor />;
}
