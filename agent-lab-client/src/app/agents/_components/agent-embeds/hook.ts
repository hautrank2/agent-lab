import { useEffect, useState } from "react";
import {
  embedCreateApi,
  embedDeleteApi,
  embedListApi,
  embedUpdateApi,
  embedWidgetUrl,
} from "~/lib/agent-api";
import type { AgentEmbedInputModel, AgentEmbedModel } from "~/types";
import type { EmbedDraftType, UseAgentEmbedsProps } from "./type";

const NEW_ID = "new";

const emptyDraft: EmbedDraftType = {
  name: "Website",
  origins_text: "",
  rate_limit_per_min: 10,
  title: "",
  greeting: "",
};

const toDraft = (embed: AgentEmbedModel): EmbedDraftType => ({
  name: embed.name,
  origins_text: embed.allowed_origins.join("\n"),
  rate_limit_per_min: embed.rate_limit_per_min,
  title: embed.title,
  greeting: embed.greeting,
});

const toInput = (draft: EmbedDraftType): Omit<AgentEmbedInputModel, "enabled"> => ({
  name: draft.name.trim() || "Website",
  allowed_origins: draft.origins_text
    .split(/[\n,]/)
    .map((origin) => origin.trim())
    .filter(Boolean),
  rate_limit_per_min: draft.rate_limit_per_min,
  title: draft.title.trim(),
  greeting: draft.greeting.trim(),
});

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Unknown error");

/** Thẻ script đặt vào website; `defer` để không chặn trang tải. */
const buildEmbedSnippet = (key: string) =>
  `<script src="${embedWidgetUrl}" data-key="${key}" defer></script>`;

export const useAgentEmbeds = ({ agentId }: UseAgentEmbedsProps) => {
  const [embeds, setEmbeds] = useState<AgentEmbedModel[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // id khoá đang sửa, NEW_ID khi tạo mới, null khi không mở form.
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<EmbedDraftType>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    embedListApi(agentId, controller.signal)
      .then(setEmbeds)
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err));
      });
    return () => controller.abort();
  }, [agentId]);

  const replace = (updated: AgentEmbedModel) => {
    setEmbeds((current) => (current ?? []).map((e) => (e.id === updated.id ? updated : e)));
  };

  const startCreate = () => {
    setError(null);
    setDraft(emptyDraft);
    setEditingId(NEW_ID);
  };

  const startEdit = (embed: AgentEmbedModel) => {
    setError(null);
    setDraft(toDraft(embed));
    setEditingId(embed.id);
  };

  const cancel = () => setEditingId(null);

  const changeDraft = (patch: Partial<EmbedDraftType>) => {
    setDraft((current) => ({ ...current, ...patch }));
  };

  const save = async () => {
    if (!editingId) return;
    setSaving(true);
    setError(null);
    try {
      if (editingId === NEW_ID) {
        const created = await embedCreateApi(agentId, { ...toInput(draft), enabled: true });
        setEmbeds((current) => [...(current ?? []), created]);
      } else {
        replace(await embedUpdateApi(editingId, toInput(draft)));
      }
      setEditingId(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (embed: AgentEmbedModel) => {
    setBusyId(embed.id);
    setError(null);
    try {
      replace(await embedUpdateApi(embed.id, { enabled: !embed.enabled }));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (embed: AgentEmbedModel) => {
    const ok = window.confirm(
      `Delete embed key "${embed.name}"? Websites using it stop showing the chat. Past visitor conversations are kept.`
    );
    if (!ok) return;
    setBusyId(embed.id);
    setError(null);
    try {
      await embedDeleteApi(embed.id);
      setEmbeds((current) => (current ?? []).filter((e) => e.id !== embed.id));
      if (editingId === embed.id) setEditingId(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const copySnippet = async (embed: AgentEmbedModel) => {
    try {
      await navigator.clipboard.writeText(buildEmbedSnippet(embed.key));
      setCopiedId(embed.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard bị chặn: người dùng vẫn bôi đen copy được.
    }
  };

  return {
    embeds,
    error,
    editingId,
    isCreating: editingId === NEW_ID,
    draft,
    saving,
    busyId,
    copiedId,
    startCreate,
    startEdit,
    cancel,
    changeDraft,
    save,
    toggle,
    remove,
    copySnippet,
    snippetFor: buildEmbedSnippet,
  };
};
