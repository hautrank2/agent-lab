import { useEffect, useState } from "react";

import { scoringRunListApi } from "~/lib/agent-api";
import type { AgentScoringRunModel } from "~/types";

import { errorMessage } from "../hook";

/** Lịch sử chạy. Trang chỉ xem nên không tự hỏi lại server; nút Reload tải lại. */
export const useRunList = () => {
  const [runs, setRuns] = useState<AgentScoringRunModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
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
      })
      .finally(() => {
        if (!controller.signal.aborted) setReloading(false);
      });
    return () => controller.abort();
  }, [version]);

  return {
    runs,
    error,
    /** Chỉ là lần tải lại do người dùng bấm, không tính lần tải đầu. */
    reloading,
    reload: () => {
      setReloading(true);
      setVersion((v) => v + 1);
    },
  };
};
