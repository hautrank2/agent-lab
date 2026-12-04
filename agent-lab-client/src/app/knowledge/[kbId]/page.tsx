import type { Metadata } from "next";
import { KbDetail } from "./_components/kb-detail";

export const metadata: Metadata = {
  title: "Knowledge base",
};

export default async function KnowledgeBasePage({
  params,
}: {
  params: Promise<{ kbId: string }>;
}) {
  const { kbId } = await params;
  return (
    <div className="studio-kb-detail-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <KbDetail kbId={kbId} />
    </div>
  );
}
