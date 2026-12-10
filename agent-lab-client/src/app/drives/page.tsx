import type { Metadata } from "next";
import { DriveList } from "./_components/drive-list";

export const metadata: Metadata = {
  title: "Drives",
};

export default function DrivesPage() {
  return (
    <div className="studio-drives-page mx-auto grid w-full max-w-6xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <DriveList />
    </div>
  );
}
