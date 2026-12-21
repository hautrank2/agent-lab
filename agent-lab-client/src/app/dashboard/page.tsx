import type { Metadata } from "next";

import { PerformanceDashboard } from "./_components/performance-dashboard";

export const metadata: Metadata = {
  title: "Dashboard | Hiệu suất Agent",
};

const DashboardPage = () => (
  <div className="studio-dashboard-page mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 gap-6 px-4 py-8 sm:px-8 lg:py-10">
    <PerformanceDashboard />
  </div>
);

export default DashboardPage;
