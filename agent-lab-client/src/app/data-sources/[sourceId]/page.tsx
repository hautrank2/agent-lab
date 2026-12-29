import type { Metadata } from "next";
import { DataSourceEditor } from "../_components/data-source-editor";

export const metadata: Metadata = {
  title: "Data source",
};

export default async function DataSourcePage({
  params,
  searchParams,
}: {
  params: Promise<{ sourceId: string }>;
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { sourceId } = await params;
  const { tab } = await searchParams;
  return (
    <div className="studio-data-source-detail-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <DataSourceEditor sourceId={sourceId} initialTab={typeof tab === "string" ? tab : undefined} />
    </div>
  );
}
