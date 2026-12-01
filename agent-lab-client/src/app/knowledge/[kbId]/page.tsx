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
  return <KbDetail kbId={kbId} />;
}
