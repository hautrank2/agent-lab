import type { Metadata } from "next";
import { AgentList } from "./_components/agent-list";

export const metadata: Metadata = {
  title: "Agents",
};

export default function AgentsPage() {
  return (
    <div className="studio-agents-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <AgentList />
    </div>
  );
}
