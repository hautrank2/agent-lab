import type { Metadata } from "next";
import { DriveEditor } from "../_components/drive-editor";

export const metadata: Metadata = {
  title: "Drive",
};

export default async function DrivePage({
  params,
}: {
  params: Promise<{ driveId: string }>;
}) {
  const { driveId } = await params;
  return (
    <div className="studio-drive-detail-page mx-auto grid w-full max-w-4xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
      <DriveEditor driveId={driveId} />
    </div>
  );
}
