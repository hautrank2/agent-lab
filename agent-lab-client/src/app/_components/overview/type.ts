import type { LucideIcon } from "lucide-react";

export type OverviewStepModel = {
  title: string;
  desc: string;
  href: string;
  action: string;
  icon: LucideIcon;
  done: boolean;
};
