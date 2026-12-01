import type { Metadata } from "next";
import { KbList } from "./_components/kb-list";

export const metadata: Metadata = {
  title: "Knowledge base",
};

export default function KnowledgeBasesPage() {
  return <KbList />;
}
