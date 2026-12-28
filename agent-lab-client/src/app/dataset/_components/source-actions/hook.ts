import { useRouter } from "next/navigation";
import { useState } from "react";

import { errorMessage } from "~/app/scoring/_components/hook";
import {
  scoringEvaluationDeleteApi,
  scoringTestcaseCreateApi,
  scoringTestcaseImportApi,
} from "~/lib/agent-api";
import type { AgentScoringTestcaseInputModel } from "~/types";

import type { SourceActionsProps } from "./type";

export const useSourceActions = ({ dataset, onChanged }: SourceActionsProps) => {
  const router = useRouter();
  const [dialog, setDialog] = useState<"add" | "import" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorMessage(err));
    }
    setBusy(false);
  };

  return {
    dialog,
    open: (name: "add" | "import" | "delete") => {
      setError(null);
      setDialog(name);
    },
    close: () => setDialog(null),
    busy,
    error,
    /** Lỗi do form tự hiện. */
    add: async (values: AgentScoringTestcaseInputModel) => {
      await scoringTestcaseCreateApi(dataset.id, values);
      setDialog(null);
      onChanged();
    },
    importFile: (file: File | undefined) =>
      run(async () => {
        if (!file) return;
        await scoringTestcaseImportApi(dataset.id, file);
        setDialog(null);
        onChanged();
      }),
    remove: () =>
      run(async () => {
        await scoringEvaluationDeleteApi(dataset.id);
        router.push("/dataset");
      }),
  };
};
