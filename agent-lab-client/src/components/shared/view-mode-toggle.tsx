import { LayoutGrid, Table2 } from "lucide-react";

import { cn } from "~/lib/utils";

export type ListViewMode = "table" | "grid";

type ViewModeToggleProps = {
  value: ListViewMode;
  onChange: (value: ListViewMode) => void;
  className?: string;
};

const viewModesData: {
  value: ListViewMode;
  label: string;
  icon: typeof Table2;
}[] = [
  { value: "table", label: "Table", icon: Table2 },
  { value: "grid", label: "Cards", icon: LayoutGrid },
];

/** Chuyển đổi dạng hiển thị danh sách giữa bảng (mặc định) và thẻ. */
export const ViewModeToggle = ({
  value,
  onChange,
  className,
}: ViewModeToggleProps) => (
  <div
    role="radiogroup"
    aria-label="View mode"
    className={cn(
      "studio-view-mode-toggle inline-flex w-fit rounded-full bg-surface-container-high p-0.5 text-sm",
      className,
    )}
  >
    {viewModesData.map((mode) => {
      const Icon = mode.icon;
      return (
        <button
          key={mode.value}
          type="button"
          role="radio"
          aria-checked={value === mode.value}
          aria-label={`${mode.label} view`}
          onClick={() => onChange(mode.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",
            value === mode.value
              ? "bg-[var(--studio-card-surface)] text-foreground shadow-elevation-1"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className="size-3.5" aria-hidden />
          <span>{mode.label}</span>
        </button>
      );
    })}
  </div>
);
