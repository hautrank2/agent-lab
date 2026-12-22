import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleStop,
  CircleX,
  Clock3,
} from "lucide-react";

import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import type { StatusBadgeProps } from "./type";

const statusData = {
  passed: { label: "Passed", icon: CircleCheck, className: "bg-emerald-600/12 text-[light-dark(#047857,#34d399)]" },
  failed: { label: "Failed", icon: CircleX, className: "bg-destructive/12 text-destructive" },
  error: { label: "Error", icon: CircleAlert, className: "bg-amber-600/12 text-[light-dark(#92400e,#fbbf24)]" },
  pending: { label: "Waiting", icon: Clock3, className: "bg-secondary text-secondary-foreground" },
  queued: { label: "Waiting", icon: Clock3, className: "bg-secondary text-secondary-foreground" },
  running: { label: "Running", icon: null, className: "bg-primary-container text-on-primary-container" },
  paused: { label: "Paused", icon: CirclePause, className: "bg-amber-600/12 text-[light-dark(#92400e,#fbbf24)]" },
  stopped: { label: "Stopped", icon: CircleStop, className: "bg-secondary text-secondary-foreground" },
  done: { label: "Done", icon: CircleCheck, className: "bg-primary-container text-on-primary-container" },
  not_run: { label: "Not run", icon: CircleDashed, className: "text-muted-foreground" },
} as const;

/** Nhãn trạng thái của một câu hoặc một run: có icon và chữ, không chỉ dựa vào màu. */
export const StatusBadge = ({ status }: StatusBadgeProps) => {
  const { label, icon: Icon, className } = statusData[status];
  return (
    <span
      data-status={status}
      className={cn(
        "studio-scoring-status inline-flex w-fit items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium whitespace-nowrap",
        className,
      )}
    >
      {Icon ? <Icon className="size-3.5" aria-hidden /> : <Spinner className="size-3.5" />}
      {label}
    </span>
  );
};
