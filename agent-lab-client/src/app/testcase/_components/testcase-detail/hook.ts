import { useRouter } from "next/navigation";
import { useState } from "react";

import { errorMessage } from "~/app/scoring/_components/hook";
import { scoringTestcaseDeleteApi, scoringTestcaseUpdateApi } from "~/lib/agent-api";
import type { AgentScoringTestcaseInputModel } from "~/types";

import type { UseTestcaseActionsProps } from "./type";

export const useTestcaseActions = ({
  caseId,
  listHref,
  query,
  onChanged,
}: UseTestcaseActionsProps) => {
  const router = useRouter();
  const [dialog, setDialog] = useState<"edit" | "delete" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return {
    dialog,
    setDialog,
    busy,
    error,
    /** Lỗi do form tự hiện. */
    save: async (values: AgentScoringTestcaseInputModel) => {
      const saved = await scoringTestcaseUpdateApi(caseId, values);
      setDialog(null);
      // Câu đã chấm thì server tạo bản mới với id khác.
      if (saved.id === caseId) onChanged();
      else router.replace(`/testcase/${saved.id}${query}`);
    },
    remove: async () => {
      setBusy(true);
      setError(null);
      try {
        await scoringTestcaseDeleteApi(caseId);
        router.push(listHref);
      } catch (err) {
        setError(errorMessage(err));
        setBusy(false);
      }
    },
  };
};
