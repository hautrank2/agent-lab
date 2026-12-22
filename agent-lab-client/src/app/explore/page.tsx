import type { Metadata } from "next";

import { ExploreLanding } from "./_components/explore-landing";

export const metadata: Metadata = {
  title: "Explore",
  description:
    "H2 Studio turns your files, websites and databases into AI agents that show where every answer came from. Try it without an account.",
};

export default function ExplorePage() {
  return <ExploreLanding />;
}
