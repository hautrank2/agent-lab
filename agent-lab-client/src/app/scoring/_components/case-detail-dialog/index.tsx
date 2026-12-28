import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

import { CaseDetail } from "../case-detail";
import { useCaseDetail } from "../case-detail/hook";
import type { CaseDetailDialogProps } from "./type";

/** Xem nhanh một testcase mà không rời trang. Chỉ mount khi mở để luôn tải bản mới nhất. */
export const CaseDetailDialog = ({ caseId, resultId, onClose }: CaseDetailDialogProps) => {
  const view = useCaseDetail(caseId, resultId);
  const { detail } = view;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="studio-scoring-detail flex max-h-[90dvh] flex-col gap-0 p-0 sm:max-w-5xl">
        <DialogHeader className="studio-scoring-detail-header border-b border-border/60 p-6 pb-4">
          <DialogTitle>
            {detail ? `Question ${detail.question_id}` : "Test case"}
          </DialogTitle>
          <DialogDescription>
            {detail ? [detail.db_id, detail.difficulty].filter(Boolean).join(" · ") : "Loading…"}
          </DialogDescription>
        </DialogHeader>
        <CaseDetail view={view} className="min-h-0 overflow-y-auto p-6" />
      </DialogContent>
    </Dialog>
  );
};
