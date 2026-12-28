import { useEffect, useState } from "react";

import { labelDeleteApi, labelListApi, labelRenameApi } from "~/lib/agent-api";
import type { AgentLabelModel } from "~/types";

import type { LabelManagerProps } from "./type";

const messageOf = (err: unknown) => (err instanceof Error ? err.message : "Unknown error");

export const useLabelManager = ({ onChanged }: LabelManagerProps) => {
  const [labels, setLabels] = useState<AgentLabelModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<{ id: string; title: string } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    labelListApi(controller.signal)
      .then(setLabels)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(messageOf(err));
      });
    return () => controller.abort();
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onChanged();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return {
    labels,
    error,
    busy,
    editing,
    setEditing,
    deletingId,
    setDeletingId,
    rename: () =>
      run(async () => {
        if (!editing) return;
        const saved = await labelRenameApi(editing.id, editing.title.trim());
        setLabels((prev) => prev?.map((l) => (l.id === saved.id ? saved : l)) ?? null);
        setEditing(null);
      }),
    remove: (id: string) =>
      run(async () => {
        await labelDeleteApi(id);
        setLabels((prev) => prev?.filter((label) => label.id !== id) ?? null);
        setDeletingId(null);
      }),
  };
};
