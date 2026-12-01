import type { Metadata } from "next";
import { DataSourceEditor } from "../_components/data-source-editor";

export const metadata: Metadata = {
  title: "Data source",
};

export default async function DataSourcePage({
  params,
}: {
  params: Promise<{ sourceId: string }>;
}) {
  const { sourceId } = await params;
  return <DataSourceEditor sourceId={sourceId} />;
}
