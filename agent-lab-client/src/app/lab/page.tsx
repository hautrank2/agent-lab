import type { Metadata } from "next";
import { LabWorkspace } from "./_components/lab-workspace";

export const metadata: Metadata = {
  title: "Lab",
};

export default function LabPage() {
  return <LabWorkspace />;
}
