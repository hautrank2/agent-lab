"use client";

import { FileUp, Play, Plus, Trash2 } from "lucide-react";
import Link from "next/link";

import { TestcaseForm } from "~/app/testcase/_components/testcase-form";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { FileDropzone } from "~/components/shared/file-dropzone";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

import { useSourceActions } from "./hook";
import type { SourceActionsProps } from "./type";

/** Nút thêm, nhập CSV, chạy và xoá của testcase tự nhập. */
export const SourceActions = ({ dataset, onChanged }: SourceActionsProps) => {
  const a = useSourceActions({ dataset, onChanged });
  const addable = dataset.kind !== "shopping";

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="studio-dataset-delete"
        aria-label="Delete these test cases"
        title="Delete these test cases"
        onClick={() => a.open("delete")}
      >
        <Trash2 />
      </Button>
      {addable && (
        <>
          <Button
            variant="secondary"
            className="studio-dataset-import"
            onClick={() => a.open("import")}
          >
            <FileUp /> Import CSV
          </Button>
          <Button
            variant="secondary"
            className="studio-dataset-add-case"
            onClick={() => a.open("add")}
          >
            <Plus /> Add test case
          </Button>
        </>
      )}
      <Button asChild className="studio-dataset-run">
        <Link href={`/scoring/new?source=${dataset.id}`}>
          <Play /> New test
        </Link>
      </Button>

      {a.dialog === "add" && (
        <TestcaseForm kind={dataset.kind} onSubmit={a.add} onClose={a.close} />
      )}
      {a.dialog === "import" && (
        <Dialog open onOpenChange={(open) => !open && !a.busy && a.close()}>
          <DialogContent className="studio-dataset-import-dialog sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Import test cases</DialogTitle>
              <DialogDescription>
                A CSV file with the columns <code>question</code>, <code>expected</code> (
                {dataset.kind === "sql" ? "the correct SQL" : "the correct answer"}) and,
                optionally, <code>group</code>. If one line is wrong, nothing is added.
              </DialogDescription>
            </DialogHeader>
            <FileDropzone
              accept=".csv"
              disabled={a.busy}
              title={a.busy ? "Importing…" : "Drop a CSV file here"}
              hint="UTF-8, up to 5 MB"
              onFiles={(files) => void a.importFile(files[0])}
            />
            {a.error && (
              <p role="alert" className="text-sm break-words text-destructive">
                {a.error}
              </p>
            )}
          </DialogContent>
        </Dialog>
      )}
      <ConfirmDialog
        open={a.dialog === "delete"}
        onOpenChange={(open) => !open && a.close()}
        title={`Delete the test cases of ${dataset.name}?`}
        description={
          a.error ??
          `This removes ${dataset.n_cases} test case${dataset.n_cases === 1 ? "" : "s"}. The source itself and past runs stay.`
        }
        confirmLabel="Delete"
        destructive
        busy={a.busy}
        onConfirm={() => void a.remove()}
      />
    </>
  );
};
