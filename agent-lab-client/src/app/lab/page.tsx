import type { Metadata } from "next";
import { LabWorkspace } from "./_components/lab-workspace";

export const metadata: Metadata = {
  title: "Lab",
};

export default function LabPage() {
  return (
    <div className="studio-lab-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <LabWorkspace />
    </div>
  );
}
