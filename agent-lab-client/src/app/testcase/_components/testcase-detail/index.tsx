"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";

import { PageHeading } from "~/app/_components/page-heading";
import { CaseDetail } from "~/app/scoring/_components/case-detail";
import { useCaseDetail } from "~/app/scoring/_components/case-detail/hook";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { TestcaseForm } from "../testcase-form";
import { useTestcaseActions } from "./hook";
import type { TestcaseDetailProps } from "./type";

/** Trang `/testcase/:id`: nội dung, đáp án và các lần chạy trước của một testcase. */
export const TestcaseDetail = ({ caseId }: TestcaseDetailProps) => {
  const view = useCaseDetail(caseId, null);
  const { detail } = view;
  // Bộ đề và bộ lọc của danh sách đi kèm trên URL, để quay lại đúng chỗ đang xem.
  const searchParams = useSearchParams();
  const listParams = new URLSearchParams(searchParams);
  const datasetId = listParams.get("dataset");
  listParams.delete("dataset");
  const listQuery = listParams.size ? `?${listParams}` : "";
  const listHref = datasetId ? `/dataset/${datasetId}${listQuery}` : "/dataset";
  const actions = useTestcaseActions({
    caseId,
    listHref,
    query: searchParams.size ? `?${searchParams}` : "",
    onChanged: view.reload,
  });

  return (
    <>
      <PageHeading
        className="studio-testcase-detail-heading"
        back={{ href: listHref, label: datasetId ? "Test cases" : "Datasets" }}
        title={detail ? `Question ${detail.question_id}` : "Test case"}
        description={
          detail ? [detail.db_id, detail.difficulty].filter(Boolean).join(" · ") : undefined
        }
      >
        {detail?.editable && (
          <>
            <Button
              variant="secondary"
              className="studio-testcase-delete"
              onClick={() => actions.setDialog("delete")}
            >
              <Trash2 /> Delete
            </Button>
            <Button
              variant="secondary"
              className="studio-testcase-edit"
              onClick={() => actions.setDialog("edit")}
            >
              <Pencil /> Edit
            </Button>
          </>
        )}
      </PageHeading>
      <CaseDetail
        view={view}
        className={cn(cardVariants(), "studio-testcase-detail min-w-0 p-6")}
      />
      {detail && actions.dialog === "edit" && (
        <TestcaseForm
          kind={detail.kind}
          initial={{
            question: detail.question,
            expected: detail.kind === "sql" ? detail.gold_sql : detail.expected,
            group: detail.db_id,
          }}
          onSubmit={actions.save}
          onClose={() => actions.setDialog(null)}
        />
      )}
      <ConfirmDialog
        open={actions.dialog === "delete"}
        onOpenChange={(open) => !open && actions.setDialog(null)}
        title={`Delete question ${detail?.question_id ?? ""}?`}
        description={actions.error ?? "Past runs keep this question and their results."}
        confirmLabel="Delete"
        destructive
        busy={actions.busy}
        onConfirm={() => void actions.remove()}
      />
    </>
  );
};
