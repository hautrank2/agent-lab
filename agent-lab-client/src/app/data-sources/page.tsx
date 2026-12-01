import type { Metadata } from "next";
import { DataSourceList } from "./_components/data-source-list";

export const metadata: Metadata = {
  title: "Data sources",
};

export default function DataSourcesPage() {
  return <DataSourceList />;
}
