import type { Metadata } from "next";
import { Suspense } from "react";

import { TestcaseDetail } from "../_components/testcase-detail";

export const metadata: Metadata = {
  title: "Test case",
};

const TestcaseDetailPage = async ({ params }: { params: Promise<{ caseId: string }> }) => {
  const { caseId } = await params;
  return (
    <div className="studio-testcase-detail-page mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8 sm:px-8">
      <Suspense>
        <TestcaseDetail key={caseId} caseId={caseId} />
      </Suspense>
    </div>
  );
};

export default TestcaseDetailPage;
