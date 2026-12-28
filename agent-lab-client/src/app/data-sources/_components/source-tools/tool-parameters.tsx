import { Plus, X } from "lucide-react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { AgentDataSourceToolParamModel, AgentDataSourceToolParamType } from "~/types";

import type { ToolParametersProps } from "./type";

const paramTypesData: { value: AgentDataSourceToolParamType; label: string }[] = [
  { value: "string", label: "Text" },
  { value: "integer", label: "Whole number" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "True / false" },
  { value: "date", label: "Date" },
];

/** Danh sách tham số agent phải điền khi gọi tool. */
export const ToolParameters = ({ undeclared, parameters, onChange }: ToolParametersProps) => {
  const change = (index: number, part: Partial<AgentDataSourceToolParamModel>) =>
    onChange(parameters.map((param, i) => (i === index ? { ...param, ...part } : param)));
  const add = (name: string) =>
    onChange([...parameters, { name, type: "string", description: "", required: true }]);

  return (
    <fieldset className="studio-tool-parameters grid min-w-0 gap-2 text-sm">
      <legend className="mb-1.5 font-medium">Parameters</legend>
      {parameters.length === 0 && undeclared.length === 0 && (
        <p className="text-xs leading-5 text-muted-foreground">
          None yet. Write <code className="font-mono">:name</code> in the query where the agent
          should fill in a value.
        </p>
      )}
      {parameters.map((param, index) => (
        <div
          key={index}
          className="studio-tool-parameter grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto]"
        >
          <Input
            aria-label="Parameter name"
            placeholder="name"
            maxLength={40}
            className="font-mono text-xs"
            value={param.name}
            onChange={(event) => change(index, { name: event.target.value })}
          />
          <Select
            value={param.type}
            onValueChange={(value) =>
              change(index, { type: value as AgentDataSourceToolParamType })
            }
          >
            <SelectTrigger aria-label={`Type of ${param.name}`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {paramTypesData.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden sm:inline-flex"
            aria-label={`Remove ${param.name}`}
            onClick={() => onChange(parameters.filter((_, i) => i !== index))}
          >
            <X />
          </Button>
          <Input
            aria-label={`Description of ${param.name}`}
            placeholder="What to put here (for the agent)"
            maxLength={300}
            className="text-xs"
            value={param.description}
            onChange={(event) => change(index, { description: event.target.value })}
          />
          <div className="flex items-center justify-between gap-2 sm:col-span-2">
            <label className="flex w-fit cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={param.required}
                onChange={(event) => change(index, { required: event.target.checked })}
                className="size-4 accent-primary"
              />
              Required
            </label>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="sm:hidden"
              onClick={() => onChange(parameters.filter((_, i) => i !== index))}
            >
              Remove
            </Button>
          </div>
        </div>
      ))}
      {undeclared.length > 0 && (
        <div className="studio-tool-undeclared flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Used in the query:</span>
          {undeclared.map((name) => (
            <Button
              key={name}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => add(name)}
            >
              <Plus /> Add :{name}
            </Button>
          ))}
        </div>
      )}
    </fieldset>
  );
};
