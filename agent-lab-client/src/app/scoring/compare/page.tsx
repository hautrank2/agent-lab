import type { Metadata } from "next";

import { ScoringCompare } from "../_components/scoring-compare";

export const metadata: Metadata = {
  title: "Compare agents",
};

type ScoringComparePageProps = {
  searchParams: Promise<{ runs?: string | string[] }>;
};

const ScoringComparePage = async ({ searchParams }: ScoringComparePageProps) => {
  const { runs } = await searchParams;
  const ids = [...new Set([runs ?? []].flat().join(",").split(",").filter(Boolean))];
  return (
    <div className="studio-scoring-compare-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8">
      <ScoringCompare key={ids.join(",")} runIds={ids} />
    </div>
  );
};

export default ScoringComparePage;
