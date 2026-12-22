import type { Metadata } from "next";

import { ScoringOverview } from "./_components/scoring-overview";

export const metadata: Metadata = {
  title: "Scoring",
};

const ScoringPage = () => (
  <div className="studio-scoring-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8 lg:h-full">
    <ScoringOverview />
  </div>
);

export default ScoringPage;
