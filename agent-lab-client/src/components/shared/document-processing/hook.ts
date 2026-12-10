import { useState } from "react";

import type { AgentIngestionStepModel } from "~/types";

import type {
  ProcessingSelectionType,
  UseDocumentProcessingProps,
} from "./type";

export const useDocumentProcessing = ({ doc }: UseDocumentProcessingProps) => {
  const [selection, setSelection] = useState<ProcessingSelectionType | null>(null);
  const steps = doc.processing_steps ?? [];
  const current =
    steps.find((step) => step.status === "running" || step.status === "error") ??
    steps.findLast((step) => step.status === "complete") ??
    steps[0];
  const following = !selection || selection.runId !== doc.processing_run_id;
  const selected = following
    ? current
    : steps.find((step) => step.id === selection.stepId) ?? current;
  const selectStep = (stepId: string) => {
    const step = steps.find((item) => item.id === stepId);
    if (!step || step.status === "pending") return;
    setSelection({ runId: doc.processing_run_id, stepId: step.id });
  };
  const navigate = (direction: number) => {
    const index = steps.findIndex((step) => step.id === selected?.id);
    const next: AgentIngestionStepModel | undefined = steps[index + direction];
    if (next) selectStep(next.id);
  };

  return {
    steps,
    current,
    selected,
    following,
    completed: steps.filter((step) => step.status === "complete").length,
    selectedIndex: steps.findIndex((step) => step.id === selected?.id),
    selectStep,
    follow: () => setSelection(null),
    previous: () => navigate(-1),
    next: () => navigate(1),
  };
};
