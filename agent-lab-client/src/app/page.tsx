import type { Metadata } from "next";
import { Overview } from "./_components/overview";

export const metadata: Metadata = {
  title: { absolute: "Nimbus | Overview" },
};

export default function AgentOverviewPage() {
  return <Overview />;
}
