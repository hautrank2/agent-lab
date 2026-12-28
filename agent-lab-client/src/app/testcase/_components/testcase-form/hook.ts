import { useState } from "react";

import { errorMessage } from "~/app/scoring/_components/hook";
import type { AgentScoringTestcaseInputModel } from "~/types";

import type { TestcaseFormProps } from "./type";

const emptyValues: AgentScoringTestcaseInputModel = { question: "", expected: "", group: "" };

export const useTestcaseForm = ({
  initial,
  onSubmit,
}: Pick<TestcaseFormProps, "initial" | "onSubmit">) => {
  const [values, setValues] = useState(initial ?? emptyValues);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return {
    values,
    change: (part: Partial<AgentScoringTestcaseInputModel>) =>
      setValues((prev) => ({ ...prev, ...part })),
    busy,
    error,
    complete: values.question.trim() !== "" && values.expected.trim() !== "",
    submit: async () => {
      setBusy(true);
      setError(null);
      try {
        await onSubmit(values);
      } catch (err) {
        setError(errorMessage(err));
        setBusy(false);
      }
    },
  };
};
