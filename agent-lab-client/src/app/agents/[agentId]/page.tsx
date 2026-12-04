import type { Metadata } from "next";
import { AgentEditor } from "../_components/agent-editor";

export const metadata: Metadata = {
  title: "Agent",
};

export default async function AgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  return (
    <div className="studio-agent-detail-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <AgentEditor agentId={agentId} />
    </div>
  );
}
