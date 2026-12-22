import type { Metadata } from "next";

import { TrialChat } from "./_components/trial-chat";

export const metadata: Metadata = {
  title: "Trial",
  description:
    "Chat with an AI assistant that shows its sources. No account needed, and the conversation is not saved.",
};

export default function TrialPage() {
  return <TrialChat />;
}
