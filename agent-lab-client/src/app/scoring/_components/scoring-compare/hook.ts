import { useEffect, useState } from "react";

import { scoringRunGetApi, scoringRunStopApi } from "~/lib/agent-api";
import type { AgentScoringRunDetailModel } from "~/types";

import { errorMessage } from "../hook";
import { compareRows, compareScores, isActive } from "./score";

const POLL_MS = 2000;
/** Khi chỉ còn run tạm dừng chờ hạn mức, hoặc vừa mất kết nối. */
const SLOW_POLL_MS = 10_000;

export const useScoringCompare = (runIds: string[]) => {
  const [details, setDetails] = useState<AgentScoringRunDetailModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stopping, setStopping] = useState(false);
  const [onlyDifferent, setOnlyDifferent] = useState(false);
  const [version, setVersion] = useState(0);
  const key = runIds.join(",");

  useEffect(() => {
    const ids = key.split(",").filter(Boolean);
    if (ids.length < 2) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Hẹn lần sau khi lần này đã xong, để server chậm không bị gọi chồng.
    const load = async () => {
      try {
        const next = await Promise.all(
          ids.map((id) => scoringRunGetApi(id, controller.signal)),
        );
        if (controller.signal.aborted) return;
        setDetails(next);
        setError(null);
        const statuses = next.map(({ run }) => run.status);
        if (statuses.some(isActive)) {
          const waiting = statuses.every((status) => !isActive(status) || status === "paused");
          timer = setTimeout(() => void load(), waiting ? SLOW_POLL_MS : POLL_MS);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(errorMessage(err));
        timer = setTimeout(() => void load(), SLOW_POLL_MS);
      }
    };
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, version]);

  const reload = () => setVersion((v) => v + 1);
  const rows = compareRows(details ?? []);
  const active = (details ?? []).filter(({ run }) => isActive(run.status));

  return {
    details,
    scores: compareScores(details ?? [], rows),
    rows: onlyDifferent ? rows.filter((row) => row.differs) : rows,
    nDifferent: rows.filter((row) => row.differs).length,
    nShared: rows.length,
    /** Các run không cùng bộ câu hỏi. */
    partial: (details ?? []).some(({ results }) => results.length !== rows.length),
    onlyDifferent,
    setOnlyDifferent,
    error,
    reload,
    active: active.length > 0,
    stopping,
    stop: async () => {
      setStopping(true);
      try {
        await Promise.all(active.map(({ run }) => scoringRunStopApi(run.id)));
        reload();
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setStopping(false);
      }
    },
  };
};
