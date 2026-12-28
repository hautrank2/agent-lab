import { useEffect, useState } from "react";

import { scoringCaseGetApi } from "~/lib/agent-api";
import type { AgentScoringCaseDetailModel } from "~/types";

import { errorMessage } from "../hook";

export const useCaseDetail = (caseId: string, resultId: string | null) => {
  const [detail, setDetail] = useState<AgentScoringCaseDetailModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState(resultId);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    scoringCaseGetApi(caseId, controller.signal)
      .then(setDetail)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [caseId, version]);

  const attempt =
    detail?.results.find((result) => result.id === attemptId) ?? detail?.results[0] ?? null;
  return { detail, error, attempt, setAttemptId, reload: () => setVersion((v) => v + 1) };
};
