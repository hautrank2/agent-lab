import type { AgentDriveInputModel } from "~/types";

export type DriveEditorProps = {
  /** Không có = tạo drive mới. */
  driveId?: string;
};

export type UseDriveEditorProps = DriveEditorProps;

export type DriveDraftModel = AgentDriveInputModel;
