import type { Metadata } from "next";
import { AgentEditor } from "../_components/agent-editor";

export const metadata: Metadata = {
  title: "Create agent",
};

export default function NewAgentPage() {
  return (
    <div className="studio-agent-new-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <AgentEditor />
    </div>
  );
}
