import { useEffect, useState } from "react";

import { scoringRunListApi } from "~/lib/agent-api";
import type { AgentScoringRunModel } from "~/types";

import { errorMessage, pollInterval } from "../hook";

export const useRunList = () => {
  const [runs, setRuns] = useState<AgentScoringRunModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    scoringRunListApi(controller.signal)
      .then((next) => {
        setRuns(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [version]);

  const pollMs = pollInterval((runs ?? []).map((run) => run.status));
  useEffect(() => {
    if (pollMs === null) return;
    const timer = setInterval(() => setVersion((v) => v + 1), pollMs);
    return () => clearInterval(timer);
  }, [pollMs]);

  return { runs, error, reload: () => setVersion((v) => v + 1) };
};
