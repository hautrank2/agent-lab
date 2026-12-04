"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "~/lib/utils";
import { useStudioTheme } from "./theme-root/hook";

const optionsData = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Nút chọn theme sáng / tối / theo hệ điều hành. */
export const ThemeToggle = ({ className }: { className?: string; }) => {
  const { theme, setTheme } = useStudioTheme();
  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn(
        "studio-theme-toggle inline-flex rounded-full border border-sidebar-border bg-surface-container p-0.5",
        className
      )}
    >
      {optionsData.map(({ value, label, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          aria-label={label}
          title={label}
          onClick={() => setTheme(value)}
          className={cn(
            "grid size-7 place-items-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
            theme === value && "bg-primary-container text-on-primary-container"
          )}
        >
          <Icon className="size-3.5" />
        </button>
      ))}
    </div>
  );
};
