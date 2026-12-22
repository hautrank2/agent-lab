import type { Metadata } from "next";

import { GuestPlayground } from "./_components/guest-playground";

export const metadata: Metadata = {
  title: "Passage challenge",
  description:
    "Try document search with AI, no account needed: guess which passage answers a question, then see what the AI picked.",
};

export default function ChallengePage() {
  return <GuestPlayground />;
}
