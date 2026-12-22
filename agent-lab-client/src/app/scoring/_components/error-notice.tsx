import { CircleAlert, RefreshCw } from "lucide-react";

import { Button } from "~/components/ui/button";

import type { ErrorNoticeProps } from "./type";

export const ErrorNotice = ({ message, onRetry }: ErrorNoticeProps) => (
  <div
    role="alert"
    className="studio-scoring-error flex items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
  >
    <CircleAlert className="size-5 shrink-0" />
    <span className="min-w-0 flex-1 break-words">{message}</span>
    {onRetry && (
      <Button variant="secondary" onClick={onRetry}>
        <RefreshCw /> Try again
      </Button>
    )}
  </div>
);
