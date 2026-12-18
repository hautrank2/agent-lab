"use client";

import { Check, CircleAlert, Copy, KeyRound, Power, Webhook } from "lucide-react";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { useKbSyncHook } from "./hook";
import type { KbSyncHookProps } from "./type";

/** Webhook để website nguồn tự gọi Sync mọi tài liệu URL sau mỗi lần deploy. */
export const KbSyncHook = (props: KbSyncHookProps) => {
  const { enabled, hookUrl, busy, error, copied, create, disable, copy } = useKbSyncHook(props);

  return (
    <section className={cn(cardVariants(), "studio-kb-sync-hook grid gap-3 p-4")}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex flex-1 items-center gap-2 text-sm font-semibold">
          <Webhook className="size-4 text-primary" />
          Auto-sync webhook
          <span className="font-normal text-muted-foreground">· {enabled ? "on" : "off"}</span>
        </h3>
        <Button type="button" variant="outline" size="sm" onClick={create} disabled={busy}>
          {busy ? <Spinner /> : <KeyRound />}
          {enabled ? "New secret" : "Create webhook"}
        </Button>
        {enabled && (
          <Button type="button" variant="ghost" size="sm" onClick={disable} disabled={busy}>
            <Power />
            Turn off
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Call the webhook after each deploy of the source website (e.g. a GitHub Action) to sync
        every URL document of this knowledge base. Only changed documents are processed again.
      </p>
      {hookUrl && (
        <div className="grid gap-2">
          <p className="text-xs font-medium text-primary">
            Copy it now — the secret is shown only once.
          </p>
          <div className="flex items-start gap-2">
            <pre className="min-w-0 flex-1 overflow-x-auto rounded-lg bg-[var(--studio-code)] p-2 font-mono text-[11px] leading-5">
              curl -X POST {hookUrl}
            </pre>
            <Button type="button" variant="ghost" size="sm" onClick={copy}>
              {copied ? <Check /> : <Copy />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </section>
  );
};
