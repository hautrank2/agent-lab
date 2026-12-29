"use client";

import { kindLabel, sourceTypeLabel } from "~/app/scoring/_components/format";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import type { AgentScoringDatasetKindType, AgentScoringSourceType } from "~/types";

import { useSourceDialog } from "./hook";
import type { SourceDialogProps } from "./type";

const sourceTypeData: AgentScoringSourceType[] = ["knowledge_base", "data_source", "drive"];

const kindHintData: Record<AgentScoringDatasetKindType, string> = {
  sql: "You write the correct SQL. A test passes when the agent's SQL returns the same rows.",
  answer: "You write the correct answer. A second model decides whether the agent's answer matches.",
  shopping: "Adds the 750 ShoppingBench questions and grades the products the agent picks.",
};

const fieldClass = "grid min-w-0 gap-1.5 text-sm font-medium";

/** Chọn nguồn và cách chấm, xong mở trang để nhập testcase. */
export const SourceDialog = ({ source, onClose }: SourceDialogProps) => {
  const s = useSourceDialog({ source });

  return (
    <Dialog open onOpenChange={(open) => !open && !s.busy && onClose()}>
      <DialogContent className="studio-dataset-source-dialog sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add test cases</DialogTitle>
          <DialogDescription>
            {source
              ? `Pick how answers about ${source.name} are graded.`
              : "Pick the source the agent must read to answer, and how its answers are graded."}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void s.create();
          }}
        >
          {!source && (
            <>
              <div className={fieldClass}>
                Source type
                <Select
                  value={s.type}
                  onValueChange={(value) => s.setType(value as AgentScoringSourceType)}
                >
                  <SelectTrigger aria-label="Source type" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {sourceTypeData.map((type) => (
                      <SelectItem key={type} value={type}>
                        {sourceTypeLabel[type]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className={fieldClass}>
                {sourceTypeLabel[s.type]}
                <Select
                  value={s.source?.id ?? ""}
                  onValueChange={s.setSource}
                  disabled={s.options.length === 0}
                >
                  <SelectTrigger aria-label={sourceTypeLabel[s.type]} className="w-full">
                    <SelectValue placeholder={s.loading ? "Loading…" : "None yet"} />
                  </SelectTrigger>
                  <SelectContent>
                    {s.options.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          {s.source && (
            <div className={fieldClass}>
              Graded by
              <Select
                value={s.kind}
                onValueChange={(value) => s.setKind(value as AgentScoringDatasetKindType)}
              >
                <SelectTrigger aria-label="Graded by" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {s.source.kinds.map((kind) => (
                    <SelectItem key={kind} value={kind}>
                      {kindLabel[kind]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs leading-5 font-normal text-muted-foreground">
                {kindHintData[s.kind]}
              </span>
            </div>
          )}
          {s.source && s.kind === "answer" && (
            <div className={fieldClass}>
              Judge model
              <Select value={s.judge?.value ?? ""} onValueChange={s.setJudge}>
                <SelectTrigger aria-label="Judge model" className="w-full">
                  <SelectValue placeholder="No LLM configured" />
                </SelectTrigger>
                <SelectContent>
                  {s.judges.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-xs leading-5 font-normal text-muted-foreground">
                Use a model different from the ones you test.
              </span>
            </div>
          )}
          {s.error && (
            <p role="alert" className="text-sm break-words text-destructive">
              {s.error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={s.busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={!s.ready || s.busy}>
              {s.busy && <Spinner />} Continue
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
