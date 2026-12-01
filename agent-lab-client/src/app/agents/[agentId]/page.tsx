import type { Metadata } from "next";
import { AgentEditor } from "../_components/agent-editor";

export const metadata: Metadata = {
  title: "Agent",
};

export default async function AgentPage({ params }: { params: Promise<{ agentId: string }> }) {
  const { agentId } = await params;
  return <AgentEditor agentId={agentId} />;
}
