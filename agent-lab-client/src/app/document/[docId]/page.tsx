import type { Metadata } from "next";
import { DocumentReader } from "./_components/document-reader";

export const metadata: Metadata = {
  title: "Document",
};

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ docId: string }>;
}) {
  const { docId } = await params;
  return (
    <div className="studio-document-page mx-auto w-full max-w-7xl px-4 pb-8 sm:px-6">
      <DocumentReader docId={docId} />
    </div>
  );
}
