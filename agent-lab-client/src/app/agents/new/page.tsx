import type { Metadata } from "next";
import { AgentEditor } from "../_components/agent-editor";

export const metadata: Metadata = {
  title: "Create agent",
};

export default function NewAgentPage() {
  return <AgentEditor />;
}
