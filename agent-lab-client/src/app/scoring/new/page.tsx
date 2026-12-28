import type { Metadata } from "next";
import { Suspense } from "react";

import { ScoringNew } from "../_components/scoring-new";

export const metadata: Metadata = {
  title: "New test",
};

const ScoringNewPage = () => (
  <div className="studio-scoring-new-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8 lg:h-full">
    {/* ScoringNew đọc nguồn chọn sẵn từ URL bằng useSearchParams nên cần Suspense. */}
    <Suspense>
      <ScoringNew />
    </Suspense>
  </div>
);

export default ScoringNewPage;
