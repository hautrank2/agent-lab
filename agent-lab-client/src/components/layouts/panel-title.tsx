import type { LucideIcon } from "lucide-react";
import { cn } from "~/lib/utils";

type PanelTitleProps = {
  title: string;
  desc?: string;
  /** Số bước (1, 2, 3…) hoặc icon ở ô vuông bên trái. */
  step?: number;
  icon?: LucideIcon;
  className?: string;
  children?: React.ReactNode;
};

/** Tiêu đề của một khối trong trang công cụ: ô số bước / icon + tiêu đề + mô tả. */
export const PanelTitle = ({
  title,
  desc,
  step,
  icon: Icon,
  className,
  children,
}: PanelTitleProps) => (
  <div className={cn("flex items-start justify-between gap-3", className)}>
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary-container text-sm font-semibold text-on-primary-container">
        {Icon ? <Icon className="size-4" /> : step}
      </span>
      <div className="min-w-0">
        <h2 className="font-semibold leading-8">{title}</h2>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
    </div>
    {children}
  </div>
);
