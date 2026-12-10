"use client";

import { RotateCcw, Type } from "lucide-react";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import { cn } from "~/lib/utils";

import {
  fontOptions,
  lineHeightOptions,
  sizeOptions,
  widthOptions,
} from "./hook";
import type { QaSegmentedProps, QaSettingsProps } from "./type";

const Segmented = <T extends string>(props: QaSegmentedProps<T>) => {
  const { label, value, options, onChange } = props;

  return (
    <div className="studio-qa-setting grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">
        {label}
      </span>
      <div
        role="radiogroup"
        aria-label={label}
        className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-muted p-1"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-8 rounded-md text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary",
              option.value === value
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
};

/** Tuỳ chỉnh cách đọc hội thoại QA (font, cỡ chữ, giãn dòng, độ rộng), lưu trong trình duyệt. */
export const QaSettings = (props: QaSettingsProps) => {
  const { settings, style, onChange, onReset } = props;

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Reading settings"
          title="Reading settings"
          className="studio-qa-settings-trigger text-muted-foreground"
        >
          <Type />
          <span className="hidden sm:inline">Settings</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="studio-qa-settings sm:max-w-md" style={style}>
        <DialogHeader>
          <DialogTitle>Reading settings</DialogTitle>
          <DialogDescription>
            Applies to the Q&amp;A conversation only and is saved in this
            browser.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Segmented
            label="Font"
            value={settings.font}
            options={fontOptions}
            onChange={(font) => onChange({ font })}
          />
          <Segmented
            label="Text size"
            value={settings.size}
            options={sizeOptions}
            onChange={(size) => onChange({ size })}
          />
          <Segmented
            label="Line spacing"
            value={settings.lineHeight}
            options={lineHeightOptions}
            onChange={(lineHeight) => onChange({ lineHeight })}
          />
          <Segmented
            label="Conversation width"
            value={settings.width}
            options={widthOptions}
            onChange={(width) => onChange({ width })}
          />
          <p className="studio-qa-settings-preview rounded-lg border border-border bg-card px-4 py-3 font-[family-name:var(--qa-font)] text-[length:var(--qa-font-size)] leading-[var(--qa-line-height)]">
            Full-time employees receive 18 paid annual-leave days per
            calendar year, accrued at 1.5 days for each full month.
          </p>
        </div>
        <DialogFooter>
          <Button variant="ghost" size="sm" onClick={onReset}>
            <RotateCcw />
            Reset to default
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
