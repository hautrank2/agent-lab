import type { Metadata } from "next";
import { KbList } from "./_components/kb-list";

export const metadata: Metadata = {
  title: "Knowledge base",
};

export default function KnowledgeBasesPage() {
  return (
    <div className="studio-knowledge-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <KbList />
    </div>
  );
}
