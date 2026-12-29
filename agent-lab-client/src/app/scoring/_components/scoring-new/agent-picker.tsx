import { cn } from "~/lib/utils";

import type { AgentPickerProps } from "./type";

/** Chọn các agent sẽ trả lời cùng một bộ câu hỏi. */
export const AgentPicker = ({ options, selected, disabled, onToggle }: AgentPickerProps) => (
  <ul className="studio-scoring-agents grid max-h-72 grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-2 overflow-y-auto p-0.5">
    {options.map(({ agent, model, unavailable }) => {
      const checked = selected.includes(agent.id);
      const locked = !checked && (disabled || unavailable !== null);
      return (
        <li key={agent.id}>
          <label
            className={cn(
              "studio-scoring-agent flex h-full items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
              checked ? "border-primary bg-primary/8" : "border-border/60",
              locked ? "opacity-55" : "cursor-pointer hover:bg-muted/40",
            )}
          >
            <input
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-primary"
              checked={checked}
              disabled={locked}
              onChange={() => onToggle(agent.id)}
            />
            <span className="grid min-w-0 gap-0.5">
              <span className="font-medium break-words">{agent.name}</span>
              <span className="text-xs break-words text-muted-foreground">
                {unavailable ?? [agent.provider, model].filter(Boolean).join(" · ")}
              </span>
            </span>
          </label>
        </li>
      );
    })}
  </ul>
);
