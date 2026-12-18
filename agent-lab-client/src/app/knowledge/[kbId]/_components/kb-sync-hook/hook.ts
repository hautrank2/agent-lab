import { useState } from "react";
import { kbSyncHookCreateApi, kbSyncHookDeleteApi, kbSyncHookUrl } from "~/lib/agent-api";
import type { UseKbSyncHookProps } from "./type";

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

export const useKbSyncHook = ({ kbId, enabled: initialEnabled }: UseKbSyncHookProps) => {
  const [enabled, setEnabled] = useState(initialEnabled);
  // URL kèm secret chỉ có ngay sau khi tạo; server không trả lại lần nữa.
  const [hookUrl, setHookUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const create = async () => {
    if (enabled && !window.confirm("Create a new secret? The current webhook URL stops working.")) return;
    setBusy(true);
    setError(null);
    try {
      const hook = await kbSyncHookCreateApi(kbId);
      setHookUrl(kbSyncHookUrl(hook.path));
      setEnabled(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    if (!window.confirm("Turn off the sync webhook? Calls to its URL will fail.")) return;
    setBusy(true);
    setError(null);
    try {
      await kbSyncHookDeleteApi(kbId);
      setEnabled(false);
      setHookUrl(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!hookUrl) return;
    try {
      await navigator.clipboard.writeText(`curl -X POST ${hookUrl}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard bị chặn: người dùng vẫn bôi đen copy được.
    }
  };

  return { enabled, hookUrl, busy, error, copied, create, disable, copy };
};
