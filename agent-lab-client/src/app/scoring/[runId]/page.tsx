import type { Metadata } from "next";

import { ScoringRun } from "../_components/scoring-run";

export const metadata: Metadata = {
  title: "Test run",
};

const ScoringRunPage = async ({ params }: { params: Promise<{ runId: string }> }) => {
  const { runId } = await params;
  return (
    <div className="studio-scoring-run-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8 lg:h-full">
      <ScoringRun key={runId} runId={runId} />
    </div>
  );
};

export default ScoringRunPage;
