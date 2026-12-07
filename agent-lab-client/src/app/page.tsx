import type { Metadata } from "next";
import { Overview } from "./_components/overview";
import { STUDIO_NAME } from "./_components/studio-logo";

export const metadata: Metadata = {
  title: { absolute: `${STUDIO_NAME} | Overview` },
};

export default function AgentOverviewPage() {
  return (
    <div className="studio-overview-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <Overview />
    </div>
  );
}
