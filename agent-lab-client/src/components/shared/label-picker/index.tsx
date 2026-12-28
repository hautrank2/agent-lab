"use client";

import { Check, ChevronDown, Plus, Tag } from "lucide-react";
import { Popover } from "radix-ui";

import { Badge } from "~/components/ui/badge";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { useLabelPicker } from "./hook";
import type { LabelBadgesProps, LabelPickerProps } from "./type";

const itemClass =
  "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none";

/** Chọn nhiều label: dùng để gắn label (có `onCreate`) và để lọc. */
export const LabelPicker = (props: LabelPickerProps) => {
  const { placeholder, options, value, onChange, onCreate, className } = props;
  const picker = useLabelPicker(props);
  const chosen = picker.selected.map((label) => label.title).join(", ");

  return (
    <Popover.Root onOpenChange={() => picker.search("")}>
      <Popover.Trigger
        type="button"
        aria-label={chosen ? `${placeholder}: ${chosen}` : placeholder}
        className={cn(
          "studio-label-picker flex min-h-9 min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-left text-sm outline-none hover:border-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20",
          className
        )}
      >
        <Tag className="size-4 shrink-0 text-muted-foreground" />
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {picker.selected.length === 0 ? (
            <span className="text-muted-foreground">{placeholder}</span>
          ) : (
            picker.selected.map((label) => (
              <Badge key={label.id} variant="secondary">
                {label.title}
              </Badge>
            ))
          )}
        </span>
        <ChevronDown className="size-4 shrink-0 opacity-50" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          collisionPadding={8}
          className="studio-label-picker-menu z-50 grid w-64 gap-1 rounded-xl border border-border/50 bg-popover p-2 text-popover-foreground shadow-elevation-2"
        >
          <Input
            value={picker.query}
            maxLength={40}
            placeholder={onCreate ? "Find or create a label" : "Find a label"}
            aria-label={onCreate ? "Find or create a label" : "Find a label"}
            onChange={(event) => picker.search(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault(); // không gửi form agent
              picker.submit();
            }}
          />
          <div role="group" aria-label="Labels" className="grid max-h-56 overflow-y-auto">
            {picker.matches.map((label) => {
              const checked = value.includes(label.id);
              return (
                <button
                  key={label.id}
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  title={label.id}
                  onClick={() => picker.toggle(label.id)}
                  className={itemClass}
                >
                  <Check className={cn("size-4 shrink-0 text-primary", !checked && "invisible")} />
                  <span className="truncate">{label.title}</span>
                </button>
              );
            })}
            {picker.matches.length === 0 && !picker.canCreate && (
              <p className="px-2 py-1.5 text-sm text-muted-foreground">
                {options.length > 0
                  ? "No matching label"
                  : onCreate
                    ? "Type a name to create your first label"
                    : "No labels yet"}
              </p>
            )}
          </div>
          {picker.canCreate && (
            <button
              type="button"
              disabled={picker.creating}
              onClick={() => void picker.create()}
              className={itemClass}
            >
              {picker.creating ? <Spinner /> : <Plus className="size-4 shrink-0" />}
              <span className="truncate">Create “{picker.title}”</span>
            </button>
          )}
          {picker.error && (
            <p role="alert" className="px-2 text-xs text-destructive">
              {picker.error}
            </p>
          )}
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className={cn(itemClass, "text-muted-foreground")}
            >
              Clear
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
};

/** Các label của một agent; không có thì không hiện gì. */
export const LabelBadges = ({ labels, className }: LabelBadgesProps) =>
  labels && labels.length > 0 ? (
    <span className={cn("studio-label-badges flex flex-wrap gap-1", className)}>
      {labels.map((label) => (
        <Badge key={label.id} variant="secondary" title={label.id} className="whitespace-nowrap">
          {label.title}
        </Badge>
      ))}
    </span>
  ) : null;
