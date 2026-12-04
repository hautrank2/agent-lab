import type { Metadata } from "next";
import { Overview } from "./_components/overview";

export const metadata: Metadata = {
  title: { absolute: "Nimbus | Overview" },
};

export default function AgentOverviewPage() {
  return (
    <div className="studio-overview-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <Overview />
    </div>
  );
}
