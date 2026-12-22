import { useEffect, useState } from "react";

import {
  scoringRunGetApi,
  scoringRunReportApi,
  scoringRunResumeApi,
  scoringRunStopApi,
} from "~/lib/agent-api";
import type { AgentScoringReportFormatType, AgentScoringRunDetailModel } from "~/types";

import { errorMessage, pollInterval } from "../hook";

export const useScoringRun = (runId: string) => {
  const [detail, setDetail] = useState<AgentScoringRunDetailModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    scoringRunGetApi(runId, controller.signal)
      .then((next) => {
        setDetail(next);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(err));
      });
    return () => controller.abort();
  }, [runId, version]);

  const pollMs = detail ? pollInterval([detail.run.status]) : null;
  useEffect(() => {
    if (pollMs === null) return;
    const timer = setInterval(() => setVersion((v) => v + 1), pollMs);
    return () => clearInterval(timer);
  }, [pollMs]);

  const act = async (action: () => Promise<unknown>) => {
    setActionError(null);
    setBusy(true);
    try {
      await action();
      setVersion((v) => v + 1);
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    detail,
    loadError,
    actionError,
    busy,
    reload: () => setVersion((v) => v + 1),
    stop: () => void act(() => scoringRunStopApi(runId)),
    resume: () => void act(() => scoringRunResumeApi(runId)),
    download: (format: AgentScoringReportFormatType) => {
      if (!detail) return;
      const { model, mode, created_at } = detail.run;
      const name = model.split("/").pop() ?? model;
      const day = created_at.slice(0, 10);
      const filename = `scoring-${name}-${mode}-${day}-${runId.slice(-6)}.${format}`;
      void act(() => scoringRunReportApi(runId, format, filename));
    },
  };
};
