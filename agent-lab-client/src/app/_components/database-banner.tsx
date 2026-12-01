"use client";

import { CircleAlert, Database, RotateCcw } from "lucide-react";
import { Button } from "~/components/ui/button";
import { apiUrlData } from "~/data/api";
import { cn } from "~/lib/utils";
import { useStudioConfig } from "./config-provider/hook";

/** Báo khi server tắt hoặc MongoDB chưa cấu hình / không kết nối được — kèm cách sửa. */
export const DatabaseBanner = ({ className }: { className?: string }) => {
  const { config, error, loading, refresh } = useStudioConfig();
  if (loading) return null;

  let title: string | null = null;
  let body: React.ReactNode = null;
  if (error) {
    title = "Cannot reach the server";
    body = (
      <>
        {error}. Run <code className="font-mono">python run.py</code> in{" "}
        <code className="font-mono">server</code> (the server must be at{" "}
        <code className="font-mono">{apiUrlData}</code>).
      </>
    );
  } else if (config && !config.database.configured) {
    title = "MongoDB is not configured";
    body = (
      <>
        Set <code className="font-mono">MONGODB_URI</code> in{" "}
        <code className="font-mono">agent-lab-server/.env</code> (Atlas free M0 or{" "}
        <code className="font-mono">mongodb://localhost:27017</code>) and restart the server. To try it
        right away: <code className="font-mono">MONGODB_URI=mongomock://</code> (in-memory data,
        lost on restart).
      </>
    );
  } else if (config && !config.database.connected) {
    title = "Cannot connect to MongoDB";
    body = config.database.error;
  }
  if (!title) return null;

  return (
    <div
      role="alert"
      className={cn(
        "studio-db-banner flex flex-wrap items-start gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm",
        className
      )}
    >
      {error ? (
        <CircleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
      ) : (
        <Database className="mt-0.5 size-5 shrink-0 text-amber-600" />
      )}
      <div className="grid min-w-0 flex-1 gap-1">
        <p className="font-semibold">{title}</p>
        <p className="leading-6 text-foreground/80">{body}</p>
      </div>
      <Button variant="outline" size="sm" onClick={refresh}>
        <RotateCcw />
        Retry
      </Button>
    </div>
  );
};
