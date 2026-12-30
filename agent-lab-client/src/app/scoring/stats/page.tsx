import type { Metadata } from "next";

import { ScoringStats } from "../_components/scoring-stats";

export const metadata: Metadata = {
  title: "Statistics",
};

const ScoringStatsPage = () => (
  <div className="studio-scoring-stats-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8">
    <ScoringStats />
  </div>
);

export default ScoringStatsPage;
